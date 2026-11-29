using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace UtaFlow.Api.Integrations;

public sealed partial class GitHubRepositorioService
{
    private sealed record EventoAuditoria(
        string Tipo,
        string Clave,
        long? GitHubId,
        string? Login,
        string Titulo,
        string Url,
        DateTimeOffset Fecha,
        string? Estado
    );

    private static JsonElement CampoAud(
        JsonElement elemento, string campo)
        => elemento.ValueKind == JsonValueKind.Object &&
           elemento.TryGetProperty(campo, out var valor)
            ? valor : default;

    private static string? TextoAud(
        JsonElement elemento, string campo)
    {
        var valor = CampoAud(elemento, campo);

        return valor.ValueKind == JsonValueKind.String
            ? valor.GetString() : null;
    }

    private static long? IdAud(
        JsonElement elemento, string campo)
    {
        var valor = CampoAud(elemento, campo);

        return valor.ValueKind == JsonValueKind.Number &&
               valor.TryGetInt64(out var numero)
            ? numero : null;
    }

    private static DateTimeOffset? FechaAud(
        JsonElement elemento, string campo)
        => DateTimeOffset.TryParse(
            TextoAud(elemento, campo),
            CultureInfo.InvariantCulture,
            DateTimeStyles.None,
            out var fecha)
                ? fecha : null;

    private async Task<(List<JsonElement> Datos, bool Limitado)>
        PaginarAuditoriaAsync(
            string ruta,
            int maxPaginas,
            CancellationToken ct,
            Func<JsonElement, bool>? detener = null)
    {
        var resultado = new List<JsonElement>();

        var separador = ruta.Contains('?') ? "&" : "?";

        for (int pagina = 1; pagina <= maxPaginas; pagina++)
        {
            var json = await ObtenerAsync(
                $"{ruta}{separador}per_page=100&page={pagina}", ct);

            var elementos = json.EnumerateArray().ToArray();

            resultado.AddRange(elementos);

            if (elementos.Length < 100 ||
                (detener is not null && elementos.Any(detener)))
                return (resultado, false);
        }

        return (resultado, true);
    }

    public async Task<object> ConsultarParticipacionAsync(
        DateOnly desde,
        DateOnly hasta,
        CancellationToken ct)
    {
        var repo = configuracion["GitHub:Repositorio"]?.Trim();

        if (!string.Equals(repo, "JuanFull1/EcuaRutas",
            StringComparison.OrdinalIgnoreCase))
            throw new GitHubConsultaException(
                "Repositorio no autorizado.");

        var ramaBase = configuracion["GitHub:RamaBase"]?.Trim();

        if (string.IsNullOrWhiteSpace(ramaBase))
            ramaBase = "develop";

        var zona = TimeSpan.FromHours(-5);

        var inicio = new DateTimeOffset(
            desde.ToDateTime(TimeOnly.MinValue), zona);

        var fin = new DateTimeOffset(
            hasta.AddDays(1).ToDateTime(TimeOnly.MinValue), zona);

        bool EnPeriodo(DateTimeOffset? fecha)
            => fecha.HasValue &&
               fecha.Value >= inicio &&
               fecha.Value < fin;

        var ruta = $"repos/{repo}";
        var web = $"https://github.com/{repo}";

        var eventos = new ConcurrentBag<EventoAuditoria>();

        var advertencias = new ConcurrentBag<string>();

        void Agregar(
            string tipo,
            string clave,
            JsonElement autor,
            string titulo,
            string url,
            DateTimeOffset? fecha,
            string? estado = null)
        {
            if (!EnPeriodo(fecha))
                return;

            eventos.Add(new EventoAuditoria(
                tipo,
                clave,
                IdAud(autor, "id"),
                TextoAud(autor, "login"),
                titulo,
                url,
                fecha!.Value,
                estado
            ));
        }

        void AgregarCommit(JsonElement commit)
        {
            var sha = TextoAud(commit, "sha");

            if (string.IsNullOrWhiteSpace(sha) ||
                !Regex.IsMatch(sha, "^[a-fA-F0-9]{40}$"))
                return;

            var detalle = CampoAud(commit, "commit");

            Agregar(
                "COMMIT", sha,
                CampoAud(commit, "author"),
                (TextoAud(detalle, "message") ?? "Commit")
                    .Split('\n')[0],
                $"{web}/commit/{sha}",
                FechaAud(CampoAud(detalle, "author"), "date"));
        }

        // 1. Commits de la rama de integracion.

        var since = Uri.EscapeDataString(
            inicio.UtcDateTime.ToString("O"));

        var until = Uri.EscapeDataString(
            fin.UtcDateTime.ToString("O"));

        var commits = await PaginarAuditoriaAsync(
            $"{ruta}/commits?sha={Uri.EscapeDataString(ramaBase)}" +
            $"&since={since}&until={until}",
            5, ct);

        foreach (var commit in commits.Datos)
            AgregarCommit(commit);

        if (commits.Limitado)
            advertencias.Add(
                "Se alcanzo el limite de commits de la rama base.");

        // 2. Pull Requests creados durante el periodo.
        // Se incluyen todos los destinos del repositorio.

        var consultaPr = await PaginarAuditoriaAsync(
            $"{ruta}/pulls?state=all&sort=created&direction=desc",
            5, ct,
            p => FechaAud(p, "created_at") is { } f && f < inicio);

        if (consultaPr.Limitado)
            advertencias.Add(
                "Se alcanzo el limite de consulta de Pull Requests.");

        var prs = consultaPr.Datos
            .Where(p => EnPeriodo(FechaAud(p, "created_at")))
            .DistinctBy(p => IdAud(p, "number"))
            .ToArray();

        foreach (var pr in prs)
        {
            var numero = IdAud(pr, "number");

            if (!numero.HasValue)
                continue;

            Agregar(
                "PR",
                numero.Value.ToString(),
                CampoAud(pr, "user"),
                TextoAud(pr, "title") ?? "Pull Request",
                $"{web}/pull/{numero}",
                FechaAud(pr, "created_at"),
                TextoAud(pr, "merged_at") is not null
                    ? "merged" : TextoAud(pr, "state"));
        }

        // 3. Commits y revisiones de los PR del periodo.
        // Tambien permite detectar commits de PR aun abiertos.

        const int maxPrDetallados = 60;

        using var puerta = new SemaphoreSlim(4);

        var tareas = prs.Take(maxPrDetallados).Select(async pr =>
        {
            await puerta.WaitAsync(ct);

            try
            {
                var numero = IdAud(pr, "number");

                if (!numero.HasValue)
                    return;

                var prCommits = await PaginarAuditoriaAsync(
                    $"{ruta}/pulls/{numero}/commits", 3, ct);

                foreach (var commit in prCommits.Datos)
                    AgregarCommit(commit);

                if (prCommits.Limitado || prCommits.Datos.Count >= 250)
                    advertencias.Add(
                        $"Limite de commits alcanzado en PR #{numero}.");

                var revisiones = await PaginarAuditoriaAsync(
                    $"{ruta}/pulls/{numero}/reviews", 3, ct);

                foreach (var revision in revisiones.Datos)
                {
                    var id = IdAud(revision, "id");
                    var estado = TextoAud(revision, "state");

                    if (!id.HasValue ||
                        estado is not (
                            "APPROVED" or "CHANGES_REQUESTED" or
                            "COMMENTED" or "DISMISSED"))
                        continue;

                    Agregar(
                        "REVISION",
                        id.Value.ToString(),
                        CampoAud(revision, "user"),
                        $"PR #{numero}: {TextoAud(pr, "title")}",
                        $"{web}/pull/{numero}#pullrequestreview-{id}",
                        FechaAud(revision, "submitted_at"),
                        estado);
                }

                if (revisiones.Limitado)
                    advertencias.Add(
                        $"Limite de revisiones alcanzado en PR #{numero}.");
            }
            finally
            {
                puerta.Release();
            }
        });

        await Task.WhenAll(tareas);

        if (prs.Length > maxPrDetallados)
            advertencias.Add(
                "Solo se consultaron los detalles de 60 Pull Requests.");

        // 4. Issues creados en el periodo.
        // Las asignaciones corresponden al responsable actual.

        var consultaIssues = await PaginarAuditoriaAsync(
            $"{ruta}/issues?state=all&sort=created&direction=desc",
            5, ct,
            i => FechaAud(i, "created_at") is { } f && f < inicio);

        foreach (var issue in consultaIssues.Datos)
        {
            if (CampoAud(issue, "pull_request").ValueKind !=
                    JsonValueKind.Undefined ||
                !EnPeriodo(FechaAud(issue, "created_at")))
                continue;

            var numero = IdAud(issue, "number");

            if (!numero.HasValue)
                continue;

            var titulo = TextoAud(issue, "title") ?? "Issue";

            var url = $"{web}/issues/{numero}";

            var fecha = FechaAud(issue, "created_at");

            Agregar(
                "ISSUE_CREADO",
                numero.Value.ToString(),
                CampoAud(issue, "user"),
                titulo, url, fecha,
                TextoAud(issue, "state"));

            var asignados = CampoAud(issue, "assignees");

            if (asignados.ValueKind != JsonValueKind.Array)
                continue;

            foreach (var asignado in asignados.EnumerateArray())
            {
                var id = IdAud(asignado, "id");

                if (!id.HasValue)
                    continue;

                Agregar(
                    "ISSUE_ASIGNADO",
                    $"{numero}-{id}",
                    asignado,
                    titulo, url, fecha,
                    TextoAud(issue, "state"));
            }
        }

        if (consultaIssues.Limitado)
            advertencias.Add(
                "Se alcanzo el limite de consulta de Issues.");

        // 5. Consolidar por identificador numerico.
        // Un SHA repetido en varios PR se cuenta una sola vez.

        var unicos = eventos
            .DistinctBy(e => (e.Tipo, e.Clave))
            .ToArray();

        var cuentas = unicos
            .Where(e => e.GitHubId is > 0)
            .GroupBy(e => e.GitHubId!.Value)
            .Select(g => new
            {
                gitHubId = g.Key,

                login = g.OrderByDescending(e => e.Fecha)
                    .Select(e => e.Login)
                    .FirstOrDefault(login => login is not null),

                commits = g.Count(e => e.Tipo == "COMMIT"),

                pullRequests = g.Count(e => e.Tipo == "PR"),

                revisiones = g.Count(e => e.Tipo == "REVISION"),

                aprobaciones = g.Count(e =>
                    e.Tipo == "REVISION" &&
                    e.Estado == "APPROVED"),

                issuesCreados = g.Count(e =>
                    e.Tipo == "ISSUE_CREADO"),

                issuesAsignados = g.Count(e =>
                    e.Tipo == "ISSUE_ASIGNADO"),

                eventos = g.OrderByDescending(e => e.Fecha)
                    .Take(15)
                    .ToArray()
            })
            .OrderByDescending(c => c.commits)
            .ToArray();

        return new
        {
            repositorio = repo,
            ramaBase,
            desde,
            hasta,
            consultado = DateTimeOffset.UtcNow,
            cuentas,

            commitsConsultados = unicos.Count(
                e => e.Tipo == "COMMIT"),

            prConsultados = prs.Length,

            prDetallados = Math.Min(
                prs.Length, maxPrDetallados),

            sinIdentificar = unicos.Count(
                e => !e.GitHubId.HasValue),

            parcial = !advertencias.IsEmpty,

            advertencias = advertencias
                .Distinct()
                .ToArray()
        };
    }
}
