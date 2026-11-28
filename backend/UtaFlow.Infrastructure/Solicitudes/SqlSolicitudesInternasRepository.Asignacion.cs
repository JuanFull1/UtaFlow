using System.Data;
using Microsoft.Data.SqlClient;
using UtaFlow.Application.Solicitudes;

namespace UtaFlow.Infrastructure.Solicitudes;

public sealed partial class SqlSolicitudesInternasRepository
{
    public async Task<IReadOnlyList<Dictionary<string, object?>>> DesarrolladoresAsync(CancellationToken ct)
    {
        await using var conexion = Conexion();
        await conexion.OpenAsync(ct);

        await using var comando = new SqlCommand(
            """
            SELECT u.IdUsuario AS id, u.Nombre AS nombre
            FROM dbo.Usuario u
            INNER JOIN dbo.Rol r ON r.IdRol = u.IdRol
            WHERE u.Activo = 1 AND r.Codigo = 'EXPERTO'
            ORDER BY u.Nombre;
            """,
            conexion);

        await using var lector = await comando.ExecuteReaderAsync(ct);
        return await FilasAsync(lector, ct);
    }

    public async Task<DatosRama?> ObtenerDatosRamaAsync(int idSolicitud, CancellationToken ct)
    {
        await using var conexion = Conexion();
        await conexion.OpenAsync(ct);

        await using var comando = new SqlCommand(
            """
            SELECT i.Base, s.Asunto, tc.Codigo
            FROM dbo.SolicitudCambio s
            JOIN dbo.TipoCambio tc ON tc.IdTipoCambio = s.IdTipoCambio
            JOIN dbo.vw_IdentificadorCambio i ON i.IdSolicitud = s.IdSolicitud
            WHERE s.IdSolicitud = @Id;
            """,
            conexion);

        Parametro(comando, "@Id", SqlDbType.Int, idSolicitud);

        await using var lector = await comando.ExecuteReaderAsync(ct);

        if (!await lector.ReadAsync(ct)) return null;

        return new DatosRama(lector.GetString(0), lector.GetString(1), lector.GetString(2));
    }

    public async Task AsignarDesarrolladorAsync(
        int idSolicitud, int idComite, int idDesarrollador, string ramaGit, CancellationToken ct)
    {
        await using var conexion = Conexion();
        await conexion.OpenAsync(ct);

        await using var comando = new SqlCommand("dbo.sp_AsignarDesarrollador", conexion)
        {
            CommandType = CommandType.StoredProcedure
        };

        Parametro(comando, "@IdSolicitud", SqlDbType.Int, idSolicitud);
        Parametro(comando, "@IdComite", SqlDbType.Int, idComite);
        Parametro(comando, "@IdDesarrollador", SqlDbType.Int, idDesarrollador);
        Parametro(comando, "@RamaGit", SqlDbType.NVarChar, ramaGit, 150);

        await comando.ExecuteNonQueryAsync(ct);
    }

    public async Task EditarSolicitudComiteAsync(
        int idSolicitud, int idComite, EditarSolicitudComiteRequest datos, CancellationToken ct)
    {
        await using var conexion = Conexion();
        await conexion.OpenAsync(ct);

        await using var comando = new SqlCommand("dbo.sp_EditarSolicitudComite", conexion)
        {
            CommandType = CommandType.StoredProcedure
        };

        Parametro(comando, "@IdSolicitud", SqlDbType.Int, idSolicitud);
        Parametro(comando, "@IdComite", SqlDbType.Int, idComite);
        Parametro(comando, "@Asunto", SqlDbType.NVarChar, datos.Asunto.Trim(), 200);
        Parametro(comando, "@Descripcion", SqlDbType.NVarChar, datos.Descripcion.Trim(), -1);
        Parametro(comando, "@Razon", SqlDbType.NVarChar, datos.Razon?.Trim(), 500);
        Parametro(comando, "@IdSistema", SqlDbType.Int, datos.IdSistema);
        Parametro(comando, "@IdModuloSistema", SqlDbType.Int, datos.IdModuloSistema);
        Parametro(comando, "@ModuloAfectado", SqlDbType.NVarChar, datos.ModuloAfectado?.Trim(), 150);
        Parametro(comando, "@IdTipoCambio", SqlDbType.Int, datos.IdTipoCambio);
        Parametro(comando, "@IdPrioridad", SqlDbType.Int, datos.IdPrioridad);
        Parametro(comando, "@IdImpacto", SqlDbType.Int, datos.IdImpacto);
        Parametro(comando, "@Urgencia", SqlDbType.TinyInt, datos.Urgencia);
        Parametro(comando, "@FechaLimite", SqlDbType.Date, datos.FechaLimite?.ToDateTime(TimeOnly.MinValue));
        Parametro(comando, "@EmpresaArea", SqlDbType.NVarChar, datos.EmpresaArea?.Trim(), 150);
        Parametro(comando, "@AfectacionActual", SqlDbType.NVarChar, datos.AfectacionActual?.Trim(), 1000);
        Parametro(comando, "@EstadoDeseado", SqlDbType.NVarChar, datos.EstadoDeseado?.Trim(), 2000);
        Parametro(comando, "@ConsecuenciaNoHacer", SqlDbType.NVarChar, datos.ConsecuenciaNoHacer?.Trim(), 1000);
        Parametro(comando, "@RiesgosIniciales", SqlDbType.NVarChar, datos.RiesgosIniciales?.Trim(), 1000);
        Parametro(comando, "@UsuariosAfectados", SqlDbType.NVarChar, datos.UsuariosAfectados?.Trim(), 300);
        Parametro(comando, "@DependenciasPrevias", SqlDbType.NVarChar, datos.DependenciasPrevias?.Trim(), 1000);
        Parametro(comando, "@CostoEstimadoSolicitado", SqlDbType.Decimal, datos.CostoEstimadoSolicitado);
        comando.Parameters["@CostoEstimadoSolicitado"].Precision = 12;
        comando.Parameters["@CostoEstimadoSolicitado"].Scale = 2;

        await comando.ExecuteNonQueryAsync(ct);
    }

    public async Task<IReadOnlyList<Dictionary<string, object?>>> AuditoriaCambiosAsync(
        FiltroAuditoria f, CancellationToken ct)
    {
        await using var conexion = Conexion();
        await conexion.OpenAsync(ct);

        await using var comando = new SqlCommand(
            """
            SELECT *
            FROM dbo.vw_AuditoriaCambios
            WHERE (@Desde IS NULL OR FechaEnvio >= @Desde)
              AND (@Hasta IS NULL OR FechaEnvio < @Hasta)
              AND (@Tipo IS NULL OR TipoCodigo = @Tipo)
              AND (@Urgencia IS NULL OR Urgencia = @Urgencia)
              AND (@Dev IS NULL OR IdDesarrollador = @Dev)
              AND (@Persona IS NULL OR Solicitante LIKE '%' + @Persona + '%' OR Desarrollador LIKE '%' + @Persona + '%')
              AND (@Impacto IS NULL OR Impacto = @Impacto)
              AND (@Estado IS NULL OR EstadoCodigo = @Estado)
              AND (@Resultado IS NULL OR COALESCE(ResultadoCierre, EstadoCodigo) = @Resultado)
            ORDER BY IdSolicitud DESC;
            """,
            conexion);

        Parametro(comando, "@Desde", SqlDbType.DateTime2, f.Desde?.ToDateTime(TimeOnly.MinValue));
        Parametro(comando, "@Hasta", SqlDbType.DateTime2, f.Hasta?.AddDays(1).ToDateTime(TimeOnly.MinValue));
        Parametro(comando, "@Tipo", SqlDbType.VarChar, f.Tipo, 3);
        Parametro(comando, "@Urgencia", SqlDbType.NVarChar, f.Urgencia, 30);
        Parametro(comando, "@Dev", SqlDbType.Int, f.DesarrolladorId);
        Parametro(comando, "@Persona", SqlDbType.NVarChar, f.Persona, 150);
        Parametro(comando, "@Impacto", SqlDbType.NVarChar, f.Impacto, 30);
        Parametro(comando, "@Estado", SqlDbType.VarChar, f.Estado, 20);
        Parametro(comando, "@Resultado", SqlDbType.VarChar, f.Resultado, 20);

        await using var lector = await comando.ExecuteReaderAsync(ct);

        return await FilasAsync(lector, ct);
    }
}
