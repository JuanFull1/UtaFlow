using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using UtaFlow.Api.Integrations;

namespace UtaFlow.Api.Controllers;

[ApiController]
[Authorize(Roles = "COMITE")]
[Route("api/github")]
public sealed class GitHubRepositorioController(
    GitHubRepositorioService github
) : ControllerBase
{
    [HttpGet("repositorio")]
    public async Task<IActionResult> Repositorio(
        CancellationToken ct
    )
    {
        try
        {
            var resultado = await github.ConsultarAsync(ct);

            return Ok(resultado);
        }
        catch (GitHubConsultaException ex)
        {
            return StatusCode(502, new
            {
                conectado = false,
                mensaje = ex.Message
            });
        }
        catch (OperationCanceledException)
            when (!ct.IsCancellationRequested)
        {
            return StatusCode(504, new
            {
                conectado = false,
                mensaje = "GitHub excedio el tiempo de respuesta."
            });
        }
        catch (Exception ex) when (
            ex is HttpRequestException or
            JsonException or
            KeyNotFoundException or
            InvalidOperationException
        )
        {
            return StatusCode(502, new
            {
                conectado = false,
                mensaje = "No se pudo consultar GitHub."
            });
        }
    }
}
