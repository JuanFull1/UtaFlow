using System.IdentityModel.Tokens.Jwt;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using UtaFlow.Api.Integrations;
using UtaFlow.Application.Solicitudes;
using UtaFlow.Infrastructure.Solicitudes;

namespace UtaFlow.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/solicitudes-internas")]
public sealed class CicloCambioController(
    ISolicitudesInternasRepository repositorio,
    GitHubActividadService github,
    SqlGitHubAsignacionesRepository asignaciones,
    GitHubTrazabilidadService trazabilidad
) : ControllerBase
{
    // =====================================================
    // IDENTIDAD DEL USUARIO AUTENTICADO
    // =====================================================

    private int IdUsuario()
    {
        var valor = User.FindFirst(
            JwtRegisteredClaimNames.Sub
        )?.Value;

        if (
            !int.TryParse(valor, out var id) ||
            id <= 0
        )
        {
            throw new UnauthorizedAccessException(
                "Identidad invalida."
            );
        }

        return id;
    }

    // =====================================================
    // EJECUTAR OPERACIONES DEL CICLO
    // =====================================================

    private async Task<IActionResult> EjecutarAsync(
        Func<Task> accion,
        string mensajeOk
    )
    {
        try
        {
            await accion();

            return Ok(new
            {
                mensaje = mensajeOk
            });
        }
        catch (SqlException ex) when (
            ex.Number is >= 52001 and <= 52011
        )
        {
            return Conflict(new
            {
                mensaje = ex.Message
            });
        }
    }

    // =====================================================
    // REPORTE GENERAL
    // SOLO COMITE
    // =====================================================

    [Authorize(Roles = "COMITE")]
    [HttpGet("reporte-estado")]
    public async Task<IActionResult> ReporteEstado(
        CancellationToken ct
    )
    {
        var reporte = await repositorio.ReporteEstadoAsync(
            ct
        );

        return Ok(reporte);
    }

    // =====================================================
    // INFORMACION DEL CICLO
    // EXPERTO Y COMITE
    // =====================================================

    [Authorize(Roles = "EXPERTO,COMITE")]
    [HttpGet("{id:int}/ciclo")]
    public async Task<IActionResult> Ciclo(
        int id,
        CancellationToken ct
    )
    {
        if (id <= 0)
            return BadRequest();

        var detalle = await repositorio.DetalleAsync(
            id,
            ct
        );

        if (detalle is null)
            return NotFound();

        var ciclo = await repositorio.ObtenerCicloAsync(
            id,
            ct
        );

        return ciclo is null
            ? NoContent()
            : Ok(ciclo);
    }

    // =====================================================
    // GITHUB
    // EXPERTO Y COMITE (SOLO LECTURA)
    //
    // La consulta no utiliza el codigo privado
    // de seguimiento del solicitante.
    // =====================================================

    [Authorize(Roles = "EXPERTO,COMITE")]
    [HttpGet("{id:int}/github")]
    public async Task<IActionResult> ActividadGitHub(
        int id,
        CancellationToken ct
    )
    {
        if (id <= 0)
            return BadRequest();

        var identificador =
            await repositorio.ObtenerIdentificadorBaseAsync(
                id,
                ct
            );

        if (identificador is null)
            return NotFound();

        var actividad = await github.BuscarAsync(
            identificador,
            ct
        );

        return Ok(actividad);
    }

    // =====================================================
    // ASIGNACION ACTUAL: lectura para EXPERTO y COMITE
    // La escritura de asignaciones sigue siendo solo COMITE.
    // =====================================================

    [Authorize(Roles = "EXPERTO,COMITE")]
    [HttpGet("{id:int}/ciclo/asignacion")]
    public async Task<IActionResult> Asignacion(
        int id,
        CancellationToken ct
    )
    {
        if (id <= 0) return BadRequest();
        var detalle = await repositorio.DetalleAsync(id, ct);
        if (detalle is null) return NotFound();

        return Ok(new
        {
            asignacion = await asignaciones.ObtenerAsync(id, ct)
        });
    }

    // =====================================================
    // IMPLEMENTACION
    //
    // SOLO LA PERSONA ASIGNADA, SEA EXPERTO O COMITE.
    // SQL 21 comprueba estado, identidad y asignacion.
    // =====================================================

    // UTAFLOW_ENTREGA_GITHUB_V1

    private async Task<(EntregaGitHub? Entrega, IActionResult? Error)>
        VerificarEntregaAsync(int id, CancellationToken ct)
    {
        var asignacion = await asignaciones.ObtenerAsync(id, ct);

        if (asignacion is null ||
            asignacion.IdDesarrollador != IdUsuario())
            return (null, Forbid());

        var codigo = await repositorio.ObtenerIdentificadorBaseAsync(
            id, ct);

        if (codigo is null)
            return (null, NotFound());

        try
        {
            var resultado = await trazabilidad.VerificarAsync(
                asignacion, codigo, null, ct);

            return (resultado.Entrega, null);
        }
        catch (GitHubConsultaException ex)
        {
            return (null, StatusCode(502,
                new { mensaje = ex.Message }));
        }
        catch (OperationCanceledException)
            when (!ct.IsCancellationRequested)
        {
            return (null, StatusCode(504, new
            {
                mensaje = "GitHub no respondio a tiempo."
            }));
        }
        catch (Exception ex) when (
            ex is HttpRequestException or System.Text.Json.JsonException
                or InvalidOperationException or KeyNotFoundException)
        {
            return (null, StatusCode(502, new
            {
                mensaje = "No se pudo verificar la evidencia de GitHub."
            }));
        }
    }

    [Authorize(Roles = "EXPERTO,COMITE")]
    [HttpPost("{id:int}/ciclo/iniciar")]
    public async Task<IActionResult> Iniciar(
        int id, CancellationToken ct)
    {
        if (id <= 0)
            return BadRequest();

        var (entrega, error) = await VerificarEntregaAsync(id, ct);

        if (error is not null)
            return error;

        if (entrega?.PuedeIniciar != true)
            return Conflict(new
            {
                mensaje = "Primero verifica el Issue, la rama y la asignacion."
            });

        return await EjecutarAsync(
            () => repositorio.IniciarImplementacionAsync(
                id, IdUsuario(), ct),
            "Implementacion iniciada correctamente.");
    }

    [Authorize(Roles = "EXPERTO,COMITE")]
    [HttpPost("{id:int}/ciclo/implementacion")]
    public async Task<IActionResult> Implementacion(
        int id,
        [FromBody] ImplementacionRequest datos,
        CancellationToken ct)
    {
        if (id <= 0)
            return BadRequest();

        var (entrega, error) = await VerificarEntregaAsync(id, ct);

        if (error is not null)
            return error;

        if (entrega?.PuedeEntregar != true)
            return Conflict(new
            {
                mensaje = entrega?.Motivo ??
                    "No se encontro evidencia suficiente."
            });

        var notas = datos.Notas?.Trim();

        if (string.IsNullOrWhiteSpace(notas) || notas.Length > 1500)
            return BadRequest(new
            {
                mensaje = "Registra las pruebas realizadas. Maximo 1500 caracteres."
            });

        // Los valores se obtienen de GitHub, no del navegador.
        datos.VersionLiberada = entrega.RevisionIntegrada!;
        datos.RamaGit = entrega.Rama;
        datos.EnlaceGit = entrega.UrlPr;

        datos.Notas =
            notas +
            $"\n\n[Evidencia GitHub verificada]" +
            $"\nPR: #{entrega.PrNumero}" +
            $"\nRevision integrada: {entrega.RevisionIntegrada}" +
            $"\nCommits del responsable consultados: {entrega.PrCommitsResponsable}" +
            $"\nRevisor GitHub: @{entrega.Revisor} ({entrega.RevisorId})" +
            $"\nVerificacion UTC: {DateTimeOffset.UtcNow:O}";

        return await EjecutarAsync(
            () => repositorio.RegistrarImplementacionAsync(
                id, IdUsuario(), datos, ct),
            "Evidencia registrada. La solicitud pasa a revision.");
    }

    // REVISION Y AUDITORIA - SOLO COMITE

    [Authorize(Roles = "COMITE")]
    [HttpPost("{id:int}/ciclo/revision")]
    public Task<IActionResult> Revision(
        int id,
        [FromBody] RevisionRequest datos,
        CancellationToken ct
    )
    {
        if (id <= 0)
        {
            return Task.FromResult<IActionResult>(
                BadRequest()
            );
        }

        return EjecutarAsync(
            () => repositorio.RegistrarRevisionAsync(
                id,
                IdUsuario(),
                datos,
                ct
            ),
            "Revision y auditoria registradas."
        );
    }

    // =====================================================
    // CIERRE DEL CAMBIO
    // SOLO COMITE
    // =====================================================

    [Authorize(Roles = "COMITE")]
    [HttpPost("{id:int}/ciclo/cierre")]
    public Task<IActionResult> Cierre(
        int id,
        [FromBody] CierreRequest datos,
        CancellationToken ct
    )
    {
        if (id <= 0)
        {
            return Task.FromResult<IActionResult>(
                BadRequest()
            );
        }

        if (datos.Resultado is not (
            "EXITOSO" or "FALLIDO" or "INCOMPLETO"
        ))
        {
            return Task.FromResult<IActionResult>(
                BadRequest(new
                {
                    mensaje =
                        "Selecciona un resultado de cierre valido."
                })
            );
        }

        return EjecutarAsync(
            () => repositorio.CerrarCambioAsync(
                id,
                IdUsuario(),
                datos,
                ct
            ),
            "Cambio cerrado correctamente."
        );
    }
}

