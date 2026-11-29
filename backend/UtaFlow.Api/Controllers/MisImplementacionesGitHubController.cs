using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using System.Data;

using UtaFlow.Application.Authentication;
using UtaFlow.Infrastructure.Authentication;

namespace UtaFlow.Api.Controllers;

[ApiController]
[Authorize(Roles = "EXPERTO,COMITE")]
[Route("api/github/mis-implementaciones")]
public sealed class MisImplementacionesGitHubController(
    SqlConnectionFactory conexiones
) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Listar(
        CancellationToken ct
    )
    {
        if (
            !HttpContext.Items.TryGetValue(
                AuthController.CurrentUserKey,
                out var autenticado
            ) ||
            autenticado is not UsuarioDto usuario
        )
        {
            return Unauthorized();
        }

        await using var conexion =
            await conexiones.OpenAsync(ct);

        await using var comando = new SqlCommand(
            """
            SELECT
                a.IdSolicitud,
                s.Asunto,
                a.CodigoCambio,
                e.Codigo AS Estado,
                a.Repositorio,
                a.LoginGitHub,
                a.GitHubId,
                c.Nombre AS AsignadoPor,
                a.FechaAsignacion,
                r.Rama,
                r.RamaRegistrada,
                r.NumeroIssue,
                r.IssueVerificado,
                r.RamaBase
            FROM dbo.GitHubAsignacionCambio a
            INNER JOIN dbo.SolicitudCambio s
                ON s.IdSolicitud = a.IdSolicitud
            INNER JOIN dbo.Estado e
                ON e.IdEstado = s.IdEstado
            INNER JOIN dbo.Usuario c
                ON c.IdUsuario = a.IdComite
            INNER JOIN dbo.Usuario d
                ON d.IdUsuario = a.IdDesarrollador
            LEFT JOIN dbo.GitHubRecursoCambio r
                ON r.IdSolicitud = a.IdSolicitud
                AND r.IdDesarrollador = a.IdDesarrollador
                AND r.GitHubId = a.GitHubId
                AND r.Repositorio = a.Repositorio
                AND r.CodigoCambio = a.CodigoCambio
            WHERE a.IdDesarrollador = @IdUsuario
                AND d.Activo = 1
            ORDER BY
                CASE e.Codigo
                    WHEN 'APROBADA' THEN 1
                    WHEN 'EN_IMPLEMENTACION' THEN 2
                    WHEN 'EN_REVISION' THEN 3
                    ELSE 4
                END,
                a.FechaAsignacion DESC;
            """,
            conexion
        );

        comando.Parameters.Add(
            "@IdUsuario",
            SqlDbType.Int
        ).Value = usuario.Id;

        var asignaciones = new List<object>();

        await using var lector =
            await comando.ExecuteReaderAsync(ct);

        while (await lector.ReadAsync(ct))
        {
            asignaciones.Add(new
            {
                IdSolicitud = lector.GetInt32(0),
                Asunto = lector.GetString(1),
                CodigoCambio = lector.GetString(2),
                Estado = lector.GetString(3),
                Repositorio = lector.GetString(4),
                LoginGitHub = lector.GetString(5),
                GitHubId = lector.GetInt64(6),
                AsignadoPor = lector.GetString(7),
                FechaAsignacion = DateTime.SpecifyKind(
                    lector.GetDateTime(8),
                    DateTimeKind.Utc
                ),
                Rama = lector.IsDBNull(9)
                    ? null
                    : lector.GetString(9),
                RamaRegistrada =
                    !lector.IsDBNull(10) &&
                    lector.GetBoolean(10),
                NumeroIssue = lector.IsDBNull(11)
                    ? (int?)null
                    : lector.GetInt32(11),
                IssueVerificado =
                    !lector.IsDBNull(12) &&
                    lector.GetBoolean(12),
                RamaBase = lector.IsDBNull(13)
                    ? null
                    : lector.GetString(13)
            });
        }

        return Ok(new
        {
            asignaciones
        });
    }
}
