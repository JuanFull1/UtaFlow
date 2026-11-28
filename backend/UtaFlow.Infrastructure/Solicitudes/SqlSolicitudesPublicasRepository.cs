
using System.Data;
using Microsoft.Data.SqlClient;
using UtaFlow.Application.Solicitudes;

namespace UtaFlow.Infrastructure.Solicitudes;

public sealed class SqlSolicitudesPublicasRepository(
    string connectionString
) : ISolicitudesPublicasRepository
{
    private SqlConnection NuevaConexion()
    {
        return new SqlConnection(connectionString);
    }

    private static object Valor(string? texto)
    {
        return string.IsNullOrWhiteSpace(texto)
            ? DBNull.Value
            : texto.Trim();
    }

    public async Task<CatalogosPublicosResponse> CatalogosAsync(
        CancellationToken ct
    )
    {
        var sistemas = new List<CatalogoPublicoItem>();
        var prioridades = new List<CatalogoPublicoItem>();
        var modulos = new List<ModuloPublicoItem>();
        var tiposCambio = new List<TipoCambioPublicoItem>();

        await using var conexion = NuevaConexion();
        await conexion.OpenAsync(ct);

        await using var comando = new SqlCommand(
            """
            SELECT IdSistema, Nombre
            FROM dbo.Sistema
            WHERE Activo = 1
            ORDER BY Nombre;

            SELECT IdPrioridad, Nombre
            FROM dbo.Prioridad
            ORDER BY IdPrioridad;

            SELECT m.IdModulo, m.IdSistema, m.Nombre
            FROM dbo.ModuloSistema m
            JOIN dbo.Sistema s ON s.IdSistema=m.IdSistema AND s.Activo=1
            WHERE m.Activo = 1
            ORDER BY IdSistema, Nombre;

            SELECT IdTipoCambio, Codigo, Nombre
            FROM dbo.TipoCambio
            ORDER BY Nombre;
            """,
            conexion
        );

        await using var lector =
            await comando.ExecuteReaderAsync(ct);

        while (await lector.ReadAsync(ct))
        {
            sistemas.Add(
                new CatalogoPublicoItem(
                    lector.GetInt32(0),
                    lector.GetString(1)
                )
            );
        }

        await lector.NextResultAsync(ct);

        while (await lector.ReadAsync(ct))
        {
            prioridades.Add(
                new CatalogoPublicoItem(
                    lector.GetByte(0),
                    lector.GetString(1)
                )
            );
        }

        await lector.NextResultAsync(ct);

        while (await lector.ReadAsync(ct))
        {
            modulos.Add(
                new ModuloPublicoItem(
                    lector.GetInt32(0),
                    lector.GetInt32(1),
                    lector.GetString(2)
                )
            );
        }

        await lector.NextResultAsync(ct);

        while (await lector.ReadAsync(ct))
        {
            tiposCambio.Add(new TipoCambioPublicoItem(
                lector.GetByte(0), lector.GetString(1), lector.GetString(2)));
        }

        return new CatalogosPublicosResponse(
            sistemas,
            prioridades,
            modulos,
            tiposCambio
        );
    }

    public async Task<string> CrearAsync(
        CrearSolicitudPublicaRequest s,
        CancellationToken ct
    )
    {
        await using var conexion = NuevaConexion();
        await conexion.OpenAsync(ct);

        await using (var validarSistema = new SqlCommand(
            "SELECT 1 FROM dbo.Sistema WHERE IdSistema=@Id AND Activo=1;", conexion))
        {
            validarSistema.Parameters.Add("@Id", SqlDbType.Int).Value = s.IdSistema;
            if (await validarSistema.ExecuteScalarAsync(ct) is null)
                throw new InvalidOperationException("Selecciona un proyecto activo.");
        }

        var idSistemaSolicitud = s.IdSistema;
        var moduloSolicitud = s.ModuloAfectado;

        if (s.IdModulo is not null)
        {
            await using var obtenerModulo = new SqlCommand(
                """
                SELECT TOP (1) m.IdSistema, m.Nombre
                FROM dbo.ModuloSistema m
                JOIN dbo.Sistema p ON p.IdSistema=m.IdSistema AND p.Activo=1
                WHERE m.IdModulo = @IdModulo AND m.IdSistema=@IdSistema AND m.Activo = 1;
                """,
                conexion
            );

            obtenerModulo.Parameters.Add(
                "@IdModulo", SqlDbType.Int
            ).Value = s.IdModulo.Value;
            obtenerModulo.Parameters.Add("@IdSistema", SqlDbType.Int).Value = s.IdSistema;

            await using (var lectorModulo =
                await obtenerModulo.ExecuteReaderAsync(ct))
            {
                if (await lectorModulo.ReadAsync(ct))
                {
                    idSistemaSolicitud = lectorModulo.GetInt32(0);
                    moduloSolicitud = lectorModulo.GetString(1);
                }
                else
                {
                    throw new InvalidOperationException("El elemento seleccionado no pertenece al proyecto activo.");
                }
            }
        }

        int idPrioridadInicial;
        await using (var prioridadInicial = new SqlCommand(
            "SELECT TOP (1) IdPrioridad FROM dbo.Prioridad WHERE Nombre=N'Media';", conexion))
        {
            var valor = await prioridadInicial.ExecuteScalarAsync(ct);
            if (valor is null || valor == DBNull.Value)
                throw new InvalidOperationException("Falta la prioridad inicial Media en el catálogo.");
            idPrioridadInicial = Convert.ToInt32(valor);
        }

        await using var transaccion = conexion.BeginTransaction();
        await using var comando = new SqlCommand(
            "dbo.sp_CrearSolicitud",
            conexion,
            transaccion
        )
        {
            CommandType = CommandType.StoredProcedure
        };

        comando.Parameters.Add(
            "@Asunto", SqlDbType.NVarChar, 200
        ).Value = s.Asunto.Trim();

        comando.Parameters.Add(
            "@Descripcion", SqlDbType.NVarChar, -1
        ).Value = s.Descripcion.Trim();

        comando.Parameters.Add(
            "@IdSistema", SqlDbType.Int
        ).Value = idSistemaSolicitud;

        comando.Parameters.Add(
            "@IdPrioridad", SqlDbType.TinyInt
        ).Value = (byte)idPrioridadInicial;

        comando.Parameters.Add(
            "@Razon", SqlDbType.NVarChar, 500
        ).Value = s.Razon.Trim();

        comando.Parameters.Add(
            "@SolicitanteNombre", SqlDbType.NVarChar, 150
        ).Value = s.Nombre.Trim();

        comando.Parameters.Add(
            "@SolicitanteCorreo", SqlDbType.NVarChar, 200
        ).Value = s.Correo.Trim();

        comando.Parameters.Add(
            "@SolicitanteTelefono", SqlDbType.NVarChar, 30
        ).Value = Valor(s.Telefono);

        comando.Parameters.Add(
            "@EmpresaArea", SqlDbType.NVarChar, 150
        ).Value = Valor(s.EmpresaArea);

        comando.Parameters.Add(
            "@ModuloAfectado", SqlDbType.NVarChar, 150
        ).Value = Valor(moduloSolicitud);

        comando.Parameters.Add(
            "@EstadoDeseado", SqlDbType.NVarChar, 2000
        ).Value = Valor(s.EstadoDeseado);

        comando.Parameters.Add(
            "@VersionSoftware", SqlDbType.NVarChar, 50
        ).Value = DBNull.Value;

        comando.Parameters.Add(
            "@AfectacionActual", SqlDbType.NVarChar, 1000
        ).Value = Valor(s.AfectacionActual);

        comando.Parameters.Add(
            "@ComentariosAdicionales", SqlDbType.NVarChar, 1000
        ).Value = Valor(s.ComentariosAdicionales);

        comando.Parameters.Add(
            "@FechaLimite", SqlDbType.Date
        ).Value = s.FechaLimite is null
            ? DBNull.Value
            : s.FechaLimite.Value.ToDateTime(
                TimeOnly.MinValue
            );

        int idSolicitud;
        string codigo;
        await using (var lector = await comando.ExecuteReaderAsync(ct))
        {
            if (!await lector.ReadAsync(ct))
                throw new InvalidOperationException("No se recibió el código de seguimiento.");
            idSolicitud = lector.GetInt32(lector.GetOrdinal("IdSolicitud"));
            codigo = lector.GetString(lector.GetOrdinal("Codigo"));
        }

        await using (var registrarUrgencia = new SqlCommand(
            "UPDATE dbo.SolicitudCambio SET Urgencia=@Urgencia WHERE IdSolicitud=@Id;", conexion, transaccion))
        {
            registrarUrgencia.Parameters.Add("@Urgencia", SqlDbType.TinyInt).Value = (byte)s.Urgencia;
            registrarUrgencia.Parameters.Add("@Id", SqlDbType.Int).Value = idSolicitud;
            await registrarUrgencia.ExecuteNonQueryAsync(ct);
        }

        await transaccion.CommitAsync(ct);

        return codigo;
    }

    public async Task<SeguimientoPublicoResponse?> ConsultarAsync(
        string codigo,
        CancellationToken ct
    )
    {
        await using var conexion = NuevaConexion();
        await conexion.OpenAsync(ct);

        const string sql = """
            SELECT
                s.Asunto,
                s.Descripcion,
                e.Codigo AS EstadoCodigo,
                e.Nombre AS Estado,
                sis.Nombre AS Sistema,
                p.Nombre AS Prioridad,
                s.FechaEnvio
            FROM dbo.SolicitudCambio s
            JOIN dbo.Estado e
                ON e.IdEstado = s.IdEstado
            JOIN dbo.Sistema sis
                ON sis.IdSistema = s.IdSistema
            JOIN dbo.Prioridad p
                ON p.IdPrioridad = s.IdPrioridad
            WHERE s.CodigoSeguimiento = @Codigo;

            SELECT
                m.IdMensaje,
                m.Emisor,
                m.Mensaje,
                m.Fecha
            FROM dbo.SolicitudMensaje m
            JOIN dbo.SolicitudCambio s
                ON s.IdSolicitud = m.IdSolicitud
            WHERE s.CodigoSeguimiento = @Codigo
              AND m.VisibleParaSolicitante = 1
            ORDER BY m.Fecha, m.IdMensaje;

            SELECT
                e.Nombre AS Estado,
                h.Fecha
            FROM dbo.HistorialEstado h
            JOIN dbo.Estado e
                ON e.IdEstado = h.IdEstado
            JOIN dbo.SolicitudCambio s
                ON s.IdSolicitud = h.IdSolicitud
            WHERE s.CodigoSeguimiento = @Codigo
            ORDER BY h.Fecha, h.IdHistorial;
            """;

        await using var comando =
            new SqlCommand(sql, conexion);

        comando.Parameters.Add(
            "@Codigo", SqlDbType.VarChar, 40
        ).Value = codigo;

        await using var lector =
            await comando.ExecuteReaderAsync(ct);

        if (!await lector.ReadAsync(ct))
        {
            return null;
        }

        var asunto = lector.GetString(0);
        var descripcion = lector.GetString(1);
        var estadoCodigo = lector.GetString(2);
        var estado = lector.GetString(3);
        var sistema = lector.GetString(4);
        var prioridad = lector.GetString(5);
        var fechaEnvio = lector.GetDateTime(6);

        var mensajes = new List<MensajePublicoResponse>();

        await lector.NextResultAsync(ct);

        while (await lector.ReadAsync(ct))
        {
            mensajes.Add(
                new MensajePublicoResponse(
                    lector.GetInt32(0),
                    lector.GetString(1),
                    lector.GetString(2),
                    lector.GetDateTime(3)
                )
            );
        }

        var historial = new List<HistorialPublicoResponse>();

        await lector.NextResultAsync(ct);

        while (await lector.ReadAsync(ct))
        {
            historial.Add(
                new HistorialPublicoResponse(
                    lector.GetString(0),
                    lector.GetDateTime(1)
                )
            );
        }

        return new SeguimientoPublicoResponse(
            asunto,
            descripcion,
            estadoCodigo,
            estado,
            sistema,
            prioridad,
            fechaEnvio,
            mensajes,
            historial
        );
    }

    public async Task<bool> ResponderAsync(
        string codigo,
        string mensaje,
        CancellationToken ct
    )
    {
        await using var conexion = NuevaConexion();
        await conexion.OpenAsync(ct);

        await using var transaccion =
            (SqlTransaction)await conexion.BeginTransactionAsync(ct);

        const string sqlBuscar = """
            SELECT
                s.IdSolicitud,
                s.SolicitanteNombre
            FROM dbo.SolicitudCambio s WITH (UPDLOCK, HOLDLOCK)
            JOIN dbo.Estado e
                ON e.IdEstado = s.IdEstado
            WHERE s.CodigoSeguimiento = @Codigo
              AND e.Codigo = 'PENDIENTE_CLIENTE';
            """;

        await using var buscar =
            new SqlCommand(sqlBuscar, conexion, transaccion);

        buscar.Parameters.Add(
            "@Codigo", SqlDbType.VarChar, 40
        ).Value = codigo;

        int id;
        string? nombre;

        await using (var lector =
            await buscar.ExecuteReaderAsync(ct))
        {
            if (!await lector.ReadAsync(ct))
            {
                return false;
            }

            id = lector.GetInt32(0);

            nombre = lector.IsDBNull(1)
                ? null
                : lector.GetString(1);
        }

        await using var insertar = new SqlCommand(
            """
            INSERT dbo.SolicitudMensaje
                (
                    IdSolicitud,
                    IdUsuario,
                    Emisor,
                    Mensaje,
                    VisibleParaSolicitante
                )
            VALUES
                (
                    @Id,
                    NULL,
                    'PUBLICO',
                    @Mensaje,
                    1
                );
            """,
            conexion,
            transaccion
        );

        insertar.Parameters.Add(
            "@Id", SqlDbType.Int
        ).Value = id;

        insertar.Parameters.Add(
            "@Mensaje", SqlDbType.NVarChar, 2000
        ).Value = mensaje;

        await insertar.ExecuteNonQueryAsync(ct);

        // Regresa la solicitud directo al comité y registra el historial.
        await using var estado = new SqlCommand(
            "dbo.sp_CambiarEstado",
            conexion,
            transaccion
        )
        {
            CommandType = CommandType.StoredProcedure
        };

        estado.Parameters.Add(
            "@IdSolicitud", SqlDbType.Int
        ).Value = id;

        estado.Parameters.Add(
            "@Codigo", SqlDbType.VarChar, 20
        ).Value = "EN_COMITE";

        estado.Parameters.Add(
            "@Actor", SqlDbType.NVarChar, 150
        ).Value = (object?)nombre ?? "Solicitante";

        estado.Parameters.Add(
            "@Comentario", SqlDbType.NVarChar, 500
        ).Value = "El solicitante respondió la petición de información.";

        await estado.ExecuteNonQueryAsync(ct);

        await transaccion.CommitAsync(ct);

        return true;
    }
}
