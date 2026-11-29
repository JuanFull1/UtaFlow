using System.Text.Json;
using UtaFlow.Api.Integrations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using UtaFlow.Infrastructure.Solicitudes;

namespace UtaFlow.Api.Controllers;

[ApiController]
[Authorize(Roles = "COMITE")]
[Route("api/auditoria")]
public sealed class AuditoriaCambiosController(
    SqlAuditoriaCambiosRepository repositorio, GitHubRepositorioService github
) : ControllerBase
{
    [HttpGet("integrantes")]
    public async Task<IActionResult> Integrantes(
        [FromServices]
        UtaFlow.Application.Administracion
            .IAdministracionUsuariosRepository usuarios,
        CancellationToken ct
    )
    {
        var personas = await usuarios.ListarAsync(ct);

        return Ok(personas
            .Where(u =>
                u.Activo &&
                (
                    u.Rol == "EXPERTO" ||
                    (
                        u.Rol == "COMITE" &&
                        u.MiembroComite
                    )
                )
            )
            .Select(u => new
            {
                u.Id,
                u.Nombre,
                u.Rol
            })
            .OrderBy(u => u.Nombre)
            .ToArray());
    }

    [HttpGet("cambios")]
    public async Task<IActionResult> Cambios(
        CancellationToken ct
    )
    {
        return Ok(
            await repositorio.ListarAsync(ct)
        );
    }

    [HttpGet("actividad-github")]
    public async Task<IActionResult> ActividadGitHub(
        [FromQuery] DateOnly desde,
        [FromQuery] DateOnly hasta,
        CancellationToken ct)
    {
        var hoy = DateOnly.FromDateTime(
            DateTime.UtcNow.AddHours(-5));

        if (
            desde < new DateOnly(2008, 1, 1) ||
            hasta < desde ||
            hasta > hoy ||
            hasta.DayNumber - desde.DayNumber >= 90
        )
        {
            return BadRequest(new
            {
                mensaje = "Selecciona un periodo valido de hasta 90 dias."
            });
        }

        using var limite =
            CancellationTokenSource.CreateLinkedTokenSource(ct);

        limite.CancelAfter(TimeSpan.FromSeconds(100));

        try
        {
            return Ok(await github.ConsultarParticipacionAsync(
                desde, hasta, limite.Token));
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
                mensaje = "GitHub excedio el tiempo de consulta."
            });
        }
        catch (Exception ex) when (
            ex is HttpRequestException or JsonException or
                InvalidOperationException or KeyNotFoundException)
        {
            return StatusCode(502, new
            {
                mensaje = "No se pudo consultar la actividad de GitHub."
            });
        }
    }
}

