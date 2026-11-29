using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using UtaFlow.Api.Integrations;
using UtaFlow.Application.Administracion;
using UtaFlow.Application.Authentication;
using UtaFlow.Infrastructure.Solicitudes;

namespace UtaFlow.Api.Controllers;

public sealed record RegistrarAsignacionGitHub(
    int IdDesarrollador,
    string LoginGitHub
);

[ApiController]
[Authorize(Roles = "COMITE")]
[Route("api/github/asignaciones")]
public sealed class GitHubAsignacionesController(
    GitHubAsignablesService github,
    SqlGitHubAsignacionesRepository asignaciones,
    IAdministracionUsuariosRepository usuarios
) : ControllerBase
{
    private int ActorId =>
        ((UsuarioDto)HttpContext.Items[
            AuthController.CurrentUserKey
        ]!).Id;

    [HttpGet("opciones")]
    public async Task<IActionResult> Opciones(CancellationToken ct)
    {
        var personas = await usuarios.ListarAsync(ct);

        var vinculos = (await asignaciones.VinculosAsync(ct))
            .ToDictionary(x => x.IdUsuario);

        var desarrolladores = personas
            .Where(u =>
                u.Activo &&
                (
                    u.Rol == "EXPERTO" ||
                    (u.Rol == "COMITE" && u.MiembroComite)
                )
            )
            .Select(u => new {
                u.Id,
                u.Nombre,
                u.Rol,
                GitHubId = vinculos.GetValueOrDefault(u.Id)?.GitHubId,
                LoginGitHub = vinculos.GetValueOrDefault(u.Id)?.LoginGitHub,
                FechaVerificacion =
                    vinculos.GetValueOrDefault(u.Id)?.FechaVerificacion
            })
            .ToArray();

        IReadOnlyList<CuentaGitHubAsignable>? colaboradores = null;

        IReadOnlyList<CuentaGitHubAsignable> cuentas =
            Array.Empty<CuentaGitHubAsignable>();

        string? errorGitHub = null;

        try
        {
            colaboradores = await github.ColaboradoresAsync(ct);

            var asignables = await github.ListarAsync(ct);

            var ids = asignables.Select(x => x.Id).ToHashSet();

            cuentas = colaboradores
                .Where(x => x.PuedeDesarrollar && ids.Contains(x.Id))
                .ToArray();
        }
        catch (GitHubConsultaException e)
        {
            errorGitHub = e.Message;
        }
        catch (HttpRequestException)
        {
            errorGitHub = "No se pudo consultar GitHub.";
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            errorGitHub = "GitHub no respondio a tiempo.";
        }

        return Ok(new {
            desarrolladores,
            colaboradores,
            cuentas,
            errorGitHub
        });
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Obtener(
        int id,
        CancellationToken ct
    ) => Ok(new {
        asignacion = await asignaciones.ObtenerAsync(id, ct)
    });

    [HttpPost("{id:int}")]
    public async Task<IActionResult> Asignar(
        int id,
        RegistrarAsignacionGitHub datos,
        CancellationToken ct
    )
    {
        if (datos.IdDesarrollador <= 0 ||
            string.IsNullOrWhiteSpace(datos.LoginGitHub))
        {
            return BadRequest();
        }

        try
        {
            var cuentas = await github.ElegiblesAsync(ct);

            var cuenta = cuentas.FirstOrDefault(c =>
                c.Login.Equals(
                    datos.LoginGitHub.Trim(),
                    StringComparison.OrdinalIgnoreCase
                )
            );

            if (cuenta is null)
            {
                return BadRequest(new {
                    mensaje = "La cuenta no es un colaborador asignable."
                });
            }

            await asignaciones.AsignarAsync(
                id,
                datos.IdDesarrollador,
                cuenta.Id,
                cuenta.Login,
                github.Repositorio,
                ActorId,
                ct
            );

            return Ok(new {
                mensaje = "Asignacion registrada correctamente.",
                asignacion = await asignaciones.ObtenerAsync(id, ct)
            });
        }
        catch (SqlException e) when (e.Number is >= 52101 and <= 52109)
        {
            return Conflict(new { mensaje = e.Message });
        }
        catch (GitHubConsultaException e)
        {
            return StatusCode(502, new { mensaje = e.Message });
        }
    }
}
