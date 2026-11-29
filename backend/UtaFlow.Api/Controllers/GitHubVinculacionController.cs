using System.Data;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Data.SqlClient;

using UtaFlow.Api.Integrations;
using UtaFlow.Application.Authentication;
using UtaFlow.Infrastructure.Authentication;

namespace UtaFlow.Api.Controllers;

public sealed class GitHubVinculoFlujos(TimeProvider reloj)
{
    public sealed record Inicio(
        string Id,
        string State,
        string Verifier
    );

    public sealed record Identidad(
        long Id,
        string Login
    );

    private sealed class Pendiente(
        int usuario,
        Inicio inicio,
        DateTimeOffset expira
    )
    {
        public int Usuario { get; } = usuario;
        public Inicio Inicio { get; } = inicio;
        public DateTimeOffset Expira { get; } = expira;

        public bool CallbackUsado { get; set; }
        public Identidad? Cuenta { get; set; }
        public string? Codigo { get; set; }
        public int Intentos { get; set; }
    }

    private readonly object bloqueo = new();

    private readonly Dictionary<string, Pendiente> flujos = new();

    private static string Aleatorio() =>
        WebEncoders.Base64UrlEncode(
            RandomNumberGenerator.GetBytes(32)
        );

    private void Limpiar()
    {
        var ahora = reloj.GetUtcNow();

        foreach (var id in flujos
            .Where(x => x.Value.Expira <= ahora)
            .Select(x => x.Key)
            .ToArray())
        {
            flujos.Remove(id);
        }
    }

    public Inicio? Crear(int usuario)
    {
        lock (bloqueo)
        {
            Limpiar();

            foreach (var id in flujos
                .Where(x => x.Value.Usuario == usuario)
                .Select(x => x.Key)
                .ToArray())
            {
                flujos.Remove(id);
            }

            if (flujos.Count >= 256)
                return null;

            var inicio = new Inicio(
                Aleatorio(),
                Aleatorio(),
                Aleatorio()
            );

            flujos.Add(
                inicio.Id,
                new Pendiente(
                    usuario,
                    inicio,
                    reloj.GetUtcNow().AddMinutes(10)
                )
            );

            return inicio;
        }
    }

    public Inicio? TomarCallback(string? state)
    {
        if (string.IsNullOrWhiteSpace(state) ||
            state.Length != 43)
        {
            return null;
        }

        lock (bloqueo)
        {
            Limpiar();

            var flujo = flujos.Values.FirstOrDefault(
                x => x.Inicio.State == state
            );

            if (flujo is null || flujo.CallbackUsado)
                return null;

            flujo.CallbackUsado = true;

            return flujo.Inicio;
        }
    }

    public string? Completar(
        Inicio inicio,
        Identidad cuenta
    )
    {
        lock (bloqueo)
        {
            Limpiar();

            if (!flujos.TryGetValue(
                inicio.Id,
                out var flujo
            ))
            {
                return null;
            }

            if (!flujo.CallbackUsado ||
                flujo.Cuenta is not null)
            {
                return null;
            }

            flujo.Cuenta = cuenta;

            flujo.Codigo = Convert.ToHexString(
                RandomNumberGenerator.GetBytes(6)
            );

            return flujo.Codigo;
        }
    }

    public void Cancelar(string id)
    {
        lock (bloqueo)
        {
            flujos.Remove(id);
        }
    }

    public (Identidad? Cuenta, string Mensaje) Consumir(
        int usuario,
        string? id,
        string? codigo
    )
    {
        lock (bloqueo)
        {
            Limpiar();

            if (string.IsNullOrWhiteSpace(id) ||
                !flujos.TryGetValue(id, out var flujo) ||
                flujo.Usuario != usuario)
            {
                return (
                    null,
                    "La autorizacion expiro. Inicia nuevamente."
                );
            }

            if (flujo.Cuenta is null ||
                flujo.Codigo is null)
            {
                return (
                    null,
                    "Todavia debes autorizar en GitHub."
                );
            }

            var recibido = (codigo ?? "")
                .Trim()
                .ToUpperInvariant();

            if (recibido.Length != 12 ||
                !CryptographicOperations.FixedTimeEquals(
                    Encoding.UTF8.GetBytes(recibido),
                    Encoding.UTF8.GetBytes(flujo.Codigo)
                ))
            {
                flujo.Intentos++;

                if (flujo.Intentos >= 5)
                {
                    flujos.Remove(id);

                    return (
                        null,
                        "Demasiados intentos. Inicia nuevamente."
                    );
                }

                return (
                    null,
                    "El codigo de confirmacion no coincide."
                );
            }

            flujos.Remove(id);

            return (flujo.Cuenta, "");
        }
    }
}

[ApiController]
[Route("api/auth/github")]
[Authorize(Roles = "COMITE,EXPERTO")]
[ResponseCache(
    NoStore = true,
    Location = ResponseCacheLocation.None
)]
public sealed class GitHubVinculacionController(
    IConfiguration configuracion,
    IHttpClientFactory clientes,
    SqlConnectionFactory conexiones,
    GitHubAsignablesService asignables,
    GitHubVinculoFlujos flujos
) : ControllerBase
{
    public sealed record Confirmacion(
        string? Flujo,
        string? Codigo
    );

    private int UsuarioId =>
        ((UsuarioDto)HttpContext.Items[
            AuthController.CurrentUserKey
        ]!).Id;

    private bool Configurada()
    {
        var redirect = configuracion[
            "GitHubApp:RedirectUri"
        ];

        return
            !string.IsNullOrWhiteSpace(
                configuracion["GitHubApp:ClientId"]
            ) &&
            !string.IsNullOrWhiteSpace(
                configuracion["GitHubApp:ClientSecret"]
            ) &&
            Uri.TryCreate(
                redirect,
                UriKind.Absolute,
                out var uri
            ) &&
            uri.Scheme == Uri.UriSchemeHttps &&
            uri.AbsolutePath == "/api/auth/github/callback" &&
            string.IsNullOrEmpty(uri.Query) &&
            string.IsNullOrEmpty(uri.Fragment) &&
            string.IsNullOrEmpty(uri.UserInfo);
    }

    private IActionResult Fallo(string mensaje) =>
        Ok(new
        {
            exito = false,
            mensaje
        });

    [HttpGet("vinculo")]
    public async Task<IActionResult> Vinculo(
        CancellationToken ct
    )
    {
        await using var conexion =
            await conexiones.OpenAsync(ct);

        await using var cmd = conexion.CreateCommand();

        cmd.CommandText = """
            SELECT GitHubId,
                   LoginGitHub,
                   FechaVerificacion
            FROM dbo.GitHubUsuarioVinculo
            WHERE IdUsuario = @Usuario;
            """;

        cmd.Parameters.Add(
            "@Usuario",
            SqlDbType.Int
        ).Value = UsuarioId;

        await using var lector =
            await cmd.ExecuteReaderAsync(ct);

        if (!await lector.ReadAsync(ct))
        {
            return Ok(new
            {
                vinculado = false,
                repositorio = configuracion["GitHub:Repositorio"]
            });
        }

        var id = lector.GetInt64(0);
        var login = lector.GetString(1);
        var verificado = !lector.IsDBNull(2);

        return Ok(new
        {
            vinculado = verificado,
            githubId = id,
            login,
            verificado,
            fechaVerificacion = verificado
                ? DateTime.SpecifyKind(
                    lector.GetDateTime(2),
                    DateTimeKind.Utc
                )
                : (DateTime?)null,
            avatarUrl =
                $"https://avatars.githubusercontent.com/u/{id}?v=4",
            perfilUrl =
                $"https://github.com/{Uri.EscapeDataString(login)}",
            repositorio = configuracion["GitHub:Repositorio"]
        });
    }

    [HttpPost("iniciar")]
    public IActionResult Iniciar()
    {
        if (!Configurada())
        {
            return Fallo(
                "La autorizacion GitHub no esta configurada."
            );
        }

        var inicio = flujos.Crear(UsuarioId);

        if (inicio is null)
        {
            return Fallo(
                "No se pudo iniciar la autorizacion."
            );
        }

        var challenge = WebEncoders.Base64UrlEncode(
            SHA256.HashData(
                Encoding.ASCII.GetBytes(inicio.Verifier)
            )
        );

        var url = QueryHelpers.AddQueryString(
            "https://github.com/login/oauth/authorize",
            new Dictionary<string, string?>
            {
                ["client_id"] =
                    configuracion["GitHubApp:ClientId"],
                ["redirect_uri"] =
                    configuracion["GitHubApp:RedirectUri"],
                ["state"] = inicio.State,
                ["code_challenge"] = challenge,
                ["code_challenge_method"] = "S256",
                ["allow_signup"] = "false",
                ["prompt"] = "select_account"
            }
        );

        return Ok(new
        {
            exito = true,
            flujo = inicio.Id,
            urlAutorizacion = url,
            minutos = 10
        });
    }

    [HttpGet("callback")]
    [AllowAnonymous]
    public async Task<IActionResult> Callback(
        [FromQuery] string? code,
        [FromQuery] string? state,
        [FromQuery] string? error,
        CancellationToken ct
    )
    {
        var inicio = flujos.TomarCallback(state);

        if (inicio is null)
        {
            return Pagina(
                false,
                "Solicitud de autorizacion invalida o expirada."
            );
        }

        if (!string.IsNullOrEmpty(error) ||
            string.IsNullOrWhiteSpace(code) ||
            code.Length > 512 ||
            !Configurada())
        {
            flujos.Cancelar(inicio.Id);

            return Pagina(
                false,
                "La autorizacion no fue completada."
            );
        }

        try
        {
            using var http = clientes.CreateClient("GitHubApp");

            using var intercambio = new HttpRequestMessage(
                HttpMethod.Post,
                "https://github.com/login/oauth/access_token"
            );

            intercambio.Headers.Accept.ParseAdd(
                "application/json"
            );

            intercambio.Content = new FormUrlEncodedContent(
                new Dictionary<string, string>
                {
                    ["client_id"] =
                        configuracion["GitHubApp:ClientId"]!,
                    ["client_secret"] =
                        configuracion["GitHubApp:ClientSecret"]!,
                    ["redirect_uri"] =
                        configuracion["GitHubApp:RedirectUri"]!,
                    ["code"] = code,
                    ["code_verifier"] = inicio.Verifier
                }
            );

            using var respuesta =
                await http.SendAsync(intercambio, ct);

            if (!respuesta.IsSuccessStatusCode)
            {
                flujos.Cancelar(inicio.Id);

                return Pagina(
                    false,
                    "GitHub no acepto la autorizacion."
                );
            }

            using var datosToken = JsonDocument.Parse(
                await respuesta.Content.ReadAsStringAsync(ct)
            );

            if (!datosToken.RootElement.TryGetProperty(
                    "access_token",
                    out var tokenJson
                ) ||
                tokenJson.ValueKind != JsonValueKind.String ||
                string.IsNullOrWhiteSpace(tokenJson.GetString()))
            {
                flujos.Cancelar(inicio.Id);

                return Pagina(
                    false,
                    "No se obtuvo una autorizacion valida."
                );
            }

            using var perfil = new HttpRequestMessage(
                HttpMethod.Get,
                "https://api.github.com/user"
            );

            perfil.Headers.Authorization =
                new AuthenticationHeaderValue(
                    "Bearer",
                    tokenJson.GetString()
                );

            perfil.Headers.UserAgent.ParseAdd("UtaFlow/1.0");

            perfil.Headers.Accept.ParseAdd(
                "application/vnd.github+json"
            );

            perfil.Headers.TryAddWithoutValidation(
                "X-GitHub-Api-Version",
                "2026-03-10"
            );

            using var perfilRespuesta =
                await http.SendAsync(perfil, ct);

            if (!perfilRespuesta.IsSuccessStatusCode)
            {
                flujos.Cancelar(inicio.Id);

                return Pagina(
                    false,
                    "No se pudo verificar el usuario de GitHub."
                );
            }

            using var perfilJson = JsonDocument.Parse(
                await perfilRespuesta.Content.ReadAsStringAsync(ct)
            );

            var datos = perfilJson.RootElement;

            if (!datos.TryGetProperty("id", out var datoId) ||
                !datoId.TryGetInt64(out var githubId) ||
                githubId <= 0 ||
                !datos.TryGetProperty("login", out var datoLogin) ||
                datoLogin.ValueKind != JsonValueKind.String)
            {
                flujos.Cancelar(inicio.Id);

                return Pagina(
                    false,
                    "La identidad obtenida no es valida."
                );
            }

            var login = datoLogin.GetString() ?? "";

            if (!Regex.IsMatch(
                login,
                @"\A[A-Za-z0-9-]{1,100}\z"
            ))
            {
                flujos.Cancelar(inicio.Id);

                return Pagina(
                    false,
                    "El nombre de usuario no es valido."
                );
            }

            var colaboradores =
                await asignables.ElegiblesAsync(ct);

            var autorizado = colaboradores.Any(
                x => x.Id == githubId && x.PuedeDesarrollar
            );

            if (!autorizado)
            {
                flujos.Cancelar(inicio.Id);

                return Pagina(
                    false,
                    "Esta cuenta no es un colaborador habilitado " +
                    "del repositorio EcuaRutas."
                );
            }

            var codigo = flujos.Completar(
                inicio,
                new GitHubVinculoFlujos.Identidad(
                    githubId,
                    login
                )
            );

            if (codigo is null)
            {
                return Pagina(
                    false,
                    "La solicitud expiro. Inicia nuevamente."
                );
            }

            return Pagina(
                true,
                $"Identidad verificada: @{login}",
                codigo
            );
        }
        catch (Exception ex) when (
            ex is HttpRequestException or
            JsonException or
            GitHubConsultaException or
            OperationCanceledException
        )
        {
            flujos.Cancelar(inicio.Id);

            return Pagina(
                false,
                "No se pudo verificar GitHub. Intenta nuevamente."
            );
        }
    }

    [HttpPost("confirmar")]
    [RequestSizeLimit(4096)]
    public async Task<IActionResult> Confirmar(
        Confirmacion solicitud,
        CancellationToken ct
    )
    {
        var resultado = flujos.Consumir(
            UsuarioId,
            solicitud.Flujo,
            solicitud.Codigo
        );

        if (resultado.Cuenta is null)
            return Fallo(resultado.Mensaje);

        var cuenta = resultado.Cuenta;

        try
        {
            var colaboradores =
                await asignables.ElegiblesAsync(ct);

            if (!colaboradores.Any(
                x => x.Id == cuenta.Id &&
                     x.PuedeDesarrollar
            ))
            {
                return Fallo(
                    "La cuenta ya no es elegible para desarrollar."
                );
            }

            await using var conexion =
                await conexiones.OpenAsync(ct);

            await using var cmd = conexion.CreateCommand();

            cmd.CommandText = """
                SET NOCOUNT ON;
                SET XACT_ABORT ON;
                SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;

                BEGIN TRANSACTION;

                IF EXISTS (
                    SELECT 1
                    FROM dbo.GitHubUsuarioVinculo
                    WITH (UPDLOCK, HOLDLOCK)
                    WHERE GitHubId = @GitHubId
                      AND IdUsuario <> @Usuario
                )
                BEGIN
                    COMMIT;
                    SELECT 'CUENTA_OCUPADA';
                    RETURN;
                END;

                IF EXISTS (
                    SELECT 1
                    FROM dbo.GitHubUsuarioVinculo
                    WITH (UPDLOCK, HOLDLOCK)
                    WHERE IdUsuario = @Usuario
                      AND GitHubId <> @GitHubId
                )
                BEGIN
                    COMMIT;
                    SELECT 'CUENTA_DIFERENTE';
                    RETURN;
                END;

                IF EXISTS (
                    SELECT 1
                    FROM dbo.GitHubUsuarioVinculo
                    WITH (UPDLOCK, HOLDLOCK)
                    WHERE IdUsuario = @Usuario
                )
                BEGIN
                    UPDATE dbo.GitHubUsuarioVinculo
                    SET LoginGitHub = @LoginGitHub,
                        FechaVerificacion = SYSUTCDATETIME()
                    WHERE IdUsuario = @Usuario;
                END
                ELSE
                BEGIN
                    INSERT INTO dbo.GitHubUsuarioVinculo
                    (
                        IdUsuario,
                        GitHubId,
                        LoginGitHub,
                        VinculadoPor,
                        FechaVinculo,
                        FechaVerificacion
                    )
                    VALUES
                    (
                        @Usuario,
                        @GitHubId,
                        @LoginGitHub,
                        @Usuario,
                        SYSUTCDATETIME(),
                        SYSUTCDATETIME()
                    );
                END;

                COMMIT;

                SELECT 'OK';
                """;

            cmd.Parameters.Add(
                "@Usuario",
                SqlDbType.Int
            ).Value = UsuarioId;

            cmd.Parameters.Add(
                "@GitHubId",
                SqlDbType.BigInt
            ).Value = cuenta.Id;

            cmd.Parameters.Add(
                "@LoginGitHub",
                SqlDbType.NVarChar,
                100
            ).Value = cuenta.Login;

            var respuesta = Convert.ToString(
                await cmd.ExecuteScalarAsync(ct)
            );

            return respuesta switch
            {
                "OK" => Ok(new
                {
                    exito = true,
                    mensaje = "Cuenta GitHub vinculada correctamente.",
                    login = cuenta.Login
                }),

                "CUENTA_OCUPADA" => Fallo(
                    "Esta cuenta GitHub pertenece a otro " +
                    "usuario de UTAFLOW."
                ),

                "CUENTA_DIFERENTE" => Fallo(
                    "Ya tienes otra identidad registrada. " +
                    "Solicita una revision administrativa."
                ),

                _ => Fallo(
                    "No se pudo guardar la vinculacion."
                )
            };
        }
        catch (SqlException ex) when (
            ex.Number is 2601 or 2627 or 1205
        )
        {
            return Fallo(
                "Conflicto de vinculacion. Inicia nuevamente."
            );
        }
        catch (Exception ex) when (
            ex is HttpRequestException or
            JsonException or
            GitHubConsultaException or
            OperationCanceledException
        )
        {
            return Fallo(
                "No se pudo verificar el colaborador. " +
                "Inicia nuevamente."
            );
        }
    }

    private IActionResult Pagina(
        bool correcto,
        string mensaje,
        string? codigo = null
    )
    {
        Response.Headers["Cache-Control"] = "no-store";
        Response.Headers["Referrer-Policy"] = "no-referrer";

        Response.Headers["Content-Security-Policy"] =
            "default-src 'none'; " +
            "style-src 'unsafe-inline'; " +
            "frame-ancestors 'none'; " +
            "base-uri 'none'; form-action 'none'";

        var titulo = correcto
            ? "Identidad GitHub verificada"
            : "Autorizacion no completada";

        var detalle = HtmlEncoder.Default.Encode(mensaje);

        var bloqueCodigo = correcto && codigo is not null
            ? $"""
                <p>Confirma tu vinculacion en UTAFLOW
                utilizando este codigo temporal:</p>
                <div class="codigo">{codigo}</div>
                <p>Regresa a la pestana original de UTAFLOW.
                No compartas este codigo con otras personas.</p>
                """
            : """
                <p>Regresa a UTAFLOW e inicia
                una nueva autorizacion.</p>
                """;

        return Content(
            $$"""
            <!DOCTYPE html>
            <html lang="es">
            <head>
                <meta charset="utf-8">
                <meta name="viewport"
                      content="width=device-width, initial-scale=1">
                <title>UTAFLOW | GitHub</title>
                <style>
                    * { box-sizing: border-box; }
                    body {
                        margin: 0;
                        min-height: 100vh;
                        display: grid;
                        place-items: center;
                        background: #f2f5fb;
                        color: #17243d;
                        font-family: system-ui, sans-serif;
                        padding: 24px;
                    }
                    main {
                        background: white;
                        width: min(100%, 560px);
                        padding: 38px;
                        border: 1px solid #dbe3ef;
                        border-radius: 24px;
                        box-shadow: 0 14px 45px #1b315012;
                    }
                    small {
                        color: #4359e8;
                        font-weight: 800;
                        letter-spacing: 2px;
                    }
                    p {
                        line-height: 1.6;
                        color: #53627d;
                    }
                    .codigo {
                        font-family: monospace;
                        background: #edf2ff;
                        color: #344bd2;
                        padding: 20px;
                        border-radius: 12px;
                        letter-spacing: 3px;
                        text-align: center;
                        font-size: clamp(16px, 4vw, 28px);
                        font-weight: bold;
                        user-select: all;
                    }
                </style>
            </head>
            <body>
                <main>
                    <small>UTAFLOW · GITHUB</small>
                    <h1>{{titulo}}</h1>
                    <p>{{detalle}}</p>
                    {{bloqueCodigo}}
                </main>
            </body>
            </html>
            """,
            "text/html; charset=utf-8"
        );
    }
}
