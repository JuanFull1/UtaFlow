
using System.Data;
using System.IdentityModel.Tokens.Jwt;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using UtaFlow.Application.Solicitudes;

namespace UtaFlow.Api.Controllers;

[ApiController]
[Authorize(Roles = "EXPERTO,COMITE")]
[Route("api/solicitudes-internas")]
public sealed class SolicitudesInternasController(
    ISolicitudesInternasRepository repositorio,
    IWebHostEnvironment entorno,
    IConfiguration configuracion
) : ControllerBase
{
    // =====================================================
    // USUARIO AUTENTICADO
    // =====================================================

    private int IdUsuario()
    {
        var valor = User.FindFirst(
            JwtRegisteredClaimNames.Sub
        )?.Value;

        if (!int.TryParse(valor, out var id) || id <= 0)
        {
            throw new UnauthorizedAccessException(
                "Identidad del usuario invalida."
            );
        }

        return id;
    }

    // =====================================================
    // 1. LISTADO GENERAL
    // SOLO COMITE
    // =====================================================

    [HttpGet]
    [Authorize(Roles = "COMITE")]
    public async Task<IActionResult> Listar(
        CancellationToken ct
    )
    {
        var solicitudes = await repositorio.ListarAsync(ct);

        return Ok(solicitudes);
    }

    // =====================================================
    // 2. DETALLE COMPLETO
    // SOLO COMITE
    // =====================================================

    [HttpGet("{id:int}")]
    [Authorize(Roles = "COMITE")]
    public async Task<IActionResult> Detalle(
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

        return detalle is null
            ? NotFound()
            : Ok(detalle);
    }

    // =====================================================
    // 3. CREAR SOLICITUD INTERNA
    // EXPERTO O COMITE
    // VA DIRECTAMENTE A EN_COMITE MEDIANTE SQL 08
    // =====================================================

    [HttpPost]
    public async Task<IActionResult> Crear(
        [FromBody] NuevaSolicitudInternaRequest datos,
        CancellationToken ct
    )
    {
        if (
            string.IsNullOrWhiteSpace(datos.Asunto) ||
            string.IsNullOrWhiteSpace(datos.Descripcion) ||
            datos.Descripcion.Trim().Length < 10 ||
            string.IsNullOrWhiteSpace(datos.Razon)
        )
        {
            return BadRequest(new
            {
                mensaje = "Completa los datos obligatorios."
            });
        }

        if (datos.CodigoTipoCambio is not (
            "NORMAL" or "ESTANDAR" or "EMERGENCIA"
        ))
        {
            return BadRequest(new
            {
                mensaje =
                    "Selecciona un tipo de cambio ITIL valido."
            });
        }

        if (
            datos.IdSistema <= 0 ||
            datos.IdPrioridad <= 0 ||
            datos.IdPrioridad > 255
        )
        {
            return BadRequest(new
            {
                mensaje =
                    "Selecciona un sistema y una prioridad validos."
            });
        }

        if (datos.TipoMantenimiento is not (
            "CORRECTIVO" or
            "ADAPTATIVO" or
            "PERFECTIVO" or
            "PREVENTIVO"
        ))
        {
            return BadRequest(new
            {
                mensaje =
                    "Selecciona un tipo de mantenimiento valido."
            });
        }

        try
        {
            var creada = await repositorio.CrearAsync(
                datos,
                IdUsuario(),
                ct
            );

            return Ok(creada);
        }
        catch (SqlException ex) when (ex.Number == 547)
        {
            return BadRequest(new
            {
                mensaje =
                    "El sistema o la prioridad no existen."
            });
        }
        catch (SqlException ex) when (
            ex.Number is 50002 or 50003 or 50004
        )
        {
            return BadRequest(new
            {
                mensaje =
                    "No se pudo validar la solicitud interna."
            });
        }
    }

    // =====================================================
    // NOTA SOBRE LA EVALUACION ANTIGUA
    //
    // Ya no se exponen:
    //
    // POST /{id}/analisis
    // POST /{id}/enviar-comite
    //
    // No se necesita evaluacion previa del experto.
    // Las solicitudes nacen directamente EN_COMITE.
    // =====================================================

    // =====================================================
    // 4. VOTO INDIVIDUAL
    // SOLO COMITE
    // =====================================================

    [HttpPost("{id:int}/voto")]
    [Authorize(Roles = "COMITE")]
    public async Task<IActionResult> Votar(
        int id,
        [FromBody] VotoInternoRequest datos,
        CancellationToken ct
    )
    {
        if (id <= 0)
            return BadRequest();

        if (datos.Voto is not (
            "APROBAR" or "RECHAZAR" or "MODIFICAR"
        ))
        {
            return BadRequest(new
            {
                mensaje = "Selecciona un voto valido."
            });
        }

        try
        {
            var resultado = await repositorio.VotarAsync(
                id,
                IdUsuario(),
                datos,
                ct
            );

            return Ok(resultado);
        }
        catch (SqlException ex) when (
            ex.Number is 50008 or 50009 or 51010
        )
        {
            return Conflict(new
            {
                mensaje =
                    "No puedes votar en esta solicitud o " +
                    "no perteneces al comite activo."
            });
        }
    }

    // =====================================================
    // 5. FORMALIZAR DECISION COLECTIVA
    // SOLO COMITE
    // =====================================================

    [HttpPost("{id:int}/decision-final")]
    [Authorize(Roles = "COMITE")]
    public async Task<IActionResult> RegistrarDecisionFinal(
        int id,
        [FromBody] DecisionComiteRequest datos,
        CancellationToken ct
    )
    {
        if (id <= 0)
            return BadRequest();

        if (datos.Resultado is not (
            "APROBADA" or "RECHAZADA" or "MODIFICACION"
        ))
        {
            return BadRequest(new
            {
                mensaje = "Selecciona un resultado valido."
            });
        }

        if (
            string.IsNullOrWhiteSpace(datos.Justificacion) ||
            datos.Justificacion.Trim().Length < 10
        )
        {
            return BadRequest(new
            {
                mensaje =
                    "La justificacion debe tener " +
                    "al menos 10 caracteres."
            });
        }

        if (
            datos.Resultado == "APROBADA" &&
            string.IsNullOrWhiteSpace(datos.VersionPrevista)
        )
        {
            return BadRequest(new
            {
                mensaje =
                    "Indica la version prevista para el cambio."
            });
        }

        try
        {
            var resultado =
                await repositorio.FormalizarDecisionAsync(
                    id,
                    IdUsuario(),
                    datos,
                    ct
                );

            return Ok(resultado);
        }
        catch (SqlException ex) when (
            ex.Number >= 51020 && ex.Number <= 51026
        )
        {
            var mensaje = ex.Number switch
            {
                51020 =>
                    "El resultado no es valido.",

                51021 =>
                    "La justificacion es obligatoria.",

                51022 =>
                    "Debes indicar la version prevista.",

                51023 =>
                    "Solo el responsable principal puede formalizar.",

                51024 =>
                    "La solicitud ya no esta en comite.",

                51025 =>
                    "La decision de esta ronda ya existe.",

                51026 =>
                    "Todavia no se alcanza la mayoria.",

                _ =>
                    "No se pudo registrar la decision."
            };

            return Conflict(new { mensaje });
        }
    }

    // =====================================================
    // 6. SOLICITAR ACLARACIONES
    // SOLO COMITE
    //
    // PUBLICO  -> CLIENTE
    // EXPERTO  -> EXPERTO (autor de la solicitud)
    //
    // Nunca se deriva una solicitud publica
    // al experto para revision.
    // =====================================================

    [HttpPost("{id:int}/devolver")]
    [Authorize(Roles = "COMITE")]
    public async Task<IActionResult> Devolver(
        int id,
        [FromBody] DevolucionInternaRequest datos,
        CancellationToken ct
    )
    {
        if (id <= 0)
            return BadRequest();

        if (
            datos.Destino is not ("CLIENTE" or "EXPERTO") ||
            string.IsNullOrWhiteSpace(datos.Mensaje)
        )
        {
            return BadRequest(new
            {
                mensaje =
                    "Completa el destinatario y la observacion."
            });
        }

        // Comprobar el origen verdadero en SQL.
        // No confiar en un origen proporcionado por React.

        var cadena = configuracion.GetConnectionString(
            "UtaFlow"
        );

        if (string.IsNullOrWhiteSpace(cadena))
        {
            throw new InvalidOperationException(
                "Falta configurar la conexion UtaFlow."
            );
        }

        await using var conexion = new SqlConnection(cadena);
        await conexion.OpenAsync(ct);

        await using var consulta = new SqlCommand(
            """
            SELECT Origen
            FROM dbo.SolicitudCambio
            WHERE IdSolicitud = @IdSolicitud;
            """,
            conexion
        );

        consulta.Parameters.Add(
            "@IdSolicitud",
            SqlDbType.Int
        ).Value = id;

        var origen = (string?)await consulta.ExecuteScalarAsync(ct);

        if (origen is null)
            return NotFound();

        if (
            origen == "PUBLICO" &&
            datos.Destino != "CLIENTE"
        )
        {
            return BadRequest(new
            {
                mensaje =
                    "Una solicitud publica solo puede " +
                    "devolverse al solicitante. " +
                    "No debe pasar por el experto."
            });
        }

        if (
            origen == "EXPERTO" &&
            datos.Destino != "EXPERTO"
        )
        {
            return BadRequest(new
            {
                mensaje =
                    "La solicitud tecnica solo puede " +
                    "devolverse a su autor."
            });
        }

        if (
            origen is not ("PUBLICO" or "EXPERTO")
        )
        {
            return BadRequest(new
            {
                mensaje =
                    "El origen no admite este tipo de devolucion."
            });
        }

        var realizado = await repositorio.DevolverAsync(
            id,
            IdUsuario(),
            "COMITE",
            datos,
            ct
        );

        if (!realizado)
        {
            return Conflict(new
            {
                mensaje =
                    "La solicitud no admite una devolucion " +
                    "en su estado actual."
            });
        }

        return Ok(new
        {
            mensaje = "Observacion registrada correctamente."
        });
    }

    // =====================================================
    // 7. DESCARGAR EVIDENCIAS
    // SOLO COMITE
    // =====================================================

    [HttpGet("{id:int}/adjuntos/{idAdjunto:int}")]
    [Authorize(Roles = "COMITE")]
    public async Task<IActionResult> DescargarAdjunto(
        int id,
        int idAdjunto,
        CancellationToken ct
    )
    {
        if (id <= 0 || idAdjunto <= 0)
            return BadRequest();

        var adjunto = await repositorio.ObtenerAdjuntoAsync(
            id,
            idAdjunto,
            ct
        );

        if (adjunto is null)
            return NotFound();

        var (nombreInterno, nombreOriginal, tipo) =
            adjunto.Value;

        if (
            string.IsNullOrWhiteSpace(nombreInterno) ||
            Path.GetFileName(nombreInterno) != nombreInterno
        )
        {
            return NotFound();
        }

        var ruta = Path.Combine(
            entorno.ContentRootPath,
            "uploads_privados",
            "solicitudes",
            nombreInterno
        );

        if (!System.IO.File.Exists(ruta))
            return NotFound();

        Response.Headers.CacheControl = "no-store";

        return PhysicalFile(
            ruta,
            tipo,
            nombreOriginal
        );
    }
}
