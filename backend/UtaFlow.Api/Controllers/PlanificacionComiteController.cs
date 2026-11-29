using System.ComponentModel.DataAnnotations;
using System.Data;
using System.IdentityModel.Tokens.Jwt;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;

namespace UtaFlow.Api.Controllers;

public sealed class GuardarPlanificacionComiteRequest
{
    [Required]
    public int? RevisionEsperada { get; set; }

    [Required]
    public string EstadoPlan { get; set; } = "BORRADOR";

    public string? Impacto { get; set; }

    [StringLength(2000)]
    public string? Riesgos { get; set; }

    [StringLength(500)]
    public string? ServiciosAfectados { get; set; }

    [StringLength(1500)]
    public string? Dependencias { get; set; }

    [Range(typeof(decimal), "0", "99999999.99")]
    public decimal? HorasEstimadas { get; set; }

    [Range(typeof(decimal), "0", "9999999999.99")]
    public decimal? CostoEstimado { get; set; }

    public string? AmbientePrevisto { get; set; }

    public bool BdAfectada { get; set; }

    [StringLength(4000)]
    public string? PlanRollout { get; set; }

    [StringLength(4000)]
    public string? PlanBackout { get; set; }

    [StringLength(4000)]
    public string? PlanPruebas { get; set; }

    [StringLength(2000)]
    public string? CriteriosAceptacion { get; set; }
}

[ApiController]
[Authorize(Roles = "COMITE")]
[Route("api/solicitudes-internas/{id:int}/planificacion")]
public sealed class PlanificacionComiteController(
    IConfiguration configuracion
) : ControllerBase
{
    private int? UsuarioActual()
    {
        var valor = User.FindFirst(
            JwtRegisteredClaimNames.Sub
        )?.Value;

        return int.TryParse(valor, out var id) && id > 0
            ? id
            : null;
    }

    private SqlConnection Conexion()
    {
        var cadena = configuracion.GetConnectionString("UtaFlow");

        if (string.IsNullOrWhiteSpace(cadena))
            throw new InvalidOperationException(
                "Falta ConnectionStrings:UtaFlow."
            );

        return new SqlConnection(cadena);
    }

    private static void Parametro(
        SqlCommand comando,
        string nombre,
        SqlDbType tipo,
        object? valor,
        int longitud = 0
    )
    {
        var parametro = longitud == 0
            ? comando.Parameters.Add(nombre, tipo)
            : comando.Parameters.Add(nombre, tipo, longitud);

        parametro.Value = valor ?? DBNull.Value;
    }

    private static string? Texto(string? valor)
    {
        return string.IsNullOrWhiteSpace(valor)
            ? null
            : valor.Trim();
    }

    // =====================================================
    // CONSULTA DEL PLAN COMPARTIDO
    // =====================================================

    [HttpGet]
    public async Task<IActionResult> Consultar(
        int id,
        CancellationToken ct
    )
    {
        if (id <= 0)
            return BadRequest();

        await using var conexion = Conexion();
        await conexion.OpenAsync(ct);

        await using var comando = new SqlCommand(
            """
            SELECT
                s.IdSolicitud AS idSolicitud,
                CONVERT(INT, s.Ronda) AS ronda,
                e.Codigo AS estadoSolicitud,

                CAST(
                    CASE WHEN EXISTS (
                        SELECT 1
                        FROM dbo.VotoComite v
                        WHERE v.IdSolicitud = s.IdSolicitud
                          AND v.Ronda = s.Ronda
                    )
                    THEN 1 ELSE 0 END
                AS BIT) AS tieneVotos,

                CAST(
                    CASE WHEN EXISTS (
                        SELECT 1
                        FROM dbo.DecisionComite d
                        WHERE d.IdSolicitud = s.IdSolicitud
                          AND d.Ronda = s.Ronda
                    )
                    THEN 1 ELSE 0 END
                AS BIT) AS tieneDecision,

                COALESCE(p.Revision, 0) AS revision,
                p.EstadoPlan AS estadoPlan,
                p.Impacto AS impacto,
                p.Riesgos AS riesgos,
                p.ServiciosAfectados AS serviciosAfectados,
                p.Dependencias AS dependencias,
                p.HorasEstimadas AS horasEstimadas,
                p.CostoEstimado AS costoEstimado,
                p.AmbientePrevisto AS ambientePrevisto,
                p.BdAfectada AS bdAfectada,
                p.PlanRollout AS planRollout,
                p.PlanBackout AS planBackout,
                p.PlanPruebas AS planPruebas,
                p.CriteriosAceptacion AS criteriosAceptacion,
                p.FechaActualizacion AS fechaActualizacion,
                u.Nombre AS editadoPor

            FROM dbo.SolicitudCambio s

            INNER JOIN dbo.Estado e
                ON e.IdEstado = s.IdEstado

            LEFT JOIN dbo.PlanificacionComite p
                ON p.IdSolicitud = s.IdSolicitud
               AND p.Ronda = s.Ronda

            LEFT JOIN dbo.Usuario u
                ON u.IdUsuario = p.IdUsuarioEditor

            WHERE s.IdSolicitud = @IdSolicitud;
            """,
            conexion
        )
        {
            CommandTimeout = 30
        };

        Parametro(
            comando, "@IdSolicitud", SqlDbType.Int, id
        );

        await using var lector =
            await comando.ExecuteReaderAsync(ct);

        if (!await lector.ReadAsync(ct))
            return NotFound();

        var fila = new Dictionary<string, object?>();

        for (var i = 0; i < lector.FieldCount; i++)
        {
            fila[lector.GetName(i)] =
                await lector.IsDBNullAsync(i, ct)
                    ? null
                    : lector.GetValue(i);
        }

        bool tieneVotos = fila["tieneVotos"] is bool v && v;
        bool tieneDecision = fila["tieneDecision"] is bool d && d;

        fila["puedeEditar"] =
            string.Equals(
                fila["estadoSolicitud"]?.ToString(),
                "EN_COMITE",
                StringComparison.Ordinal
            )
            && !tieneVotos
            && !tieneDecision;

        Response.Headers.CacheControl = "no-store";

        return Ok(fila);
    }

    // =====================================================
    // GUARDADO CON CONTROL DE CONCURRENCIA
    // =====================================================

    [HttpPut]
    public async Task<IActionResult> Guardar(
        int id,
        [FromBody] GuardarPlanificacionComiteRequest datos,
        CancellationToken ct
    )
    {
        if (id <= 0)
            return BadRequest();

        var idUsuario = UsuarioActual();

        if (idUsuario is null)
            return Unauthorized();

        if (datos.RevisionEsperada is null ||
            datos.RevisionEsperada < 0)
        {
            return BadRequest(new
            {
                mensaje = "La revisión del plan es obligatoria."
            });
        }

        if (datos.EstadoPlan is not ("BORRADOR" or "LISTO"))
        {
            return BadRequest(new
            {
                mensaje = "Estado de planificación inválido."
            });
        }

        if (datos.Impacto is not (
            null or "BAJO" or "MEDIO" or "ALTO"
        ))
        {
            return BadRequest(new
            {
                mensaje = "Impacto inválido."
            });
        }

        if (datos.AmbientePrevisto is not (
            null or "DESARROLLO" or "PRUEBAS" or "PRODUCCION"
        ))
        {
            return BadRequest(new
            {
                mensaje = "Ambiente inválido."
            });
        }

        await using var conexion = Conexion();
        await conexion.OpenAsync(ct);

        await using var comando = new SqlCommand(
            "dbo.sp_GuardarPlanificacionComite",
            conexion
        )
        {
            CommandType = CommandType.StoredProcedure,
            CommandTimeout = 30
        };

        Parametro(
            comando, "@IdSolicitud", SqlDbType.Int, id
        );

        Parametro(
            comando, "@IdUsuario", SqlDbType.Int, idUsuario.Value
        );

        Parametro(
            comando, "@RevisionEsperada",
            SqlDbType.Int, datos.RevisionEsperada.Value
        );

        Parametro(
            comando, "@EstadoPlan",
            SqlDbType.VarChar, datos.EstadoPlan, 10
        );

        Parametro(
            comando, "@Impacto",
            SqlDbType.VarChar, Texto(datos.Impacto), 10
        );

        Parametro(
            comando, "@Riesgos",
            SqlDbType.NVarChar, Texto(datos.Riesgos), 2000
        );

        Parametro(
            comando, "@ServiciosAfectados",
            SqlDbType.NVarChar, Texto(datos.ServiciosAfectados), 500
        );

        Parametro(
            comando, "@Dependencias",
            SqlDbType.NVarChar, Texto(datos.Dependencias), 1500
        );

        Parametro(
            comando, "@HorasEstimadas",
            SqlDbType.Decimal, datos.HorasEstimadas
        );
        comando.Parameters["@HorasEstimadas"].Precision = 10;
        comando.Parameters["@HorasEstimadas"].Scale = 2;

        Parametro(
            comando, "@CostoEstimado",
            SqlDbType.Decimal, datos.CostoEstimado
        );
        comando.Parameters["@CostoEstimado"].Precision = 12;
        comando.Parameters["@CostoEstimado"].Scale = 2;

        Parametro(
            comando, "@AmbientePrevisto",
            SqlDbType.VarChar, Texto(datos.AmbientePrevisto), 20
        );

        Parametro(
            comando, "@BdAfectada",
            SqlDbType.Bit, datos.BdAfectada
        );

        Parametro(
            comando, "@PlanRollout",
            SqlDbType.NVarChar, Texto(datos.PlanRollout), 4000
        );

        Parametro(
            comando, "@PlanBackout",
            SqlDbType.NVarChar, Texto(datos.PlanBackout), 4000
        );

        Parametro(
            comando, "@PlanPruebas",
            SqlDbType.NVarChar, Texto(datos.PlanPruebas), 4000
        );

        Parametro(
            comando, "@CriteriosAceptacion",
            SqlDbType.NVarChar, Texto(datos.CriteriosAceptacion), 2000
        );

        try
        {
            await using var lector =
                await comando.ExecuteReaderAsync(ct);

            if (!await lector.ReadAsync(ct))
            {
                throw new InvalidOperationException(
                    "No se recibió la revisión guardada."
                );
            }

            var revision = lector.GetInt32(
                lector.GetOrdinal("revision")
            );

            return Ok(new
            {
                revision,
                estadoPlan = datos.EstadoPlan,
                mensaje = datos.EstadoPlan == "LISTO"
                    ? "Planificación lista."
                    : "Borrador guardado."
            });
        }
        catch (SqlException ex) when (ex.Number == 54111)
        {
            return Conflict(new
            {
                codigo = "VERSION_DESACTUALIZADA",
                mensaje =
                    "Otro integrante guardó cambios antes. " +
                    "Recarga la planificación."
            });
        }
        catch (SqlException ex) when (
            ex.Number >= 54101 && ex.Number <= 54110
        )
        {
            return Conflict(new
            {
                codigo = "PLAN_NO_EDITABLE",
                mensaje = ex.Message
            });
        }
    }
}