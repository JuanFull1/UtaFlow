using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using UtaFlow.Api.Integrations;
using UtaFlow.Application.Solicitudes;
using UtaFlow.Infrastructure.Authentication;
using UtaFlow.Infrastructure.Solicitudes;

namespace UtaFlow.Api.Controllers;

public sealed record CommitTrazabilidad(
    string Sha,
    string Mensaje,
    string? Autor,
    long? AutorId,
    string? Fecha,
    string Url,
    bool DelResponsable
);

public sealed record EntregaGitHub(
    bool RecursosRegistrados,
    bool IssueValido,
    bool PuedeIniciar,
    bool PuedeEntregar,
    int? PrNumero,
    string? PrEstado,
    int PrCommitsResponsable,
    bool RevisionAprobada,
    string? Revisor,
    long? RevisorId,
    bool Integrado,
    string? RevisionIntegrada,
    string? UrlPr,
    string Rama,
    string Motivo
);

public sealed record ResultadoGitHubCambio(
    object Datos,
    EntregaGitHub Entrega
);

public sealed class GitHubTrazabilidadService
{
    private readonly HttpClient http;
    private readonly IConfiguration configuracion;
    private readonly SqlConnectionFactory conexiones;

    public GitHubTrazabilidadService(
        HttpClient http,
        IConfiguration configuracion,
        SqlConnectionFactory conexiones)
    {
        this.http = http;
        this.configuracion = configuracion;
        this.conexiones = conexiones;

        http.BaseAddress = new Uri("https://api.github.com/");
        http.Timeout = TimeSpan.FromSeconds(20);

        http.DefaultRequestHeaders.UserAgent.Add(
            new ProductInfoHeaderValue("UtaFlow", "1.0"));

        http.DefaultRequestHeaders.Accept.Add(
            new MediaTypeWithQualityHeaderValue(
                "application/vnd.github+json"));

        http.DefaultRequestHeaders.TryAddWithoutValidation(
            "X-GitHub-Api-Version", "2026-03-10");
    }

    private static JsonElement Campo(JsonElement e, string nombre)
        => e.ValueKind == JsonValueKind.Object &&
           e.TryGetProperty(nombre, out var valor)
            ? valor : default;

    private static string? Texto(JsonElement e, string nombre)
    {
        var v = Campo(e, nombre);
        return v.ValueKind == JsonValueKind.String
            ? v.GetString() : null;
    }

    private static long? Numero(JsonElement e, string nombre)
    {
        var v = Campo(e, nombre);
        return v.ValueKind == JsonValueKind.Number &&
               v.TryGetInt64(out var n) ? n : null;
    }

    private static JsonElement[] Lista(JsonElement e)
        => e.ValueKind == JsonValueKind.Array
            ? e.EnumerateArray().ToArray()
            : [];

    private async Task<JsonElement?> LeerAsync(
        string ruta,
        CancellationToken ct,
        bool permitir404 = false)
    {
        using var respuesta = await http.GetAsync(ruta, ct);

        if (permitir404 &&
            respuesta.StatusCode == HttpStatusCode.NotFound)
            return null;

        if (!respuesta.IsSuccessStatusCode)
            throw new GitHubConsultaException(
                $"GitHub respondio HTTP {(int)respuesta.StatusCode}.");

        using var documento = await JsonDocument.ParseAsync(
            await respuesta.Content.ReadAsStreamAsync(ct),
            cancellationToken: ct);

        return documento.RootElement.Clone();
    }

    private sealed record Registro(
        string Rama,
        string RamaBase,
        bool RamaRegistrada,
        int? NumeroIssue,
        bool IssueVerificado
    );

    private async Task<Registro?> ObtenerRegistroAsync(
        GitHubAsignacionDto asignacion,
        string codigo,
        CancellationToken ct)
    {
        await using var conexion = await conexiones.OpenAsync(ct);
        await using var comando = conexion.CreateCommand();

        comando.CommandText = """
            SELECT Rama, RamaBase, RamaRegistrada,
                   NumeroIssue, IssueVerificado
            FROM dbo.GitHubRecursoCambio
            WHERE IdSolicitud = @Id
              AND IdDesarrollador = @Desarrollador
              AND GitHubId = @GitHubId
              AND Repositorio = @Repositorio
              AND CodigoCambio = @Codigo;
            """;

        comando.Parameters.AddWithValue("@Id", asignacion.IdSolicitud);
        comando.Parameters.AddWithValue("@Desarrollador", asignacion.IdDesarrollador);
        comando.Parameters.AddWithValue("@GitHubId", asignacion.GitHubId);
        comando.Parameters.AddWithValue("@Repositorio", asignacion.Repositorio);
        comando.Parameters.AddWithValue("@Codigo", codigo);

        await using var lector = await comando.ExecuteReaderAsync(ct);

        if (!await lector.ReadAsync(ct))
            return null;

        return new Registro(
            lector.GetString(0),
            lector.GetString(1),
            lector.GetBoolean(2),
            lector.IsDBNull(3) ? null : lector.GetInt32(3),
            lector.GetBoolean(4)
        );
    }

    public async Task<object> ConsultarAsync(
        GitHubAsignacionDto asignacion,
        string codigo,
        string? ramaRegistrada,
        CancellationToken ct)
        => (await VerificarAsync(
            asignacion, codigo, ramaRegistrada, ct)).Datos;

    public async Task<ResultadoGitHubCambio> VerificarAsync(
        GitHubAsignacionDto asignacion,
        string codigo,
        string? ramaRegistrada,
        CancellationToken ct)
    {
        var repo = configuracion["GitHub:Repositorio"]?.Trim();

        if (string.IsNullOrWhiteSpace(repo) ||
            !string.Equals(repo, "JuanFull1/EcuaRutas",
                StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(repo, asignacion.Repositorio,
                StringComparison.OrdinalIgnoreCase))
            throw new GitHubConsultaException(
                "Repositorio no autorizado.");

        if (!Regex.IsMatch(codigo,
                @"^[A-Z0-9]{2,6}-[A-Z0-9]{2,6}-\d{4,10}$"))
            throw new GitHubConsultaException(
                "Identificador de cambio no valido.");

        var registro = await ObtenerRegistroAsync(
            asignacion, codigo, ct);

        var baseGit = configuracion["GitHub:RamaBase"]?.Trim();

        if (string.IsNullOrWhiteSpace(baseGit))
            baseGit = "develop";

        if (baseGit != "develop")
            throw new GitHubConsultaException(
                "La rama de integracion debe ser develop.");

        var esperada = $"feature/{codigo.ToLowerInvariant()}";

        var rama = registro?.Rama ??
                   ramaRegistrada?.Trim() ??
                   esperada;

        if (string.IsNullOrWhiteSpace(rama))
            rama = esperada;

        if (!Regex.IsMatch(rama,
                @"^feature/[A-Za-z0-9][A-Za-z0-9._/-]{0,141}$") ||
            rama.Contains("..") ||
            rama.Contains("//") ||
            rama.Split('/').Any(p =>
                p.StartsWith(".") || p.EndsWith(".lock") ||
                p.EndsWith(".")) ||
            rama.EndsWith("/"))
            throw new GitHubConsultaException(
                "Rama de trabajo no valida.");

        var recursosRegistrados =
            registro is not null &&
            registro.RamaRegistrada &&
            registro.IssueVerificado &&
            registro.NumeroIssue is > 0 &&
            registro.RamaBase == baseGit &&
            registro.Rama == esperada;

        var ruta = $"repos/{repo}";
        var ramaCodificada = Uri.EscapeDataString(rama);

        var ramaJson = await LeerAsync(
            $"{ruta}/branches/{ramaCodificada}", ct, true);

        var shaRama = Texto(
            Campo(ramaJson ?? default, "commit"), "sha");

        var patron = new Regex(
            $@"(?<![A-Z0-9]){Regex.Escape(codigo)}(?![A-Z0-9])",
            RegexOptions.IgnoreCase);

        JsonElement[] issuesJson = [];

        if (registro?.NumeroIssue is int numeroIssue)
        {
            var issue = await LeerAsync(
                $"{ruta}/issues/{numeroIssue}", ct, true);

            if (issue.HasValue &&
                Campo(issue.Value, "pull_request").ValueKind ==
                    JsonValueKind.Undefined)
                issuesJson = [issue.Value];
        }
        else
        {
            // Compatibilidad con auditorias antiguas.
            // Una coincidencia por titulo no autoriza la entrega.
            var consulta = Uri.EscapeDataString(
                $"repo:{repo} is:issue in:title \"{codigo}\"");

            var busqueda = await LeerAsync(
                $"search/issues?q={consulta}&per_page=100", ct);

            issuesJson = Lista(
                Campo(busqueda ?? default, "items"));
        }

        var issues = issuesJson
            .Where(i => patron.IsMatch(Texto(i, "title") ?? ""))
            .Select(i => new
            {
                numero = Numero(i, "number"),
                titulo = Texto(i, "title"),
                estado = Texto(i, "state"),
                url = Texto(i, "html_url"),
                responsableCoincide = Lista(Campo(i, "assignees"))
                    .Any(a => Numero(a, "id") == asignacion.GitHubId)
            }).ToArray();

        var issueValido = recursosRegistrados &&
            issues.Any(i =>
                i.numero == registro!.NumeroIssue &&
                i.responsableCoincide);

        var head = Uri.EscapeDataString(
            $"{repo.Split('/')[0]}:{rama}");

        var prsJson = await LeerAsync(
            $"{ruta}/pulls?state=all&head={head}&base=develop" +
            "&sort=created&direction=desc&per_page=10", ct);

        bool PrCoincide(JsonElement p)
            => Texto(Campo(p, "head"), "ref") == rama &&
               Texto(Campo(p, "base"), "ref") == baseGit &&
               string.Equals(
                   Texto(Campo(Campo(p, "head"), "repo"), "full_name"),
                   repo, StringComparison.OrdinalIgnoreCase);

        var prs = Lista(prsJson ?? default)
            .Where(PrCoincide)
            .OrderByDescending(p => Numero(p, "number"))
            .ToArray();

        var commits = new Dictionary<string, CommitTrazabilidad>(
            StringComparer.OrdinalIgnoreCase);

        void AgregarCommits(JsonElement elementos)
        {
            foreach (var elemento in Lista(elementos))
            {
                var sha = Texto(elemento, "sha");

                if (string.IsNullOrWhiteSpace(sha))
                    continue;

                var detalle = Campo(elemento, "commit");
                var autor = Campo(elemento, "author");
                var autorId = Numero(autor, "id");

                commits.TryAdd(sha, new CommitTrazabilidad(
                    sha,
                    (Texto(detalle, "message") ?? "").Split('\n')[0],
                    Texto(autor, "login"),
                    autorId,
                    Texto(Campo(detalle, "author"), "date"),
                    $"https://github.com/{repo}/commit/{sha}",
                    autorId == asignacion.GitHubId
                ));
            }
        }

        var prNumero = prs.Length > 0
            ? (int?)Numero(prs[0], "number") : null;

        int propiosPr = 0;

        foreach (var pr in prs)
        {
            var numero = Numero(pr, "number");

            var datos = await LeerAsync(
                $"{ruta}/pulls/{numero}/commits?per_page=100", ct);

            AgregarCommits(datos ?? default);

            if (numero == prNumero)
            {
                propiosPr = Lista(datos ?? default)
                    .Where(c => Numero(Campo(c, "author"), "id") ==
                        asignacion.GitHubId)
                    .Select(c => Texto(c, "sha"))
                    .Distinct()
                    .Count();
            }
        }

        if (ramaJson.HasValue)
        {
            var comparacion = await LeerAsync(
                $"{ruta}/compare/develop...{ramaCodificada}?per_page=100",
                ct);

            AgregarCommits(
                Campo(comparacion ?? default, "commits"));
        }

        string? prEstado = null;
        string? revisor = null;
        long? revisorId = null;
        string? revisionIntegrada = null;
        bool revisionAprobada = false;
        bool integrado = false;
        bool ramaSinCambiosPosteriores = false;

        if (prNumero.HasValue)
        {
            var pr = (await LeerAsync(
                $"{ruta}/pulls/{prNumero}", ct))!.Value;

            if (!PrCoincide(pr))
                throw new GitHubConsultaException(
                    "El Pull Request no coincide con el cambio.");

            var shaHead = Texto(Campo(pr, "head"), "sha");
            var shaMerge = Texto(pr, "merge_commit_sha");
            var autorPr = Numero(Campo(pr, "user"), "id");
            var fusionado = Campo(pr, "merged").ValueKind ==
                JsonValueKind.True;

            prEstado = fusionado ? "merged" : Texto(pr, "state");

            ramaSinCambiosPosteriores =
                !ramaJson.HasValue || shaRama == shaHead;

            var reviewsJson = await LeerAsync(
                $"{ruta}/pulls/{prNumero}/reviews?per_page=100", ct);

            var reviews = Lista(reviewsJson ?? default);

            // Si hay mas registros, no se afirma que la revision
            // este validada hasta disponer de toda la evidencia.
            if (reviews.Length < 100)
            {
                var decisiones = reviews
                    .Where(r =>
                        Texto(r, "state") is
                            "APPROVED" or "CHANGES_REQUESTED" or "DISMISSED")
                    .Where(r =>
                        Numero(Campo(r, "user"), "id") is > 0)
                    .GroupBy(r => Numero(Campo(r, "user"), "id"))
                    .Select(g => g.OrderByDescending(
                        r => Numero(r, "id")).First())
                    .ToArray();

                var aprobacion = decisiones.FirstOrDefault(r =>
                    Texto(r, "state") == "APPROVED" &&
                    Texto(r, "commit_id") == shaHead &&
                    Numero(Campo(r, "user"), "id") != asignacion.GitHubId &&
                    Numero(Campo(r, "user"), "id") != autorPr &&
                    (Texto(r, "author_association") is
                        "OWNER" or "MEMBER" or "COLLABORATOR") &&
                    DateTimeOffset.TryParse(
                        Texto(r, "submitted_at"), out var fechaRevision) &&
                    (!fusionado ||
                        (DateTimeOffset.TryParse(
                            Texto(pr, "merged_at"), out var fechaMerge) &&
                        fechaRevision <= fechaMerge)));

                revisionAprobada =
                    aprobacion.ValueKind == JsonValueKind.Object &&
                    !decisiones.Any(r =>
                        Texto(r, "state") == "CHANGES_REQUESTED");

                if (revisionAprobada)
                {
                    revisor = Texto(Campo(aprobacion, "user"), "login");
                    revisorId = Numero(Campo(aprobacion, "user"), "id");
                }
            }

            if (fusionado &&
                !string.IsNullOrWhiteSpace(shaMerge) &&
                Regex.IsMatch(shaMerge, "^[a-fA-F0-9]{40}$"))
            {
                var pertenece = await LeerAsync(
                    $"{ruta}/compare/{shaMerge}...develop", ct, true);

                integrado =
                    Texto(pertenece ?? default, "status") is
                        "ahead" or "identical";

                if (integrado)
                    revisionIntegrada = $"develop@{shaMerge}";
            }
        }

        var listaCommits = commits.Values
            .OrderByDescending(c => c.Fecha).ToArray();

        var propios = listaCommits.Count(c => c.DelResponsable);

        var puedeIniciar = issueValido && ramaJson.HasValue;

        var motivo =
            !recursosRegistrados
                ? "El comite debe preparar la rama y el Issue."
            : !issueValido
                ? "Comprueba el Issue registrado y su responsable."
            : !ramaJson.HasValue && !integrado
                ? "No se encuentra la rama de implementacion."
            : propios == 0
                ? "Sube los commits de la implementacion."
            : !prNumero.HasValue
                ? "Crea un Pull Request hacia develop."
            : propiosPr == 0
                ? "El PR debe contener commits del responsable."
            : prEstado == "closed"
                ? "El PR fue cerrado sin integrarse."
            : !revisionAprobada
                ? "Se requiere la aprobacion tecnica de otro colaborador."
            : !integrado
                ? "Integra el Pull Request autorizado en develop."
            : !ramaSinCambiosPosteriores
                ? "La rama contiene cambios posteriores a la integracion."
            : "Evidencia validada. Registra las pruebas y envia a revision.";

        var puedeEntregar =
            recursosRegistrados &&
            issueValido &&
            propiosPr > 0 &&
            revisionAprobada &&
            integrado &&
            ramaSinCambiosPosteriores;

        var entrega = new EntregaGitHub(
            recursosRegistrados,
            issueValido,
            puedeIniciar,
            puedeEntregar,
            prNumero,
            prEstado,
            propiosPr,
            revisionAprobada,
            revisor,
            revisorId,
            integrado,
            revisionIntegrada,
            prNumero.HasValue
                ? $"https://github.com/{repo}/pull/{prNumero}" : null,
            rama,
            motivo
        );

        var resumen = new
        {
            asignada = true,
            asignacion,
            codigo,
            repositorio = repo,
            ramaBase = baseGit,
            rama,
            ramaEsperada = esperada,
            origenRama = recursosRegistrados
                ? "Vinculada en UTAFLOW"
                : "Referencia historica o esperada",
            ramaDisponible = ramaJson.HasValue,
            ramaUrl = $"https://github.com/{repo}/tree/{ramaCodificada}",
            issues,
            pullRequests = prs.Select(p => new
            {
                numero = Numero(p, "number"),
                titulo = Texto(p, "title"),
                estado = Texto(p, "merged_at") is not null
                    ? "merged" : Texto(p, "state"),
                autor = Texto(Campo(p, "user"), "login"),
                url = Texto(p, "html_url")
            }).ToArray(),
            commits = listaCommits,
            commitsResponsable = propios,
            entrega,
            consultado = DateTimeOffset.UtcNow,
            aviso = "Evidencia consultada: hasta 10 PR y 100 commits por consulta. La integracion en develop no implica despliegue en produccion."
        };

        return new ResultadoGitHubCambio(resumen, entrega);
    }
}

[ApiController]
[Authorize(Roles = "COMITE,EXPERTO")]
[Route("api/github/trazabilidad")]
public sealed class GitHubTrazabilidadController(
    GitHubTrazabilidadService github,
    SqlGitHubAsignacionesRepository asignaciones,
    ISolicitudesInternasRepository solicitudes
) : ControllerBase
{
    [HttpGet("{id:int}")]
    public async Task<IActionResult> Consultar(
        int id, CancellationToken ct)
    {
        if (id <= 0)
            return BadRequest();

        var asignacion = await asignaciones.ObtenerAsync(id, ct);

        if (!User.IsInRole("COMITE"))
        {
            if (!int.TryParse(
                    User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value,
                    out var usuario) ||
                asignacion?.IdDesarrollador != usuario)
                return Forbid();
        }

        if (asignacion is null)
            return Ok(new { asignada = false });

        var codigo = await solicitudes.ObtenerIdentificadorBaseAsync(id, ct);

        if (codigo is null)
            return NotFound();

        var ciclo = await solicitudes.ObtenerCicloAsync(id, ct);

        var ramaRegistrada = ciclo?
            .FirstOrDefault(p => p.Key.Equals(
                "RamaGit", StringComparison.OrdinalIgnoreCase))
            .Value?.ToString();

        try
        {
            return Ok(await github.ConsultarAsync(
                asignacion, codigo, ramaRegistrada, ct));
        }
        catch (GitHubConsultaException ex)
        {
            return StatusCode(502, new { mensaje = ex.Message });
        }
        catch (OperationCanceledException)
            when (!ct.IsCancellationRequested)
        {
            return StatusCode(504, new
            {
                mensaje = "GitHub excedio el tiempo de respuesta."
            });
        }
        catch (Exception ex) when (
            ex is HttpRequestException or JsonException or
                KeyNotFoundException or InvalidOperationException)
        {
            return StatusCode(502, new
            {
                mensaje = "No se pudo comprobar la evidencia en GitHub."
            });
        }
    }
}
