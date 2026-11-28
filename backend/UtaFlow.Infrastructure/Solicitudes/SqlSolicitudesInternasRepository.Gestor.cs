using System.Data;
using Microsoft.Data.SqlClient;
using UtaFlow.Application.Solicitudes;

namespace UtaFlow.Infrastructure.Solicitudes;

public sealed partial class SqlSolicitudesInternasRepository
{
    private async Task EjecutarProcedimientoAsync(string procedimiento, Action<SqlCommand> parametros, CancellationToken ct)
    {
        await using var conexion = Conexion();
        await conexion.OpenAsync(ct);
        await using var comando = new SqlCommand(procedimiento, conexion) { CommandType = CommandType.StoredProcedure };
        parametros(comando);
        await comando.ExecuteNonQueryAsync(ct);
    }

    public Task CrearTareaAsync(int idSolicitud, int idComite, CrearTareaRequest d, CancellationToken ct) =>
        EjecutarProcedimientoAsync("dbo.sp_CrearTarea", c =>
        {
            Parametro(c, "@IdSolicitud", SqlDbType.Int, idSolicitud);
            Parametro(c, "@IdComite", SqlDbType.Int, idComite);
            Parametro(c, "@Descripcion", SqlDbType.NVarChar, d.Descripcion.Trim(), 300);
            Parametro(c, "@Tipo", SqlDbType.VarChar, d.Tipo, 20);
            Parametro(c, "@IdResponsable", SqlDbType.Int, d.IdResponsable);
        }, ct);

    public Task CompletarTareaAsync(int idTarea, int idUsuario, CompletarTareaRequest d, CancellationToken ct) =>
        EjecutarProcedimientoAsync("dbo.sp_CompletarTarea", c =>
        {
            Parametro(c, "@IdTarea", SqlDbType.Int, idTarea);
            Parametro(c, "@IdUsuario", SqlDbType.Int, idUsuario);
            Parametro(c, "@Evidencia", SqlDbType.NVarChar, d.Evidencia?.Trim(), 400);
            Parametro(c, "@NoAplica", SqlDbType.Bit, d.NoAplica);
        }, ct);

    public Task ConfirmarRamaAsync(int idSolicitud, int idUsuario, string rama, string pullRequestUrl, bool fusionada, CancellationToken ct) =>
        EjecutarProcedimientoAsync("dbo.sp_ConfirmarRama", c =>
        {
            Parametro(c, "@IdSolicitud", SqlDbType.Int, idSolicitud);
            Parametro(c, "@IdUsuario", SqlDbType.Int, idUsuario);
            Parametro(c, "@RamaGit", SqlDbType.NVarChar, rama, 150);
            Parametro(c, "@PullRequestUrl", SqlDbType.NVarChar, pullRequestUrl, 400);
            Parametro(c, "@Fusionada", SqlDbType.Bit, fusionada);
        }, ct);

    public Task CancelarCambioAsync(int idSolicitud, int idComite, string motivo, CancellationToken ct) =>
        EjecutarProcedimientoAsync("dbo.sp_CancelarCambio", c =>
        {
            Parametro(c, "@IdSolicitud", SqlDbType.Int, idSolicitud);
            Parametro(c, "@IdComite", SqlDbType.Int, idComite);
            Parametro(c, "@Motivo", SqlDbType.NVarChar, motivo.Trim(), 1000);
        }, ct);

    public async Task<IReadOnlyList<Dictionary<string, object?>>> ListarTareasAsync(int idSolicitud, CancellationToken ct)
    {
        await using var conexion = Conexion();
        await conexion.OpenAsync(ct);
        await using var comando = new SqlCommand("""
            SELECT t.IdTarea, t.Orden, t.Descripcion, t.Tipo, t.Estado, t.Evidencia,
                   t.FechaHecha, t.IdResponsable, u.Nombre AS Responsable
            FROM dbo.TareaImplementacion t JOIN dbo.Usuario u ON u.IdUsuario = t.IdResponsable
            WHERE t.IdSolicitud = @Id ORDER BY t.Orden;
            """, conexion);
        Parametro(comando, "@Id", SqlDbType.Int, idSolicitud);
        await using var lector = await comando.ExecuteReaderAsync(ct);
        return await FilasAsync(lector, ct);
    }

    public async Task<(int? IdImplementador, string? Rama)> ObtenerRamaAsignadaAsync(int idSolicitud, CancellationToken ct)
    {
        await using var conexion = Conexion();
        await conexion.OpenAsync(ct);
        await using var comando = new SqlCommand("SELECT IdImplementador, RamaGit FROM dbo.CicloCambio WHERE IdSolicitud = @Id;", conexion);
        Parametro(comando, "@Id", SqlDbType.Int, idSolicitud);
        await using var lector = await comando.ExecuteReaderAsync(ct);
        if (!await lector.ReadAsync(ct)) return (null, null);
        return (lector.IsDBNull(0) ? null : lector.GetInt32(0), lector.IsDBNull(1) ? null : lector.GetString(1));
    }

    public async Task<IReadOnlyList<Dictionary<string, object?>>> ListarEventosAsync(FiltroEventos f, CancellationToken ct)
    {
        await using var conexion = Conexion();
        await conexion.OpenAsync(ct);
        await using var comando = new SqlCommand("""
            SELECT * FROM dbo.vw_AuditoriaEventos
            WHERE (@Usuario IS NULL OR Usuario LIKE '%' + @Usuario + '%')
              AND (@IdUsuario IS NULL OR IdUsuario = @IdUsuario)
              AND (@Accion IS NULL OR Accion = @Accion) AND (@Tipo IS NULL OR TipoCodigo = @Tipo)
              AND (@Estado IS NULL OR EstadoCodigo = @Estado) AND (@Codigo IS NULL OR CodigoCambio = @Codigo)
              AND (@Desde IS NULL OR Fecha >= @Desde) AND (@Hasta IS NULL OR Fecha < @Hasta)
            ORDER BY IdEvento DESC OFFSET (@Pagina - 1) * @Tamano ROWS FETCH NEXT @Tamano ROWS ONLY;
            """, conexion);
        Parametro(comando, "@Usuario", SqlDbType.NVarChar, f.Usuario, 150);
        Parametro(comando, "@IdUsuario", SqlDbType.Int, f.IdUsuario);
        Parametro(comando, "@Accion", SqlDbType.VarChar, f.Accion, 40);
        Parametro(comando, "@Tipo", SqlDbType.VarChar, f.Tipo, 3);
        Parametro(comando, "@Estado", SqlDbType.VarChar, f.Estado, 20);
        Parametro(comando, "@Codigo", SqlDbType.VarChar, f.Codigo, 20);
        Parametro(comando, "@Desde", SqlDbType.DateTime2, f.Desde?.ToDateTime(TimeOnly.MinValue));
        Parametro(comando, "@Hasta", SqlDbType.DateTime2, f.Hasta?.AddDays(1).ToDateTime(TimeOnly.MinValue));
        Parametro(comando, "@Pagina", SqlDbType.Int, f.Pagina);
        Parametro(comando, "@Tamano", SqlDbType.Int, f.Tamano);
        await using var lector = await comando.ExecuteReaderAsync(ct);
        return await FilasAsync(lector, ct);
    }

    public async Task<IReadOnlyList<Dictionary<string, object?>>> ListarTrazabilidadAsync(FiltroCambios f, CancellationToken ct)
    {
        await using var conexion = Conexion();
        await conexion.OpenAsync(ct);
        await using var comando = new SqlCommand("""
            SELECT * FROM dbo.vw_TrazabilidadCambio
            WHERE (@Tipo IS NULL OR TipoCodigo = @Tipo) AND (@Estado IS NULL OR EstadoCodigo = @Estado)
              AND (@Desarrollador IS NULL OR Desarrollador LIKE '%' + @Desarrollador + '%')
              AND (@Desde IS NULL OR FechaEnvio >= @Desde) AND (@Hasta IS NULL OR FechaEnvio < @Hasta)
            ORDER BY IdSolicitud DESC;
            """, conexion);
        Parametro(comando, "@Tipo", SqlDbType.VarChar, f.Tipo, 3);
        Parametro(comando, "@Estado", SqlDbType.VarChar, f.Estado, 20);
        Parametro(comando, "@Desarrollador", SqlDbType.NVarChar, f.Desarrollador, 150);
        Parametro(comando, "@Desde", SqlDbType.DateTime2, f.Desde?.ToDateTime(TimeOnly.MinValue));
        Parametro(comando, "@Hasta", SqlDbType.DateTime2, f.Hasta?.AddDays(1).ToDateTime(TimeOnly.MinValue));
        await using var lector = await comando.ExecuteReaderAsync(ct);
        return await FilasAsync(lector, ct);
    }
}
