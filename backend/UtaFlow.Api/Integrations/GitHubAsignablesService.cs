using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace UtaFlow.Api.Integrations;

public sealed record CuentaGitHubAsignable(
    long Id,
    string Login,
    string? Url,
    string? AvatarUrl = null,
    string? Permiso = null,
    bool PuedeDesarrollar = false
);

public sealed class GitHubAsignablesService
{
    private readonly HttpClient http;
    private readonly IConfiguration configuracion;

    public GitHubAsignablesService(
        HttpClient http,
        IConfiguration configuracion
    )
    {
        this.http = http;
        this.configuracion = configuracion;

        http.BaseAddress = new Uri("https://api.github.com/");
        http.Timeout = TimeSpan.FromSeconds(30);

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

    public string Repositorio =>
        configuracion["GitHub:Repositorio"]?.Trim() ?? "";

    public Task<IReadOnlyList<CuentaGitHubAsignable>> ListarAsync(
        CancellationToken ct
    ) => ConsultarAsync("assignees", ct);

    public Task<IReadOnlyList<CuentaGitHubAsignable>> ColaboradoresAsync(
        CancellationToken ct
    ) => ConsultarAsync("collaborators", ct);

    public async Task<IReadOnlyList<CuentaGitHubAsignable>> ElegiblesAsync(
        CancellationToken ct
    )
    {
        var asignables = await ListarAsync(ct);
        var colaboradores = await ColaboradoresAsync(ct);

        var ids = asignables.Select(x => x.Id).ToHashSet();

        return colaboradores
            .Where(x => x.PuedeDesarrollar && ids.Contains(x.Id))
            .ToArray();
    }

    private async Task<IReadOnlyList<CuentaGitHubAsignable>> ConsultarAsync(
        string recurso,
        CancellationToken ct
    )
    {
        var repo = Repositorio;

        if (!Regex.IsMatch(
            repo,
            @"^[A-Za-z0-9-]+/[A-Za-z0-9_.-]+$"
        ) || repo.EndsWith("/.") || repo.EndsWith("/.."))
        {
            throw new GitHubConsultaException(
                "Repositorio GitHub no configurado."
            );
        }

        var cuentas = new List<CuentaGitHubAsignable>();

        for (var pagina = 1; pagina <= 20; pagina++)
        {
            using var respuesta = await http.GetAsync(
                $"repos/{repo}/{recurso}?per_page=100&page={pagina}",
                ct
            );

            if (!respuesta.IsSuccessStatusCode)
            {
                throw new GitHubConsultaException(
                    $"GitHub: {recurso} devolvio HTTP " +
                    $"{(int)respuesta.StatusCode}."
                );
            }

            using var documento = await JsonDocument.ParseAsync(
                await respuesta.Content.ReadAsStreamAsync(ct),
                cancellationToken: ct
            );

            var elementos = documento.RootElement;

            foreach (var cuenta in elementos.EnumerateArray())
            {
                if (Texto(cuenta, "type") != "User")
                    continue;

                var permiso = Texto(cuenta, "role_name");

                var puedeDesarrollar =
                    cuenta.TryGetProperty("permissions", out var permisos)
                    && permisos.ValueKind == JsonValueKind.Object
                    && permisos.TryGetProperty("push", out var push)
                    && push.ValueKind == JsonValueKind.True;

                cuentas.Add(new CuentaGitHubAsignable(
                    cuenta.GetProperty("id").GetInt64(),
                    Texto(cuenta, "login") ?? "",
                    Texto(cuenta, "html_url"),
                    Texto(cuenta, "avatar_url"),
                    permiso,
                    puedeDesarrollar
                ));
            }

            if (elementos.GetArrayLength() < 100)
            {
                return cuentas
                    .DistinctBy(x => x.Id)
                    .OrderBy(x => x.Login)
                    .ToArray();
            }
        }

        throw new GitHubConsultaException(
            "La consulta supera el limite de paginacion."
        );
    }

    private static string? Texto(
        JsonElement elemento,
        string propiedad
    ) =>
        elemento.TryGetProperty(propiedad, out var valor)
        && valor.ValueKind == JsonValueKind.String
            ? valor.GetString()
            : null;
}