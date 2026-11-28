using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using UtaFlow.Application.Solicitudes;

namespace UtaFlow.Api.Controllers;

[ApiController]
[Route("api/auditoria")]
[Authorize(Roles = "COMITE,AUDITOR")]
public sealed class AuditoriaController(
    ISolicitudesInternasRepository repositorio
) : ControllerBase
{
    [HttpGet("cambios")]
    public async Task<IActionResult> Cambios(
        [FromQuery] DateOnly? desde,
        [FromQuery] DateOnly? hasta,
        [FromQuery] string? tipo,
        [FromQuery] string? urgencia,
        [FromQuery] int? desarrolladorId,
        [FromQuery] string? persona,
        [FromQuery] string? impacto,
        [FromQuery] string? estado,
        [FromQuery] string? resultado,
        CancellationToken ct
    )
    {
        if (desde.HasValue && hasta.HasValue && desde.Value > hasta.Value)
        {
            return BadRequest(new
            {
                mensaje = "La fecha inicial no puede ser posterior a la final."
            });
        }

        if (desarrolladorId is <= 0)
            return BadRequest(new { mensaje = "El desarrollador no es válido." });

        var filtro = new FiltroAuditoria(
            desde,
            hasta,
            string.IsNullOrWhiteSpace(tipo) ? null : tipo.Trim().ToUpperInvariant(),
            string.IsNullOrWhiteSpace(urgencia) ? null : urgencia.Trim(),
            desarrolladorId,
            string.IsNullOrWhiteSpace(persona) ? null : persona.Trim(),
            string.IsNullOrWhiteSpace(impacto) ? null : impacto.Trim(),
            string.IsNullOrWhiteSpace(estado) ? null : estado.Trim().ToUpperInvariant(),
            string.IsNullOrWhiteSpace(resultado) ? null : resultado.Trim().ToUpperInvariant());
        var filas = await repositorio.AuditoriaCambiosAsync(filtro, ct);

        string Clave(Dictionary<string, object?> fila, string campo) =>
            fila.TryGetValue(campo, out var valor)
                ? Convert.ToString(valor) ?? "N/D"
                : "N/D";

        var resumen = new
        {
            total = filas.Count,
            cancelados = filas.Count(f => Convert.ToBoolean(f["Cancelado"])),
            rechazados = filas.Count(f => Clave(f, "EstadoCodigo") == "RECHAZADA"),
            exitososCerrados = filas.Count(f => Convert.ToBoolean(f["ExitosoCerrado"])),
            porTipo = filas.GroupBy(f => Clave(f, "TipoCodigo"))
                .Select(g => new { clave = g.Key, cantidad = g.Count() }),
            porUrgencia = filas.GroupBy(f => Clave(f, "Urgencia"))
                .Select(g => new { clave = g.Key, cantidad = g.Count() }),
            porDesarrollador = filas.GroupBy(f => Clave(f, "Desarrollador"))
                .Select(g => new { clave = g.Key, cantidad = g.Count() })
        };

        return Ok(new { resumen, cambios = filas });
    }

    [HttpGet("eventos")]
    public async Task<IActionResult> Eventos(
        [FromQuery] string? usuario, [FromQuery] int? usuarioId, [FromQuery] string? accion,
        [FromQuery] string? tipo, [FromQuery] string? estado, [FromQuery] string? codigo,
        [FromQuery] DateOnly? desde, [FromQuery] DateOnly? hasta,
        [FromQuery] int pagina = 1, [FromQuery] int tamano = 50, CancellationToken ct = default)
    {
        if (desde.HasValue && hasta.HasValue && desde > hasta)
            return BadRequest(new { mensaje = "La fecha inicial no puede ser posterior a la final." });
        var filtro = new FiltroEventos(usuario?.Trim(), usuarioId, accion?.Trim().ToUpperInvariant(),
            tipo?.Trim().ToUpperInvariant(), estado?.Trim().ToUpperInvariant(), codigo?.Trim().ToUpperInvariant(),
            desde, hasta, Math.Max(1, pagina), Math.Clamp(tamano, 1, 200));
        var filas = await repositorio.ListarEventosAsync(filtro, ct);
        if (!User.IsInRole("COMITE"))
            foreach (var fila in filas)
                if (fila.TryGetValue("Accion", out var valor) && Convert.ToString(valor) == "CANCELAR") fila["Detalle"] = "(restringido)";
        return Ok(new { pagina = filtro.Pagina, tamano = filtro.Tamano, eventos = filas });
    }

    [HttpGet("trazabilidad")]
    public async Task<IActionResult> Trazabilidad(
        [FromQuery] string? tipo, [FromQuery] string? estado, [FromQuery] string? desarrollador,
        [FromQuery] DateOnly? desde, [FromQuery] DateOnly? hasta, CancellationToken ct)
    {
        if (desde.HasValue && hasta.HasValue && desde > hasta)
            return BadRequest(new { mensaje = "La fecha inicial no puede ser posterior a la final." });
        var filas = await repositorio.ListarTrazabilidadAsync(new FiltroCambios(
            tipo?.Trim().ToUpperInvariant(), estado?.Trim().ToUpperInvariant(), desarrollador?.Trim(), desde, hasta), ct);
        string Clave(Dictionary<string, object?> f, string campo) => f.TryGetValue(campo, out var v) ? Convert.ToString(v) ?? "N/D" : "N/D";
        var resumen = new
        {
            total = filas.Count,
            cerradosExitosos = filas.Count(f => Clave(f, "ResultadoCierre") == "EXITOSO"),
            cancelados = filas.Count(f => f.TryGetValue("Cancelado", out var v) && Convert.ToBoolean(v)),
            porTipo = filas.GroupBy(f => Clave(f, "TipoCodigo")).Select(g => new { clave = g.Key, cantidad = g.Count() }),
            porEstado = filas.GroupBy(f => Clave(f, "EstadoCodigo")).Select(g => new { clave = g.Key, cantidad = g.Count() }),
            porDesarrollador = filas.GroupBy(f => Clave(f, "Desarrollador")).Select(g => new { clave = g.Key, cantidad = g.Count() })
        };
        return Ok(new { resumen, cambios = filas });
    }
}
