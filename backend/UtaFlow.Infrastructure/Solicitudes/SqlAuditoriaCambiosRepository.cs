using System.Data;
using Microsoft.Data.SqlClient;

namespace UtaFlow.Infrastructure.Solicitudes;

public sealed class SqlAuditoriaCambiosRepository(
    string cadenaConexion
)
{
    public async Task<IReadOnlyList<Dictionary<string, object?>>> ListarAsync(
        CancellationToken ct
    )
    {
        await using var conexion = new SqlConnection(cadenaConexion);
        await conexion.OpenAsync(ct);

        const string consulta = """
            SET NOCOUNT ON;

            DECLARE @JoinImpacto NVARCHAR(1000) = N'';
            DECLARE @NombreImpacto NVARCHAR(500) =
                N'CAST(NULL AS NVARCHAR(150))';

            -- Recupera el catalogo real de impacto mediante su FK.
            SELECT TOP (1)
                @JoinImpacto =
                    N' LEFT JOIN ' +
                    QUOTENAME(sc.name) + N'.' +
                    QUOTENAME(t.name) +
                    N' imp ON imp.' +
                    QUOTENAME(rc.name) +
                    N' = s.IdImpacto ',
                @NombreImpacto =
                    N'CONVERT(NVARCHAR(150), imp.' +
                    QUOTENAME(n.name) + N')'
            FROM sys.foreign_key_columns fk
            INNER JOIN sys.columns pc
                ON pc.object_id = fk.parent_object_id
                AND pc.column_id = fk.parent_column_id
            INNER JOIN sys.tables t
                ON t.object_id = fk.referenced_object_id
            INNER JOIN sys.schemas sc
                ON sc.schema_id = t.schema_id
            INNER JOIN sys.columns rc
                ON rc.object_id = fk.referenced_object_id
                AND rc.column_id = fk.referenced_column_id
            INNER JOIN sys.columns n
                ON n.object_id = t.object_id
                AND n.name IN ('Nombre', 'Descripcion', 'Codigo')
            WHERE fk.parent_object_id =
                    OBJECT_ID('dbo.SolicitudCambio')
              AND pc.name = 'IdImpacto'
            ORDER BY
                CASE n.name
                    WHEN 'Nombre' THEN 1
                    WHEN 'Descripcion' THEN 2
                    ELSE 3
                END;

            DECLARE @SQL NVARCHAR(MAX) = N'
                SELECT
                    r.IdSolicitud,
                    c.ComentarioCierre,

                    CASE
                        WHEN r.EstadoCodigo IN (
                            ''CANCELADA'', ''CANCELADO''
                        )
                            THEN cancelacion.Fecha

                        WHEN r.ResultadoCierre IN (
                            ''CANCELADA'', ''CANCELADO''
                        )
                            THEN r.FechaCierre
                    END AS FechaCancelacion,

                    CASE
                        WHEN r.EstadoCodigo IN (
                            ''CANCELADA'', ''CANCELADO''
                        )
                            THEN cancelacion.Comentario

                        WHEN r.ResultadoCierre IN (
                            ''CANCELADA'', ''CANCELADO''
                        )
                            THEN c.ComentarioCierre
                    END AS MotivoCancelacion,

                    CASE
                        WHEN r.EstadoCodigo IN (
                            ''CANCELADA'', ''CANCELADO''
                        )
                            THEN cancelacion.Actor

                        WHEN r.ResultadoCierre IN (
                            ''CANCELADA'', ''CANCELADO''
                        )
                            THEN (
                                SELECT u.Nombre
                                FROM dbo.Usuario u
                                WHERE u.IdUsuario = c.IdCierre
                            )
                    END AS CanceladoPor,
                    r.Identificador,
                    r.Asunto,
                    r.Sistema,
                    r.Modulo,
                    r.TipoCambio,
                    r.Prioridad,
                    r.EstadoCodigo,
                    r.Estado,
                    r.FechaEnvio,
                    r.UltimoMovimiento,
                    r.UltimoActor,
                    r.ComponentesAfectados,
                    r.VersionLiberada,
                    r.RamaGit,
                    r.EnlaceGit,
                    r.FechaImplementacion,
                    r.ResultadoCierre,
                    r.FechaCierre,

                    s.Origen,
                    s.Urgencia,
                    s.IdImpacto,

                    ' + @NombreImpacto + N' AS Impacto,

                    a.IdDesarrollador,
                    a.IdComite AS IdAsignador,
                    a.GitHubId,
                    a.LoginGitHub,
                    a.FechaAsignacion,

                    recurso.Repositorio AS GitHubRepositorio,
                    recurso.Rama AS GitHubRama,
                    recurso.RamaBase AS GitHubRamaBase,
                    recurso.ShaBase AS GitHubShaBase,
                    recurso.NumeroIssue AS GitHubNumeroIssue,
                    recurso.RamaRegistrada AS GitHubRamaRegistrada,
                    recurso.FechaRama AS GitHubFechaRama,

                    responsable.Nombre AS Responsable,
                    asignador.Nombre AS AsignadoPor,
                    implementador.Nombre AS Implementador,
                    revisor.Nombre AS Revisor,

                    c.IdImplementador,
                    c.IdRevisor,
                    c.IdCierre,
                    c.FechaInicio,
                    cerrador.Nombre AS CerradoPor,
                    c.FechaRevision,
                    c.AudCambioRealizado,
                    c.AudRevisionTecnica,
                    c.AudProcesoSeguido,
                    c.AudCambioRegistrado,
                    c.AudRelacionadosActualizados,
                    c.ObservacionesRevision

                FROM dbo.vw_ReporteEstado r

                INNER JOIN dbo.SolicitudCambio s
                    ON s.IdSolicitud = r.IdSolicitud

                LEFT JOIN dbo.GitHubAsignacionCambio a
                    ON a.IdSolicitud = r.IdSolicitud

                LEFT JOIN dbo.GitHubRecursoCambio recurso
                    ON recurso.IdSolicitud = r.IdSolicitud

                LEFT JOIN dbo.Usuario responsable
                    ON responsable.IdUsuario = a.IdDesarrollador

                LEFT JOIN dbo.Usuario asignador
                    ON asignador.IdUsuario = a.IdComite

                LEFT JOIN dbo.CicloCambio c
                    ON c.IdSolicitud = r.IdSolicitud

                LEFT JOIN dbo.Usuario implementador
                    ON implementador.IdUsuario = c.IdImplementador

                LEFT JOIN dbo.Usuario revisor
                    ON revisor.IdUsuario = c.IdRevisor

                LEFT JOIN dbo.Usuario cerrador
                    ON cerrador.IdUsuario = c.IdCierre

                ' + @JoinImpacto + N'

                OUTER APPLY (
                    SELECT TOP (1)
                        h.Fecha,
                        h.Actor,
                        h.Comentario
                    FROM dbo.HistorialEstado h
                    INNER JOIN dbo.Estado he
                        ON he.IdEstado = h.IdEstado
                    WHERE h.IdSolicitud = r.IdSolicitud
                      AND he.Codigo IN (
                          ''CANCELADA'', ''CANCELADO''
                      )
                    ORDER BY
                        h.Fecha DESC,
                        h.IdHistorial DESC
                ) cancelacion

                ORDER BY r.IdSolicitud DESC;
            ';

            EXEC sys.sp_executesql @SQL;
            """;

        await using var comando = new SqlCommand(
            consulta,
            conexion
        )
        {
            CommandType = CommandType.Text
        };

        await using var lector =
            await comando.ExecuteReaderAsync(ct);

        var filas = new List<Dictionary<string, object?>>();

        while (await lector.ReadAsync(ct))
        {
            var fila = new Dictionary<string, object?>();

            for (var i = 0; i < lector.FieldCount; i++)
            {
                var nombre = lector.GetName(i);

                var clave =
                    char.ToLowerInvariant(nombre[0]) +
                    nombre[1..];

                object? valor = lector.IsDBNull(i)
                    ? null
                    : lector.GetValue(i);

                if (
                    nombre == "FechaAsignacion" &&
                    valor is DateTime fecha
                )
                {
                    valor = DateTime.SpecifyKind(
                        fecha,
                        DateTimeKind.Utc
                    );
                }

                fila[clave] = valor;
            }

            filas.Add(fila);
        }

        return filas;
    }
}

