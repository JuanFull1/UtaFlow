using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;

using UtaFlow.Api.Integrations;
using UtaFlow.Application.Solicitudes;
using UtaFlow.Infrastructure.Authentication;
using UtaFlow.Infrastructure.Solicitudes;

namespace UtaFlow.Api.Controllers;

public sealed record PrepararGitHubRequest(
    bool Confirmado,
    string? TituloPublico,
    int? NumeroIssueExistente
);

public sealed record RecursoGitHubDto(
    int IdSolicitud,
    int IdDesarrollador,
    long GitHubId,
    string LoginGitHub,
    string Repositorio,
    string CodigoCambio,
    string RamaBase,
    string Rama,
    string? ShaBase,
    bool RamaRegistrada,
    int? NumeroIssue,
    bool IssueIntentado,
    bool IssueVerificado,
    int IdComite,
    DateTime FechaRegistro
);

public sealed class PreparacionGitHubException(
    string mensaje,
    int? estadoHttp = null
) : Exception(mensaje)
{
    public int? EstadoHttp { get; } = estadoHttp;
}

[ApiController]
[Authorize(Roles = "COMITE")]
[Route("api/github/preparacion")]
public sealed class GitHubPreparacionController(
    SqlConnectionFactory conexiones,
    SqlGitHubAsignacionesRepository asignaciones,
    ISolicitudesInternasRepository solicitudes,
    GitHubAsignablesService colaboradores,
    GitHubAppTokenService tokens,
    IHttpClientFactory clientes,
    IConfiguration configuracion
) : ControllerBase
{
    private static bool EstadoPermitido(string? estado)
        => estado is "APROBADA" or "EN_IMPLEMENTACION";

    private static int ActorId(System.Security.Claims.ClaimsPrincipal usuario)
    {
        return int.TryParse(
            usuario.FindFirst(JwtRegisteredClaimNames.Sub)?.Value,
            out var id
        ) ? id : 0;
    }

    private static SqlCommand Comando(
        SqlConnection conexion,
        string sql,
        params (string Nombre, object? Valor)[] parametros
    )
    {
        var comando = new SqlCommand(sql, conexion);

        foreach (var parametro in parametros)
        {
            comando.Parameters.AddWithValue(
                parametro.Nombre,
                parametro.Valor ?? DBNull.Value
            );
        }

        return comando;
    }

    private static async Task EjecutarAsync(
        SqlConnection conexion,
        string sql,
        CancellationToken ct,
        params (string Nombre, object? Valor)[] parametros
    )
    {
        await using var comando = Comando(
            conexion, sql, parametros
        );

        await comando.ExecuteNonQueryAsync(ct);
    }

    private static async Task<string?> EstadoAsync(
        SqlConnection conexion,
        int id,
        CancellationToken ct
    )
    {
        await using var comando = Comando(
            conexion,
            """
            SELECT e.Codigo
            FROM dbo.SolicitudCambio s
            JOIN dbo.Estado e ON e.IdEstado = s.IdEstado
            WHERE s.IdSolicitud = @Id;
            """,
            ("@Id", id)
        );

        return Convert.ToString(
            await comando.ExecuteScalarAsync(ct)
        );
    }

    private static async Task<RecursoGitHubDto?> LeerAsync(
        SqlConnection conexion,
        int id,
        CancellationToken ct
    )
    {
        await using var comando = Comando(
            conexion,
            """
            SELECT IdSolicitud, IdDesarrollador, GitHubId,
                   LoginGitHub, Repositorio, CodigoCambio,
                   RamaBase, Rama, ShaBase, RamaRegistrada,
                   NumeroIssue, IssueIntentado, IssueVerificado,
                   IdComite, FechaRegistro
            FROM dbo.GitHubRecursoCambio
            WHERE IdSolicitud = @Id;
            """,
            ("@Id", id)
        );

        await using var lector =
            await comando.ExecuteReaderAsync(ct);

        if (!await lector.ReadAsync(ct))
            return null;

        return new RecursoGitHubDto(
            lector.GetInt32(0),
            lector.GetInt32(1),
            lector.GetInt64(2),
            lector.GetString(3),
            lector.GetString(4),
            lector.GetString(5),
            lector.GetString(6),
            lector.GetString(7),
            lector.IsDBNull(8) ? null : lector.GetString(8),
            lector.GetBoolean(9),
            lector.IsDBNull(10) ? null : lector.GetInt32(10),
            lector.GetBoolean(11),
            lector.GetBoolean(12),
            lector.GetInt32(13),
            DateTime.SpecifyKind(
                lector.GetDateTime(14),
                DateTimeKind.Utc
            )
        );
    }

    private static bool Coincide(
        RecursoGitHubDto? recurso,
        GitHubAsignacionDto? asignacion
    )
    {
        return recurso is null || (
            asignacion is not null &&
            recurso.IdDesarrollador == asignacion.IdDesarrollador &&
            recurso.GitHubId == asignacion.GitHubId &&
            recurso.Repositorio.Equals(
                asignacion.Repositorio,
                StringComparison.OrdinalIgnoreCase
            )
        );
    }

    private static async Task ValidarAsignacionAsync(
        SqlConnection conexion,
        int id,
        GitHubAsignacionDto asignacion,
        CancellationToken ct
    )
    {
        await using var comando = Comando(
            conexion,
            """
            SELECT COUNT(*)
            FROM dbo.GitHubAsignacionCambio a
            JOIN dbo.SolicitudCambio s
                ON s.IdSolicitud = a.IdSolicitud
            JOIN dbo.Estado e
                ON e.IdEstado = s.IdEstado
            WHERE a.IdSolicitud = @Id
              AND a.IdDesarrollador = @Desarrollador
              AND a.GitHubId = @GitHubId
              AND a.Repositorio = @Repo
              AND e.Codigo IN ('APROBADA', 'EN_IMPLEMENTACION');
            """,
            ("@Id", id),
            ("@Desarrollador", asignacion.IdDesarrollador),
            ("@GitHubId", asignacion.GitHubId),
            ("@Repo", asignacion.Repositorio)
        );

        if (Convert.ToInt32(
            await comando.ExecuteScalarAsync(ct)
        ) != 1)
        {
            throw new PreparacionGitHubException(
                "La solicitud o su asignacion cambio. Actualiza la informacion."
            );
        }
    }

    private static string? Texto(JsonElement elemento, string propiedad)
    {
        return elemento.ValueKind == JsonValueKind.Object &&
               elemento.TryGetProperty(propiedad, out var valor) &&
               valor.ValueKind == JsonValueKind.String
            ? valor.GetString()
            : null;
    }

    private static bool IssueDelCambio(
        JsonElement issue,
        string codigo
    )
    {
        if (issue.TryGetProperty("pull_request", out _))
            return false;

        return Regex.IsMatch(
            Texto(issue, "title") ?? "",
            $@"(?<![A-Z0-9]){Regex.Escape(codigo)}(?![A-Z0-9])",
            RegexOptions.IgnoreCase
        );
    }

    private static bool ResponsableCoincide(
        JsonElement issue,
        long githubId
    )
    {
        return issue.TryGetProperty("assignees", out var lista) &&
               lista.ValueKind == JsonValueKind.Array &&
               lista.EnumerateArray().Any(a =>
                   a.TryGetProperty("id", out var valor) &&
                   valor.TryGetInt64(out var id) &&
                   id == githubId
               );
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Obtener(
        int id,
        CancellationToken ct
    )
    {
        if (id <= 0)
            return BadRequest();

        await using var conexion = await conexiones.OpenAsync(ct);

        var estado = await EstadoAsync(conexion, id, ct);

        if (string.IsNullOrWhiteSpace(estado))
            return NotFound();

        var asignacion = await asignaciones.ObtenerAsync(id, ct);
        var recurso = await LeerAsync(conexion, id, ct);
        var coincide = Coincide(recurso, asignacion);

        return Ok(new
        {
            estado,
            asignacion,
            recurso,
            coincide,
            permitido =
                asignacion is not null &&
                coincide &&
                EstadoPermitido(estado)
        });
    }

    [HttpPost("{id:int}")]
    public async Task<IActionResult> Preparar(
        int id,
        [FromBody] PrepararGitHubRequest datos,
        CancellationToken ct
    )
    {
        var actor = ActorId(User);

        if (actor <= 0)
            return Unauthorized();

        if (id <= 0 || !datos.Confirmado)
            return BadRequest();

        var titulo = datos.TituloPublico?.Trim();

        if (
            titulo?.Length > 120 ||
            (titulo?.Any(char.IsControl) ?? false) ||
            datos.NumeroIssueExistente is <= 0
        )
        {
            return BadRequest();
        }

        await using var conexion = await conexiones.OpenAsync(ct);

        var bloqueo = $"UTAFLOW-GITHUB-{id}";

        await using (var comando = Comando(
            conexion,
            """
            DECLARE @Resultado INT;

            EXEC @Resultado = sys.sp_getapplock
                @Resource = @Recurso,
                @LockMode = 'Exclusive',
                @LockOwner = 'Session',
                @LockTimeout = 0;

            SELECT @Resultado;
            """,
            ("@Recurso", bloqueo)
        ))
        {
            var resultado = Convert.ToInt32(
                await comando.ExecuteScalarAsync(ct)
            );

            if (resultado < 0)
            {
                return Ok(new
                {
                    exito = false,
                    mensaje = "Ya existe una preparacion en curso."
                });
            }
        }

        try
        {
            var estado = await EstadoAsync(conexion, id, ct);
            var asignacion = await asignaciones.ObtenerAsync(id, ct);

            if (!EstadoPermitido(estado) || asignacion is null)
            {
                throw new PreparacionGitHubException(
                    "La solicitud debe estar aprobada y tener responsable."
                );
            }

            var repo = configuracion["GitHub:Repositorio"]?.Trim();
            var ramaBase = configuracion["GitHub:RamaBase"]?.Trim();

            if (string.IsNullOrWhiteSpace(ramaBase))
                ramaBase = "develop";

            if (
                !string.Equals(
                    repo,
                    "JuanFull1/EcuaRutas",
                    StringComparison.OrdinalIgnoreCase
                ) ||
                !string.Equals(
                    repo,
                    asignacion.Repositorio,
                    StringComparison.OrdinalIgnoreCase
                ) ||
                ramaBase != "develop"
            )
            {
                throw new PreparacionGitHubException(
                    "Repositorio o rama base no autorizados."
                );
            }

            var codigo =
                await solicitudes.ObtenerIdentificadorBaseAsync(id, ct);

            if (
                codigo is null ||
                !Regex.IsMatch(
                    codigo,
                    @"^[A-Z0-9]{2,6}-[A-Z0-9]{2,6}-\d{4,10}$"
                )
            )
            {
                throw new PreparacionGitHubException(
                    "El identificador del cambio no es valido."
                );
            }

            var rama = $"feature/{codigo.ToLowerInvariant()}";

            var recurso = await LeerAsync(conexion, id, ct);

            if (
                !Coincide(recurso, asignacion) ||
                (recurso is not null &&
                 (recurso.CodigoCambio != codigo ||
                  recurso.Rama != rama))
            )
            {
                throw new PreparacionGitHubException(
                    "Los recursos ya registrados no coinciden con la asignacion actual. No se modificaran automaticamente."
                );
            }

            var elegibles = await colaboradores.ElegiblesAsync(ct);

            var colaborador = elegibles.FirstOrDefault(
                c => c.Id == asignacion.GitHubId
            );

            if (colaborador is null)
            {
                throw new PreparacionGitHubException(
                    "El responsable ya no aparece como colaborador asignable."
                );
            }

            var token = await tokens.ObtenerEscrituraAsync(ct);

            using var http = clientes.CreateClient("GitHubApp");

            async Task<JsonElement?> GitHubAsync(
                HttpMethod metodo,
                string ruta,
                object? cuerpo = null,
                bool permitir404 = false
            )
            {
                using var peticion = new HttpRequestMessage(
                    metodo,
                    $"https://api.github.com/repos/{repo}/{ruta}"
                );

                peticion.Headers.Authorization =
                    new AuthenticationHeaderValue("Bearer", token);

                peticion.Headers.UserAgent.ParseAdd("UtaFlow/1.0");
                peticion.Headers.Accept.ParseAdd(
                    "application/vnd.github+json"
                );

                peticion.Headers.TryAddWithoutValidation(
                    "X-GitHub-Api-Version",
                    "2026-03-10"
                );

                if (cuerpo is not null)
                    peticion.Content = JsonContent.Create(cuerpo);

                using var respuesta = await http.SendAsync(
                    peticion,
                    ct
                );

                if (
                    permitir404 &&
                    respuesta.StatusCode == HttpStatusCode.NotFound
                )
                {
                    return null;
                }

                if (!respuesta.IsSuccessStatusCode)
                {
                    throw new PreparacionGitHubException(
                        $"GitHub respondio HTTP {(int)respuesta.StatusCode}.",
                        (int)respuesta.StatusCode
                    );
                }

                using var documento = await JsonDocument.ParseAsync(
                    await respuesta.Content.ReadAsStreamAsync(ct),
                    cancellationToken: ct
                );

                return documento.RootElement.Clone();
            }

            if (
                recurso?.NumeroIssue is int numeroGuardado &&
                datos.NumeroIssueExistente is int numeroSolicitado &&
                numeroGuardado != numeroSolicitado
            )
            {
                throw new PreparacionGitHubException(
                    "Ya existe un Issue vinculado. No se reemplazara."
                );
            }

            var numero = recurso?.NumeroIssue ??
                         datos.NumeroIssueExistente;

            JsonElement? issue = null;

            // Buscar Issue existente antes de crear otro.
            if (numero.HasValue)
            {
                issue = await GitHubAsync(
                    HttpMethod.Get, $"issues/{numero.Value}"
                );
            }
            else
            {
                var candidatos = new List<JsonElement>();

                for (var pagina = 1; pagina <= 20; pagina++)
                {
                    var lista = (await GitHubAsync(
                        HttpMethod.Get,
                        $"issues?state=all&per_page=100&page={pagina}"
                    ))!.Value;

                    candidatos.AddRange(
                        lista.EnumerateArray().Where(
                            i => IssueDelCambio(i, codigo)
                        )
                    );

                    if (lista.GetArrayLength() < 100)
                        break;

                    if (pagina == 20)
                    {
                        throw new PreparacionGitHubException(
                            "No se completo la busqueda. Introduce el numero del Issue existente."
                        );
                    }
                }

                if (candidatos.Count > 1)
                {
                    throw new PreparacionGitHubException(
                        "Existe mas de un Issue con este identificador. Selecciona el numero correcto."
                    );
                }

                issue = candidatos.Count == 1
                    ? candidatos[0]
                    : null;
            }

            if (issue.HasValue)
            {
                if (
                    !IssueDelCambio(issue.Value, codigo) ||
                    !ResponsableCoincide(
                        issue.Value, asignacion.GitHubId
                    )
                )
                {
                    throw new PreparacionGitHubException(
                        "El Issue existente debe contener el identificador del cambio y estar asignado al responsable correcto."
                    );
                }

                numero = issue.Value.GetProperty("number").GetInt32();
            }

            if (
                issue is null &&
                recurso?.IssueIntentado == true
            )
            {
                throw new PreparacionGitHubException(
                    "Hubo un intento de creacion anterior sin confirmacion. Revisa GitHub y vincula el Issue existente antes de continuar."
                );
            }

            await ValidarAsignacionAsync(
                conexion, id, asignacion, ct
            );

            // Reservar el registro antes de efectuar escrituras remotas.
            if (recurso is null)
            {
                await EjecutarAsync(
                    conexion,
                    """
                    INSERT INTO dbo.GitHubRecursoCambio
                    (
                        IdSolicitud, IdDesarrollador, GitHubId,
                        LoginGitHub, Repositorio, CodigoCambio,
                        RamaBase, Rama, IdComite
                    )
                    VALUES
                    (
                        @Id, @Desarrollador, @GitHubId,
                        @Login, @Repo, @Codigo,
                        @Base, @Rama, @Actor
                    );
                    """,
                    ct,
                    ("@Id", id),
                    ("@Desarrollador", asignacion.IdDesarrollador),
                    ("@GitHubId", asignacion.GitHubId),
                    ("@Login", colaborador.Login),
                    ("@Repo", repo),
                    ("@Codigo", codigo),
                    ("@Base", ramaBase),
                    ("@Rama", rama),
                    ("@Actor", actor)
                );

                recurso = await LeerAsync(conexion, id, ct);
            }

            // Asociar o crear rama, sin modificar referencias existentes.
            var ramaExistente = await GitHubAsync(
                HttpMethod.Get,
                $"branches/{Uri.EscapeDataString(rama)}",
                permitir404: true
            );

            string? shaBase = recurso?.ShaBase;

            if (ramaExistente is null)
            {
                if (recurso?.RamaRegistrada == true)
                {
                    throw new PreparacionGitHubException(
                        "La rama registrada ya no existe. No se recreara automaticamente."
                    );
                }

                var baseGit = (await GitHubAsync(
                    HttpMethod.Get,
                    "branches/develop"
                ))!.Value;

                shaBase = baseGit
                    .GetProperty("commit")
                    .GetProperty("sha")
                    .GetString();

                await ValidarAsignacionAsync(
                    conexion, id, asignacion, ct
                );

                await GitHubAsync(
                    HttpMethod.Post,
                    "git/refs",
                    new
                    {
                        @ref = $"refs/heads/{rama}",
                        sha = shaBase
                    }
                );
            }

            await EjecutarAsync(
                conexion,
                """
                UPDATE dbo.GitHubRecursoCambio
                SET RamaRegistrada = 1,
                    ShaBase = COALESCE(ShaBase, @Sha),
                    IdActorRama = COALESCE(IdActorRama, @Actor),
                    FechaRama = COALESCE(FechaRama, SYSUTCDATETIME()),
                    FechaActualizacion = SYSUTCDATETIME()
                WHERE IdSolicitud = @Id;
                """,
                ct,
                ("@Id", id),
                ("@Sha", shaBase),
                ("@Actor", actor)
            );

            if (issue is null)
            {
                await ValidarAsignacionAsync(
                    conexion, id, asignacion, ct
                );

                // Este indicador evita repetir un POST ambiguo.
                await EjecutarAsync(
                    conexion,
                    """
                    UPDATE dbo.GitHubRecursoCambio
                    SET IssueIntentado = 1,
                        FechaActualizacion = SYSUTCDATETIME()
                    WHERE IdSolicitud = @Id;
                    """,
                    ct,
                    ("@Id", id)
                );

                try
                {
                    var resumen = string.IsNullOrWhiteSpace(titulo)
                        ? "Implementar cambio aprobado"
                        : titulo;

                    issue = await GitHubAsync(
                        HttpMethod.Post,
                        "issues",
                        new
                        {
                            title = $"[{codigo}] {resumen}",
                            body =
                                $"Cambio aprobado en UTAFLOW.\n\n" +
                                $"Identificador: `{codigo}`\n" +
                                $"Rama: `{rama}`\n" +
                                $"Integracion: `develop`\n\n" +
                                "- [ ] Implementar cambio\n" +
                                "- [ ] Ejecutar pruebas\n" +
                                "- [ ] Crear Pull Request hacia develop",
                            assignees = new[] { colaborador.Login }
                        }
                    );
                }
                catch (PreparacionGitHubException ex) when (
                    ex.EstadoHttp is 400 or 401 or 403 or 404 or 422
                )
                {
                    // Rechazo explicito: no se confirma una creacion.
                    await EjecutarAsync(
                        conexion,
                        """
                        UPDATE dbo.GitHubRecursoCambio
                        SET IssueIntentado = 0
                        WHERE IdSolicitud = @Id;
                        """,
                        ct,
                        ("@Id", id)
                    );

                    throw;
                }

                numero = issue!.Value.GetProperty("number").GetInt32();
            }

            // Guardar numero recibido antes de verificar el responsable.
            await EjecutarAsync(
                conexion,
                """
                UPDATE dbo.GitHubRecursoCambio
                SET NumeroIssue = @Numero,
                    IdActorIssue = COALESCE(IdActorIssue, @Actor),
                    FechaIssue = COALESCE(FechaIssue, SYSUTCDATETIME()),
                    FechaActualizacion = SYSUTCDATETIME()
                WHERE IdSolicitud = @Id;
                """,
                ct,
                ("@Id", id),
                ("@Numero", numero),
                ("@Actor", actor)
            );

            var issueVerificado = (await GitHubAsync(
                HttpMethod.Get,
                $"issues/{numero}"
            ))!.Value;

            if (
                !IssueDelCambio(issueVerificado, codigo) ||
                !ResponsableCoincide(
                    issueVerificado,
                    asignacion.GitHubId
                )
            )
            {
                throw new PreparacionGitHubException(
                    "Issue registrado, pero el responsable no coincide. Corrige su asignacion en GitHub y vuelve a verificar."
                );
            }

            await ValidarAsignacionAsync(
                conexion, id, asignacion, ct
            );

            await EjecutarAsync(
                conexion,
                """
                UPDATE dbo.GitHubRecursoCambio
                SET IssueVerificado = 1,
                    IssueIntentado = 0,
                    FechaActualizacion = SYSUTCDATETIME()
                WHERE IdSolicitud = @Id;
                """,
                ct,
                ("@Id", id)
            );

            return Ok(new
            {
                exito = true,
                mensaje = "Issue y rama registrados correctamente.",
                recurso = await LeerAsync(conexion, id, ct)
            });
        }
        catch (PreparacionGitHubException ex)
        {
            return Ok(new
            {
                exito = false,
                mensaje = ex.Message
            });
        }
        catch (GitHubConsultaException ex)
        {
            return Ok(new
            {
                exito = false,
                mensaje = ex.Message
            });
        }
        catch (Exception ex) when (
            ex is HttpRequestException or
            JsonException or
            OperationCanceledException
        )
        {
            if (ct.IsCancellationRequested)
                throw;

            return Ok(new
            {
                exito = false,
                mensaje =
                    "No se completo la operacion. Actualiza y verifica los recursos antes de repetirla."
            });
        }
        finally
        {
            await EjecutarAsync(
                conexion,
                """
                EXEC sys.sp_releaseapplock
                    @Resource = @Recurso,
                    @LockOwner = 'Session';
                """,
                CancellationToken.None,
                ("@Recurso", bloqueo)
            );
        }
    }
}
