using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace UtaFlow.Api.Integrations;

public sealed record GitHubElemento(
    int Numero,
    string Titulo,
    string Estado,
    string? Autor,
    string? Url,
    string? Actualizado
);

public sealed record GitHubCommit(
    string? Sha,
    string Mensaje,
    string? Autor,
    string? NombreAutor,
    string? Fecha,
    string? Url
);

public sealed class GitHubConsultaException(
    string mensaje
) : Exception(mensaje)
{
}

public sealed partial class GitHubRepositorioService
{
    private readonly HttpClient http;
    private readonly IConfiguration configuracion;

    public GitHubRepositorioService(
        HttpClient http,
        IConfiguration configuracion
    )
    {
        this.http = http;
        this.configuracion = configuracion;

        http.BaseAddress = new Uri("https://api.github.com/");
        http.Timeout = TimeSpan.FromSeconds(20);

        http.DefaultRequestHeaders.UserAgent.Add(
            new ProductInfoHeaderValue("UtaFlow", "1.0")
        );

        http.DefaultRequestHeaders.Accept.Add(
            new MediaTypeWithQualityHeaderValue(
                "application/vnd.github+json"
            )
        );

        http.DefaultRequestHeaders.TryAddWithoutValidation(
            "X-GitHub-Api-Version",
            "2026-03-10"
        );
    }

    public async Task<object> ConsultarAsync(
        CancellationToken ct
    )
    {
        var repo = configuracion["GitHub:Repositorio"]?.Trim();

        var ramaBase = configuracion["GitHub:RamaBase"]?.Trim();

        if (string.IsNullOrWhiteSpace(ramaBase))
            ramaBase = "develop";

        if (
            string.IsNullOrWhiteSpace(repo) ||
            !Regex.IsMatch(
                repo,
                @"^[A-Za-z0-9-]+/[A-Za-z0-9_.-]+$"
            ) ||
            repo.EndsWith("/.") ||
            repo.EndsWith("/..")
        )
        {
            throw new GitHubConsultaException(
                "Configura un repositorio GitHub valido."
            );
        }



        var ruta = $"repos/{repo}";
        var ramaCodificada = Uri.EscapeDataString(ramaBase);

        // Informacion general del repositorio.
        var datos = await ObtenerAsync(ruta, ct);

        // Ramas existentes.
        var datosRamas = await ObtenerAsync(
            $"{ruta}/branches?per_page=30",
            ct
        );

        var ramas = datosRamas
            .EnumerateArray()
            .Select(r => new
            {
                nombre = Texto(r, "name"),
                protegida = Booleano(r, "protected"),
                sha = Texto(r.GetProperty("commit"), "sha")
            })
            .ToArray();

        // Verificacion independiente de la rama base.
        var datosRamaBase = await ConsultarJsonAsync(
            $"{ruta}/branches/{ramaCodificada}",
            ct,
            permitirNoEncontrado: true
        );

        var shaBase = datosRamaBase is { } baseInfo
            ? Texto(baseInfo.GetProperty("commit"), "sha")
            : null;

        // Issues. Se excluyen los Pull Requests.
        var issuesHabilitados = Booleano(datos, "has_issues");

        GitHubElemento[] issues = [];

        if (issuesHabilitados)
        {
            var datosIssues = await ObtenerAsync(
                $"{ruta}/issues?state=all" +
                "&per_page=30&sort=updated&direction=desc",
                ct
            );

            issues = datosIssues
                .EnumerateArray()
                .Where(i =>
                    !i.TryGetProperty("pull_request", out _)
                )
                .Select(Elemento)
                .ToArray();
        }

        // Pull Requests.
        var datosPr = await ObtenerAsync(
            $"{ruta}/pulls?state=all" +
            "&per_page=30&sort=updated&direction=desc",
            ct
        );

        var pullRequests = datosPr
            .EnumerateArray()
            .Select(Elemento)
            .ToArray();

        // Actividad reciente de la rama develop.
        GitHubCommit[] commits = [];

        if (datosRamaBase.HasValue)
        {
            var datosCommits = await ObtenerAsync(
                $"{ruta}/commits?sha={ramaCodificada}&per_page=20",
                ct
            );

            commits = datosCommits
                .EnumerateArray()
                .Select(Commit)
                .ToArray();
        }

        return new
        {
            conectado = true,
            repositorio = Texto(datos, "full_name") ?? repo,
            url = Texto(datos, "html_url"),
            privado = Booleano(datos, "private"),
            ramaPrincipal = Texto(datos, "default_branch"),
            ramaBase,
            ramaBaseDisponible = datosRamaBase.HasValue,
            shaBase,
            issuesHabilitados,
            ramas,
            issues,
            pullRequests,
            commits,
            consultado = DateTimeOffset.UtcNow
        };
    }

    private async Task<JsonElement> ObtenerAsync(
        string ruta,
        CancellationToken ct
    )
    {
        return (await ConsultarJsonAsync(ruta, ct))
            ?? throw new GitHubConsultaException(
                "GitHub devolvio una respuesta vacia."
            );
    }

    private async Task<JsonElement?> ConsultarJsonAsync(
        string ruta,
        CancellationToken ct,
        bool permitirNoEncontrado = false
    )
    {
        using var respuesta = await http.GetAsync(ruta, ct);

        if (
            permitirNoEncontrado &&
            respuesta.StatusCode == HttpStatusCode.NotFound
        )
        {
            return null;
        }

        if (!respuesta.IsSuccessStatusCode)
        {
            var mensaje = respuesta.StatusCode switch
            {
                HttpStatusCode.Unauthorized =>
                    "El token de GitHub no es valido o expiro.",

                HttpStatusCode.Forbidden =>
                    "GitHub rechazo la consulta por permisos " +
                    "insuficientes o limite de solicitudes.",

                HttpStatusCode.NotFound =>
                    "Recurso no encontrado o sin acceso en GitHub.",

                HttpStatusCode.TooManyRequests =>
                    "Se alcanzo el limite de consultas a GitHub.",

                _ =>
                    $"GitHub respondio con el codigo " +
                    $"{(int)respuesta.StatusCode}."
            };

            throw new GitHubConsultaException(mensaje);
        }

        using var documento = await JsonDocument.ParseAsync(
            await respuesta.Content.ReadAsStreamAsync(ct),
            cancellationToken: ct
        );

        return documento.RootElement.Clone();
    }

    private static GitHubElemento Elemento(JsonElement e)
    {
        var estado = Texto(e, "state") ?? "desconocido";

        if (
            e.TryGetProperty("merged_at", out var fusionado) &&
            fusionado.ValueKind == JsonValueKind.String
        )
        {
            estado = "merged";
        }

        return new GitHubElemento(
            e.GetProperty("number").GetInt32(),
            Texto(e, "title") ?? "(sin titulo)",
            estado,
            Usuario(e, "user"),
            Texto(e, "html_url"),
            Texto(e, "updated_at")
        );
    }

    private static GitHubCommit Commit(JsonElement e)
    {
        var detalle = e.GetProperty("commit");

        string? nombre = null;
        string? fecha = null;

        if (
            detalle.TryGetProperty("author", out var autor) &&
            autor.ValueKind == JsonValueKind.Object
        )
        {
            nombre = Texto(autor, "name");
            fecha = Texto(autor, "date");
        }

        return new GitHubCommit(
            Texto(e, "sha"),
            (Texto(detalle, "message") ?? "").Split('\n')[0],
            Usuario(e, "author"),
            nombre,
            fecha,
            Texto(e, "html_url")
        );
    }

    private static string? Usuario(
        JsonElement e,
        string propiedad
    )
    {
        return e.TryGetProperty(propiedad, out var usuario) &&
            usuario.ValueKind == JsonValueKind.Object
                ? Texto(usuario, "login")
                : null;
    }

    private static string? Texto(
        JsonElement e,
        string nombre
    )
    {
        return e.TryGetProperty(nombre, out var valor) &&
            valor.ValueKind == JsonValueKind.String
                ? valor.GetString()
                : null;
    }

    private static bool Booleano(
        JsonElement e,
        string nombre
    )
    {
        return e.TryGetProperty(nombre, out var valor) &&
            valor.ValueKind == JsonValueKind.True;
    }
}

