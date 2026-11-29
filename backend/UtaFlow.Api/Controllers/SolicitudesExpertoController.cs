
using System.Data;
using System.IdentityModel.Tokens.Jwt;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;

namespace UtaFlow.Api.Controllers;

[ApiController]
[Authorize(Roles = "EXPERTO")]
[Route("api/solicitudes-experto")]
public sealed class SolicitudesExpertoController(
    IConfiguration configuracion
) : ControllerBase
{
    // ================================================
    // IDENTIDAD DEL EXPERTO
    // ================================================

    private int? ObtenerUsuario()
    {
        var valor = User.FindFirst(
            JwtRegisteredClaimNames.Sub
        )?.Value;

        return int.TryParse(valor, out var id) && id > 0
            ? id
            : null;
    }

    private SqlConnection CrearConexion()
    {
        var cadena = configuracion.GetConnectionString(
            "UtaFlow"
        );

        if (string.IsNullOrWhiteSpace(cadena))
        {
            throw new InvalidOperationException(
                "Falta configurar la conexion UtaFlow."
            );
        }

        return new SqlConnection(cadena);
    }

    private static async Task<
        List<Dictionary<string, object?>>
    > LeerFilas(
        SqlDataReader lector,
        CancellationToken ct
    )
    {
        var filas = new List<Dictionary<string, object?>>();

        while (await lector.ReadAsync(ct))
        {
            var fila = new Dictionary<string, object?>();

            for (var i = 0; i < lector.FieldCount; i++)
            {
                fila[lector.GetName(i)] =
                    await lector.IsDBNullAsync(i, ct)
                        ? null
                        : lector.GetValue(i);
            }

            filas.Add(fila);
        }

        return filas;
    }

    // ================================================
    // MIS SOLICITUDES
    //
    // Solicitudes propias y cambios asignados al experto.
    // No se exponen solicitudes ajenas sin asignacion.
    // ================================================

    [HttpGet]
    public async Task<IActionResult> MisSolicitudes(
        CancellationToken ct
    )
    {
        var idUsuario = ObtenerUsuario();

        if (idUsuario is null)
            return Unauthorized();

        await using var conexion = CrearConexion();
        await conexion.OpenAsync(ct);

        await using var comando = new SqlCommand(
            """
            SELECT
                s.IdSolicitud AS id,
                i.Base AS identificadorBase,
                i.Identificador AS identificador,
                s.Asunto AS asunto,
                s.Origen AS origen,
                sis.Nombre AS sistema,
                s.ModuloAfectado AS moduloAfectado,
                p.Nombre AS prioridad,
                tc.Codigo AS tipoCambio,
                s.TipoMantenimiento AS tipoMantenimiento,
                e.Codigo AS estadoCodigo,
                e.Nombre AS estado,
                s.FechaEnvio AS fechaEnvio,
                CAST(CASE WHEN a.IdDesarrollador = @IdUsuario
                    THEN 1 ELSE 0 END AS bit) AS esAsignada,
                CAST(CASE WHEN s.Origen = 'EXPERTO'
                        AND s.IdSolicitante = @IdUsuario
                    THEN 1 ELSE 0 END AS bit) AS esPropia
            FROM dbo.SolicitudCambio s
            INNER JOIN dbo.Sistema sis
                ON sis.IdSistema = s.IdSistema
            INNER JOIN dbo.Prioridad p
                ON p.IdPrioridad = s.IdPrioridad
            INNER JOIN dbo.TipoCambio tc
                ON tc.IdTipoCambio = s.IdTipoCambio
            INNER JOIN dbo.Estado e
                ON e.IdEstado = s.IdEstado
            LEFT JOIN dbo.vw_IdentificadorCambio i
                ON i.IdSolicitud = s.IdSolicitud
            LEFT JOIN dbo.GitHubAsignacionCambio a
                ON a.IdSolicitud = s.IdSolicitud
            WHERE (s.Origen = 'EXPERTO'
                   AND s.IdSolicitante = @IdUsuario)
               OR a.IdDesarrollador = @IdUsuario
            ORDER BY
                s.FechaEnvio DESC,
                s.IdSolicitud DESC;
            """,
            conexion
        );

        comando.CommandTimeout = 30;

        comando.Parameters.Add(
            "@IdUsuario",
            SqlDbType.Int
        ).Value = idUsuario.Value;

        await using var lector =
            await comando.ExecuteReaderAsync(ct);

        return Ok(await LeerFilas(lector, ct));
    }

    // ================================================
    // DETALLE: autor EXPERTO o desarrollador asignado.
    // Una solicitud ajena no asignada devuelve 404.
    // ================================================

    [HttpGet("{id:int}")]
    public async Task<IActionResult> MiDetalle(
        int id,
        CancellationToken ct
    )
    {
        var idUsuario = ObtenerUsuario();

        if (idUsuario is null)
            return Unauthorized();

        if (id <= 0)
            return BadRequest();

        await using var conexion = CrearConexion();
        await conexion.OpenAsync(ct);

        await using var comando = new SqlCommand(
            """
            SELECT
                s.IdSolicitud AS id,
                i.Base AS identificadorBase,
                i.Identificador AS identificador,
                s.Asunto AS asunto,
                s.Descripcion AS descripcion,
                s.Razon AS razon,
                s.Origen AS origen,
                sis.Nombre AS sistema,
                p.Nombre AS prioridad,
                tc.Codigo AS tipoCambio,
                s.TipoMantenimiento AS tipoMantenimiento,
                e.Codigo AS estadoCodigo,
                e.Nombre AS estado,
                s.EmpresaArea AS empresaArea,
                s.ModuloAfectado AS moduloAfectado,
                s.VersionSoftware AS versionSoftware,
                s.AfectacionActual AS afectacionActual,
                s.EstadoDeseado AS estadoDeseado,
                s.FechaEnvio AS fechaEnvio,
                s.FechaDecision AS fechaDecision,
                CAST(CASE WHEN a.IdDesarrollador = @IdUsuario
                    THEN 1 ELSE 0 END AS bit) AS esAsignada,
                CAST(CASE WHEN s.Origen = 'EXPERTO'
                        AND s.IdSolicitante = @IdUsuario
                    THEN 1 ELSE 0 END AS bit) AS esPropia
            FROM dbo.SolicitudCambio s
            INNER JOIN dbo.Sistema sis
                ON sis.IdSistema = s.IdSistema
            INNER JOIN dbo.Prioridad p
                ON p.IdPrioridad = s.IdPrioridad
            INNER JOIN dbo.TipoCambio tc
                ON tc.IdTipoCambio = s.IdTipoCambio
            INNER JOIN dbo.Estado e
                ON e.IdEstado = s.IdEstado
            LEFT JOIN dbo.vw_IdentificadorCambio i
                ON i.IdSolicitud = s.IdSolicitud
            LEFT JOIN dbo.GitHubAsignacionCambio a
                ON a.IdSolicitud = s.IdSolicitud
            WHERE s.IdSolicitud = @IdSolicitud
              AND (
                (s.IdSolicitante = @IdUsuario AND s.Origen = 'EXPERTO')
                OR a.IdDesarrollador = @IdUsuario
              );
            """,
            conexion
        );

        comando.CommandTimeout = 30;

        comando.Parameters.Add(
            "@IdSolicitud",
            SqlDbType.Int
        ).Value = id;

        comando.Parameters.Add(
            "@IdUsuario",
            SqlDbType.Int
        ).Value = idUsuario.Value;

        await using var lector =
            await comando.ExecuteReaderAsync(ct);

        var filas = await LeerFilas(lector, ct);

        if (filas.Count == 0)
            return NotFound();

        return Ok(new
        {
            solicitud = filas[0]
        });
    }
}

