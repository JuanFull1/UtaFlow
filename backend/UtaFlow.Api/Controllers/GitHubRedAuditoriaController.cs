using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using UtaFlow.Api.Integrations;

namespace UtaFlow.Api.Controllers;

[ApiController]
[Authorize(Roles = "COMITE")]
[Route("api/auditoria")]
public sealed class GitHubRedAuditoriaController(
    GitHubRepositorioService github
) : ControllerBase
{
    [HttpGet("red-github")]
    public async Task<IActionResult> Red(
        [FromQuery] string[]? ramas,
        CancellationToken ct
    )
    {
        if ((ramas?.Length ?? 0) > 6)
            return BadRequest(new
            {
                mensaje = "Selecciona hasta seis ramas."
            });

        using var limite = CancellationTokenSource
            .CreateLinkedTokenSource(ct);

        limite.CancelAfter(TimeSpan.FromSeconds(75));

        try
        {
            return Ok(await github.ConsultarRedAsync(
                ramas ?? [],
                limite.Token
            ));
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
            ex is HttpRequestException or
            JsonException or
            KeyNotFoundException or
            InvalidOperationException
        )
        {
            return StatusCode(502, new
            {
                mensaje = "No se pudo consultar la red GitHub."
            });
        }
    }
}