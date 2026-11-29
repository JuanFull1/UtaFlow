using System.Data;
using Microsoft.Data.SqlClient;
using UtaFlow.Infrastructure.Authentication;

namespace UtaFlow.Infrastructure.Solicitudes;

public sealed record GitHubUsuarioVinculado(
    int IdUsuario,
    long GitHubId,
    string LoginGitHub,
    DateTime? FechaVerificacion
);

public sealed record GitHubAsignacionDto(
    int IdSolicitud,
    int IdDesarrollador,
    string Desarrollador,
    long GitHubId,
    string LoginGitHub,
    string Repositorio,
    string CodigoCambio,
    string AsignadoPor,
    DateTime FechaAsignacion
);

public sealed class SqlGitHubAsignacionesRepository(
    SqlConnectionFactory conexiones
)
{
    public async Task<IReadOnlyList<GitHubUsuarioVinculado>> VinculosAsync(
        CancellationToken ct
    )
    {
        await using var conexion =
            await conexiones.OpenAsync(ct);

        await using var comando = new SqlCommand(
            """
            SELECT IdUsuario, GitHubId, LoginGitHub, FechaVerificacion
            FROM dbo.GitHubUsuarioVinculo;
            """, conexion
        );

        var resultado = new List<GitHubUsuarioVinculado>();

        await using var lector =
            await comando.ExecuteReaderAsync(ct);

        while (await lector.ReadAsync(ct))
        {
            resultado.Add(new GitHubUsuarioVinculado(
                lector.GetInt32(0),
                lector.GetInt64(1),
                lector.GetString(2),
                lector.IsDBNull(3)
                    ? null
                    : DateTime.SpecifyKind(
                        lector.GetDateTime(3),
                        DateTimeKind.Utc
                    )
            ));
        }

        return resultado;
    }

    public async Task<GitHubAsignacionDto?> ObtenerAsync(
        int id,
        CancellationToken ct
    )
    {
        await using var conexion =
            await conexiones.OpenAsync(ct);

        await using var comando = new SqlCommand(
            """
            SELECT
                a.IdSolicitud,
                a.IdDesarrollador,
                d.Nombre,
                a.GitHubId,
                a.LoginGitHub,
                a.Repositorio,
                a.CodigoCambio,
                c.Nombre,
                a.FechaAsignacion
            FROM dbo.GitHubAsignacionCambio a
            JOIN dbo.Usuario d
                ON d.IdUsuario = a.IdDesarrollador
            JOIN dbo.Usuario c
                ON c.IdUsuario = a.IdComite
            WHERE a.IdSolicitud = @Id;
            """, conexion
        );

        comando.Parameters.Add("@Id", SqlDbType.Int).Value = id;

        await using var lector =
            await comando.ExecuteReaderAsync(ct);

        if (!await lector.ReadAsync(ct))
            return null;

        return new GitHubAsignacionDto(
            lector.GetInt32(0),
            lector.GetInt32(1),
            lector.GetString(2),
            lector.GetInt64(3),
            lector.GetString(4),
            lector.GetString(5),
            lector.GetString(6),
            lector.GetString(7),
            DateTime.SpecifyKind(
                lector.GetDateTime(8),
                DateTimeKind.Utc
            )
        );
    }

    public async Task AsignarAsync(
        int idSolicitud,
        int idDesarrollador,
        long gitHubId,
        string loginGitHub,
        string repositorio,
        int idComite,
        CancellationToken ct
    )
    {
        await using var conexion =
            await conexiones.OpenAsync(ct);

        await using var comando = new SqlCommand(
            "dbo.sp_GitHubAsignarCambio",
            conexion
        );

        comando.CommandType = CommandType.StoredProcedure;

        comando.Parameters.Add(
            "@IdSolicitud", SqlDbType.Int
        ).Value = idSolicitud;

        comando.Parameters.Add(
            "@IdDesarrollador", SqlDbType.Int
        ).Value = idDesarrollador;

        comando.Parameters.Add(
            "@GitHubId", SqlDbType.BigInt
        ).Value = gitHubId;

        comando.Parameters.Add(
            "@LoginGitHub", SqlDbType.NVarChar, 100
        ).Value = loginGitHub;

        comando.Parameters.Add(
            "@Repositorio", SqlDbType.NVarChar, 200
        ).Value = repositorio;

        comando.Parameters.Add(
            "@IdComite", SqlDbType.Int
        ).Value = idComite;

        await comando.ExecuteNonQueryAsync(ct);
    }
}