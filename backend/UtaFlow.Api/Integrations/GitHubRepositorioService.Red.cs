using System.Text.Json;
using System.Text.RegularExpressions;

namespace UtaFlow.Api.Integrations;

public sealed partial class GitHubRepositorioService
{
    private sealed record RamaRed(string Nombre, string Sha);

    private sealed record NodoRed(
        string Sha,
        string Mensaje,
        string? Autor,
        long? GitHubId,
        string? AvatarUrl,
        string? Fecha,
        string? Url,
        string[] Padres,
        List<string> Ramas
    );

    public async Task<object> ConsultarRedAsync(
        string[] solicitadas,
        CancellationToken ct
    )
    {
        var repo = configuracion["GitHub:Repositorio"]?.Trim();

        if (
            string.IsNullOrWhiteSpace(repo) ||
            !Regex.IsMatch(repo, @"^[A-Za-z0-9-]+/[A-Za-z0-9_.-]+$") ||
            repo.EndsWith("/.") ||
            repo.EndsWith("/..")
        )
        {
            throw new GitHubConsultaException(
                "Repositorio GitHub invalido."
            );
        }

        var ruta = $"repos/{repo}";
        var info = await ObtenerAsync(ruta, ct);
        var principal = Texto(info, "default_branch") ?? "main";
        var integracion = configuracion["GitHub:RamaBase"] ?? "develop";

        var disponibles = new List<RamaRed>();
        var limiteRamas = false;

        for (var pagina = 1; pagina <= 3; pagina++)
        {
            var datos = await ObtenerAsync(
                $"{ruta}/branches?per_page=100&page={pagina}",
                ct
            );

            var lote = datos.EnumerateArray()
                .Select(r => new RamaRed(
                    Texto(r, "name") ?? "",
                    Texto(r.GetProperty("commit"), "sha") ?? ""
                ))
                .Where(r => r.Nombre.Length > 0 && r.Sha.Length > 0)
                .ToArray();

            disponibles.AddRange(lote);

            if (datos.GetArrayLength() < 100)
                break;

            limiteRamas = pagina == 3;
        }

        disponibles = disponibles
            .DistinctBy(r => r.Nombre)
            .OrderBy(r => r.Nombre)
            .ToList();

        var nombres = solicitadas.Length == 0
            ? new[] { principal, integracion }
                .Concat(disponibles
                    .Where(r => r.Nombre.StartsWith("feature/ecr-"))
                    .Select(r => r.Nombre))
                .Concat(disponibles.Select(r => r.Nombre))
                .Distinct()
                .Where(n => disponibles.Any(r => r.Nombre == n))
                .Take(6)
                .ToArray()
            : solicitadas.Distinct().ToArray();

        if (nombres.Length > 6)
            throw new GitHubConsultaException(
                "Selecciona un maximo de seis ramas."
            );

        var elegidas = new List<RamaRed>();

        foreach (var nombre in nombres)
        {
            var rama = disponibles.FirstOrDefault(
                r => r.Nombre == nombre
            );

            if (rama is null)
                throw new GitHubConsultaException(
                    "Una rama seleccionada ya no esta disponible."
                );

            elegidas.Add(rama);
        }

        // Se consulta el SHA de cada referencia, no un nombre mutable.
        var resultados = await Task.WhenAll(
            elegidas.Select(async rama =>
            {
                var datos = await ObtenerAsync(
                    $"{ruta}/commits?sha={Uri.EscapeDataString(rama.Sha)}" +
                    "&per_page=40",
                    ct
                );

                return (Rama: rama, Datos: datos);
            })
        );

        var nodos = new Dictionary<string, NodoRed>();
        var ramasConLimite = new List<string>();

        foreach (var resultado in resultados)
        {
            if (resultado.Datos.GetArrayLength() == 40)
                ramasConLimite.Add(resultado.Rama.Nombre);

            foreach (var item in resultado.Datos.EnumerateArray())
            {
                var sha = Texto(item, "sha");

                if (string.IsNullOrWhiteSpace(sha))
                    continue;

                if (nodos.TryGetValue(sha, out var existente))
                {
                    existente.Ramas.Add(resultado.Rama.Nombre);
                    continue;
                }

                var commit = item.GetProperty("commit");
                long? id = null;
                string? avatar = null;
                string? fecha = null;

                if (
                    item.TryGetProperty("author", out var autor) &&
                    autor.ValueKind == JsonValueKind.Object
                )
                {
                    if (
                        autor.TryGetProperty("id", out var valorId) &&
                        valorId.ValueKind == JsonValueKind.Number &&
                        valorId.TryGetInt64(out var numero)
                    )
                    {
                        id = numero;
                    }

                    avatar = Texto(autor, "avatar_url");
                }

                if (
                    commit.TryGetProperty("author", out var firma) &&
                    firma.ValueKind == JsonValueKind.Object
                )
                {
                    fecha = Texto(firma, "date");
                }

                var padres = item.GetProperty("parents")
                    .EnumerateArray()
                    .Select(p => Texto(p, "sha") ?? "")
                    .Where(p => p.Length > 0)
                    .ToArray();

                nodos.Add(sha, new NodoRed(
                    sha,
                    (Texto(commit, "message") ?? "").Split('\n')[0],
                    Usuario(item, "author"),
                    id,
                    avatar,
                    fecha,
                    Texto(item, "html_url"),
                    padres,
                    [resultado.Rama.Nombre]
                ));
            }
        }

        var padresFuera = nodos.Values
            .SelectMany(n => n.Padres)
            .Where(p => !nodos.ContainsKey(p))
            .Distinct()
            .Count();

        return new
        {
            repositorio = repo,
            ramaPrincipal = principal,
            ramaBase = integracion,
            ramasDisponibles = disponibles,
            ramas = elegidas,
            commits = nodos.Values.ToArray(),
            ramasConLimite,
            limiteRamas,
            padresFuera,
            consultado = DateTimeOffset.UtcNow
        };
    }
}