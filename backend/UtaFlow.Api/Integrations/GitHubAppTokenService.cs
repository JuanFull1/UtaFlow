using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace UtaFlow.Api.Integrations;

public sealed class GitHubAppTokenService(
    IConfiguration configuration,
    IHttpClientFactory clientes
)
{
    private sealed record TokenTemporal(
        string Valor,
        DateTimeOffset Expiracion
    );

    private readonly SemaphoreSlim bloqueo = new(1, 1);

    private TokenTemporal? almacenado;

    public async Task<string> ObtenerAsync(
        CancellationToken ct
    )
    {
        var actual = Volatile.Read(ref almacenado);

        if (Vigente(actual))
            return actual!.Valor;

        await bloqueo.WaitAsync(ct);

        try
        {
            actual = Volatile.Read(ref almacenado);

            if (Vigente(actual))
                return actual!.Valor;

            var nuevo = await GenerarAsync(ct);

            Volatile.Write(ref almacenado, nuevo);

            return nuevo.Valor;
        }
        finally
        {
            bloqueo.Release();
        }
    }

    public async Task<string> ObtenerEscrituraAsync(
        CancellationToken ct
    )
    {
        var token = await GenerarAsync(ct, escritura: true);
        return token.Valor;
    }

    private static bool Vigente(TokenTemporal? token)
    {
        return token is not null &&
            token.Expiracion >
                DateTimeOffset.UtcNow.AddMinutes(2);
    }

    public void Invalidar(string valor)
    {
        var actual = Volatile.Read(ref almacenado);

        if (actual?.Valor == valor)
        {
            Interlocked.CompareExchange(
                ref almacenado,
                null,
                actual
            );
        }
    }

    private async Task<TokenTemporal> GenerarAsync(CancellationToken ct, bool escritura = false)
    {
        var clientId = configuration[
            "GitHubApp:ClientId"
        ];

        var pem = configuration[
            "GitHubApp:PrivateKeyPem"
        ];

        if (
            string.IsNullOrWhiteSpace(clientId) ||
            string.IsNullOrWhiteSpace(pem) ||
            !long.TryParse(
                configuration["GitHubApp:InstallationId"],
                out var installationId
            ) ||
            installationId <= 0 ||
            !long.TryParse(
                configuration["GitHubApp:RepositorioId"],
                out var repositorioId
            ) ||
            repositorioId <= 0
        )
        {
            throw new GitHubConsultaException(
                "La GitHub App no esta configurada."
            );
        }

        var jwt = CrearJwt(clientId, pem);

        using var http = clientes.CreateClient(
            "GitHubApp"
        );

        using var solicitud = new HttpRequestMessage(
            HttpMethod.Post,
            "https://api.github.com/app/installations/" +
            $"{installationId}/access_tokens"
        );

        solicitud.Headers.Authorization =
            new AuthenticationHeaderValue(
                "Bearer",
                jwt
            );

        solicitud.Headers.UserAgent.ParseAdd(
            "UtaFlow/1.0"
        );

        solicitud.Headers.Accept.ParseAdd(
            "application/vnd.github+json"
        );

        solicitud.Headers.TryAddWithoutValidation(
            "X-GitHub-Api-Version",
            "2026-03-10"
        );

        solicitud.Content = JsonContent.Create(new
        {
            repository_ids = new[]
            {
                repositorioId
            },

            permissions = new
            {
                contents = escritura ? "write" : "read",
                issues = escritura ? "write" : "read",
                pull_requests = "read"
            }
        });

        using var respuesta = await http.SendAsync(
            solicitud,
            ct
        );

        if (!respuesta.IsSuccessStatusCode)
        {
            throw new GitHubConsultaException(
                "No se pudo autenticar la GitHub App " +
                $"({(int)respuesta.StatusCode})."
            );
        }

        using var documento = JsonDocument.Parse(
            await respuesta.Content.ReadAsStringAsync(ct)
        );

        var datos = documento.RootElement;

        var valor = datos.GetProperty(
            "token"
        ).GetString();

        var expiracion = datos.GetProperty(
            "expires_at"
        ).GetDateTimeOffset();

        if (
            string.IsNullOrWhiteSpace(valor) ||
            expiracion <= DateTimeOffset.UtcNow.AddMinutes(2)
        )
        {
            throw new GitHubConsultaException(
                "GitHub devolvio un token invalido."
            );
        }

        return new TokenTemporal(
            valor,
            expiracion
        );
    }

    private static string CrearJwt(
        string clientId,
        string pem
    )
    {
        var ahora = DateTimeOffset.UtcNow;

        var header = Base64Url(
            JsonSerializer.SerializeToUtf8Bytes(new
            {
                alg = "RS256",
                typ = "JWT"
            })
        );

        var payload = Base64Url(
            JsonSerializer.SerializeToUtf8Bytes(new
            {
                iss = clientId,
                iat = ahora.AddSeconds(-60)
                    .ToUnixTimeSeconds(),

                exp = ahora.AddMinutes(9)
                    .ToUnixTimeSeconds()
            })
        );

        var contenido = $"{header}.{payload}";

        try
        {
            using var rsa = RSA.Create();

            rsa.ImportFromPem(pem);

            var firma = rsa.SignData(
                Encoding.UTF8.GetBytes(contenido),
                HashAlgorithmName.SHA256,
                RSASignaturePadding.Pkcs1
            );

            return $"{contenido}.{Base64Url(firma)}";
        }
        catch (Exception ex) when (
            ex is CryptographicException
                or ArgumentException
        )
        {
            throw new GitHubConsultaException(
                "La clave privada de GitHub App no es valida."
            );
        }
    }

    private static string Base64Url(byte[] datos)
    {
        return Convert.ToBase64String(datos)
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
    }
}

public sealed class GitHubInstalacionHandler(
    GitHubAppTokenService tokens
) : DelegatingHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request,
        CancellationToken cancellationToken
    )
    {
        var uri = request.RequestUri;

        if (
            uri is null ||
            !uri.IsAbsoluteUri ||
            uri.Scheme != "https" ||
            uri.Host != "api.github.com" ||
            !uri.IsDefaultPort
        )
        {
            throw new GitHubConsultaException(
                "Destino GitHub no autorizado."
            );
        }

        if (request.Method != HttpMethod.Get)
        {
            throw new GitHubConsultaException(
                "Este cliente solamente permite consultas."
            );
        }

        var token = await tokens.ObtenerAsync(
            cancellationToken
        );

        request.Headers.Authorization =
            new AuthenticationHeaderValue(
                "Bearer",
                token
            );

        var respuesta = await base.SendAsync(
            request,
            cancellationToken
        );

        if (
            respuesta.StatusCode ==
                HttpStatusCode.Unauthorized
        )
        {
            tokens.Invalidar(token);
        }

        return respuesta;
    }
}
