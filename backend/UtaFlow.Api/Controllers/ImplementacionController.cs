using System.IdentityModel.Tokens.Jwt;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using UtaFlow.Api.Integrations;
using UtaFlow.Application.Solicitudes;

namespace UtaFlow.Api.Controllers;

[ApiController]
[Authorize(Roles = "EXPERTO,COMITE")]
[Route("api/solicitudes-internas")]
public sealed class ImplementacionController(ISolicitudesInternasRepository repositorio, GitHubActividadService github) : ControllerBase
{
    private int UsuarioId() => int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var id) && id > 0
        ? id : throw new UnauthorizedAccessException("Identidad inválida.");

    private async Task<IActionResult> Ejecutar(Func<Task> accion, string mensaje)
    {
        try { await accion(); return Ok(new { mensaje }); }
        catch (SqlException ex) when (ex.Number is >= 50000 and <= 54999)
        { return Conflict(new { mensaje = ex.Message }); }
    }

    [HttpGet("{id:int}/implementacion")]
    public async Task<IActionResult> Ver(int id, CancellationToken ct)
    {
        if (id <= 0) return BadRequest();
        var ciclo = await repositorio.ObtenerCicloAsync(id, ct);
        return ciclo is null ? NoContent() : Ok(new { ciclo, tareas = await repositorio.ListarTareasAsync(id, ct) });
    }

    [HttpPost("{id:int}/tareas"), Authorize(Roles = "COMITE")]
    public Task<IActionResult> CrearTarea(int id, CrearTareaRequest datos, CancellationToken ct) => id <= 0
        ? Task.FromResult<IActionResult>(BadRequest())
        : Ejecutar(() => repositorio.CrearTareaAsync(id, UsuarioId(), datos, ct), "Tarea creada.");

    [HttpPost("tareas/{idTarea:int}/completar"), Authorize(Roles = "EXPERTO")]
    public Task<IActionResult> CompletarTarea(int idTarea, CompletarTareaRequest datos, CancellationToken ct) => idTarea <= 0
        ? Task.FromResult<IActionResult>(BadRequest())
        : Ejecutar(() => repositorio.CompletarTareaAsync(idTarea, UsuarioId(), datos, ct), "Tarea actualizada.");

    [HttpPost("{id:int}/rama/confirmar"), Authorize(Roles = "EXPERTO")]
    public async Task<IActionResult> ConfirmarRama(int id, ConfirmarRamaRequest datos, CancellationToken ct)
    {
        if (id <= 0) return BadRequest();
        var usuarioId = UsuarioId();
        var (responsable, rama) = await repositorio.ObtenerRamaAsignadaAsync(id, ct);
        if (rama is null) return Conflict(new { mensaje = "El cambio aún no tiene rama asignada." });
        if (responsable != usuarioId) return Forbid();
        var pr = await github.ObtenerPullRequestAsync(datos.PullRequestUrl, ct);
        if (pr is null) return BadRequest(new { mensaje = "No se pudo leer el Pull Request. Configura el repositorio GitHub del proyecto y verifica que el PR sea accesible." });
        if (!string.Equals(pr.RamaOrigen, rama, StringComparison.Ordinal))
            return Conflict(new { mensaje = $"El PR viene de '{pr.RamaOrigen}', pero la rama asignada es '{rama}'." });
        return await Ejecutar(() => repositorio.ConfirmarRamaAsync(id, usuarioId, rama, datos.PullRequestUrl, pr.Fusionado, ct),
            pr.Fusionado ? "Rama fusionada y verificada." : "Rama confirmada. El PR aún no está fusionado.");
    }

    [HttpPost("{id:int}/cancelar"), Authorize(Roles = "COMITE")]
    public Task<IActionResult> Cancelar(int id, CancelarCambioRequest datos, CancellationToken ct) => id <= 0
        ? Task.FromResult<IActionResult>(BadRequest())
        : Ejecutar(() => repositorio.CancelarCambioAsync(id, UsuarioId(), datos.Motivo, ct), "Cambio cancelado.");
}
