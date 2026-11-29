
using System.Data;
using System.IdentityModel.Tokens.Jwt;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;

namespace UtaFlow.Api.Controllers;

[ApiController]
[Authorize(Roles = "COMITE")]
[Route("api/solicitudes-internas")]
public sealed class CorreccionesComiteController(
    IConfiguration configuracion
) : ControllerBase
{
    [HttpPut("{id:int}/correccion-comite")]
    public async Task<IActionResult> Corregir(
        int id,
        [FromBody] JsonElement datos,
        CancellationToken ct
    )
    {
        if (id <= 0 ||
            datos.ValueKind != JsonValueKind.Object)
        {
            return BadRequest(new
            {
                mensaje = "La solicitud enviada no es valida."
            });
        }

        var idTexto = User.FindFirst(
            JwtRegisteredClaimNames.Sub
        )?.Value;

        if (!int.TryParse(idTexto, out var idUsuario)
            || idUsuario <= 0)
        {
            return Unauthorized();
        }

        var json = datos.GetRawText();

        if (json.Length > 30000)
        {
            return BadRequest(new
            {
                mensaje = "La correccion supera el tamano permitido."
            });
        }

        var cadena = configuracion.GetConnectionString(
            "UtaFlow"
        );

        if (string.IsNullOrWhiteSpace(cadena))
        {
            throw new InvalidOperationException(
                "No se configuro la conexion UtaFlow."
            );
        }

        await using var conexion = new SqlConnection(cadena);
        await conexion.OpenAsync(ct);

        await using var comando = new SqlCommand(
            "dbo.sp_CorregirSolicitudComite",
            conexion
        )
        {
            CommandType = CommandType.StoredProcedure
        };

        comando.Parameters.Add(
            "@IdSolicitud", SqlDbType.Int
        ).Value = id;

        comando.Parameters.Add(
            "@IdUsuario", SqlDbType.Int
        ).Value = idUsuario;

        comando.Parameters.Add(
            "@Datos", SqlDbType.NVarChar, -1
        ).Value = json;

        try
        {
            await comando.ExecuteNonQueryAsync(ct);

            return Ok(new
            {
                mensaje = "Correccion guardada y auditada."
            });
        }
        catch (SqlException ex) when (
            ex.Number == 51108
        )
        {
            return Forbid();
        }
        catch (SqlException ex) when (
            ex.Number is 51109 or 51110 or 51111 or 51112
        )
        {
            return Conflict(new
            {
                mensaje = ex.Message
            });
        }
        catch (SqlException ex) when (
            ex.Number >= 51100 && ex.Number <= 51107
        )
        {
            return BadRequest(new
            {
                mensaje = ex.Message
            });
        }
    }
}
