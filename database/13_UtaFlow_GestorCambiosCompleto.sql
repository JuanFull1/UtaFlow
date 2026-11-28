/*
   UtaFlow - 13: Gestor de cambios completo
   - Tareas de implementación con responsable y evidencia
   - Verificación de rama y PR (RamaEstado, PullRequestUrl)
   - Transiciones de estado validadas por trigger
   - BitÃ¡cora general de auditorÃ­a (antes/despuÃ©s en JSON)
   - Cancelación formal con motivo
   - Procedimientos: crear/completar tarea, confirmar rama, cerrar, cancelar
   Requiere 01 a 12. Idempotente. Usar sqlcmd -I.
   ============================================================================ */
USE UtaFlow;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID('dbo.CicloCambio', 'U') IS NULL THROW 53900, 'Ejecuta primero el script 09.', 1;
GO

/* 1. Estado CANCELADA */
IF NOT EXISTS (SELECT 1 FROM dbo.Estado WHERE Codigo = 'CANCELADA')
    INSERT dbo.Estado (Codigo, Nombre, Orden) VALUES ('CANCELADA', N'Cancelada', 10);
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Rol WHERE Codigo = 'AUDITOR')
    INSERT dbo.Rol (Codigo, Nombre) VALUES ('AUDITOR', N'Auditor');
GO

/* 2. Verificación de rama y PR en el ciclo */
IF COL_LENGTH('dbo.CicloCambio', 'RamaEstado') IS NULL
    ALTER TABLE dbo.CicloCambio ADD RamaEstado VARCHAR(12) NULL
        CONSTRAINT CK_CicloCambio_RamaEstado CHECK (RamaEstado IN ('CREADA', 'FUSIONADA'));
GO
IF COL_LENGTH('dbo.CicloCambio', 'PullRequestUrl') IS NULL
    ALTER TABLE dbo.CicloCambio ADD PullRequestUrl NVARCHAR(400) NULL;
GO
IF COL_LENGTH('dbo.CicloCambio', 'FechaRama') IS NULL
    ALTER TABLE dbo.CicloCambio ADD FechaRama DATETIME2(0) NULL;
GO
IF COL_LENGTH('dbo.CicloCambio', 'FechaFusion') IS NULL
    ALTER TABLE dbo.CicloCambio ADD FechaFusion DATETIME2(0) NULL;
GO

/* 3. Tareas de implementación */
IF OBJECT_ID('dbo.TareaImplementacion', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.TareaImplementacion (
        IdTarea       INT IDENTITY(1,1) PRIMARY KEY,
        IdSolicitud   INT NOT NULL REFERENCES dbo.SolicitudCambio(IdSolicitud),
        Orden         TINYINT NOT NULL,
        Descripcion   NVARCHAR(300) NOT NULL,
        Tipo          VARCHAR(20) NOT NULL
            CONSTRAINT CK_TareaImpl_Tipo CHECK (Tipo IN ('CODIGO', 'PRUEBA', 'DESPLIEGUE', 'BD', 'DOCUMENTACION', 'REVISION')),
        IdResponsable INT NOT NULL REFERENCES dbo.Usuario(IdUsuario),
        Estado        VARCHAR(12) NOT NULL CONSTRAINT DF_TareaImpl_Estado DEFAULT 'PENDIENTE'
            CONSTRAINT CK_TareaImpl_Estado CHECK (Estado IN ('PENDIENTE', 'HECHA', 'NO_APLICA')),
        Evidencia     NVARCHAR(400) NULL,
        FechaHecha    DATETIME2(0) NULL,
        CONSTRAINT UQ_TareaImpl_Orden UNIQUE (IdSolicitud, Orden)
    );
END;
GO

/* 4. BitÃ¡cora general: cada acción con quiÃ©n, cuÃ¡ndo, quÃ© cambiÃ³ */
IF OBJECT_ID('dbo.AuditoriaEvento', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.AuditoriaEvento (
        IdEvento      INT IDENTITY(1,1) PRIMARY KEY,
        Fecha         DATETIME2(0) NOT NULL CONSTRAINT DF_AuditoriaEvento_Fecha DEFAULT SYSDATETIME(),
        IdUsuario     INT NULL REFERENCES dbo.Usuario(IdUsuario),
        NombreUsuario NVARCHAR(150) NULL,   -- copia: se conserva aunque el usuario cambie
        RolUsuario    VARCHAR(20) NULL,
        IdSolicitud   INT NULL REFERENCES dbo.SolicitudCambio(IdSolicitud),
        CodigoCambio  VARCHAR(20) NULL,     -- copia GC-###
        Accion        VARCHAR(40) NOT NULL,
        Entidad       VARCHAR(40) NULL,
        Antes         NVARCHAR(MAX) NULL,   -- JSON
        Despues       NVARCHAR(MAX) NULL,   -- JSON
        Detalle       NVARCHAR(1000) NULL
    );
    CREATE INDEX IX_AuditoriaEvento_Fecha ON dbo.AuditoriaEvento (Fecha);
    CREATE INDEX IX_AuditoriaEvento_Solicitud ON dbo.AuditoriaEvento (IdSolicitud);
    CREATE INDEX IX_AuditoriaEvento_Usuario ON dbo.AuditoriaEvento (IdUsuario);
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_RegistrarEvento
    @IdUsuario INT,
    @IdSolicitud INT = NULL,
    @Accion VARCHAR(40),
    @Entidad VARCHAR(40) = NULL,
    @Antes NVARCHAR(MAX) = NULL,
    @Despues NVARCHAR(MAX) = NULL,
    @Detalle NVARCHAR(1000) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    INSERT dbo.AuditoriaEvento
        (IdUsuario, NombreUsuario, RolUsuario, IdSolicitud, CodigoCambio,
         Accion, Entidad, Antes, Despues, Detalle)
    SELECT u.IdUsuario, u.Nombre, r.Codigo, @IdSolicitud, s.CodigoCambio,
           @Accion, @Entidad, @Antes, @Despues, @Detalle
    FROM dbo.Usuario u
    JOIN dbo.Rol r ON r.IdRol = u.IdRol
    LEFT JOIN dbo.SolicitudCambio s ON s.IdSolicitud = @IdSolicitud
    WHERE u.IdUsuario = @IdUsuario;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_EditarSolicitudComite
    @IdSolicitud INT, @IdComite INT, @Asunto NVARCHAR(200), @IdSistema INT,
    @ModuloAfectado NVARCHAR(120), @IdTipoCambio INT, @IdPrioridad INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.ComiteMiembro cm JOIN dbo.Usuario u ON u.IdUsuario=cm.IdUsuario
        JOIN dbo.Rol r ON r.IdRol=u.IdRol WHERE cm.IdUsuario=@IdComite AND cm.Activo=1 AND u.Activo=1 AND r.Codigo='COMITE')
        THROW 53010, 'Solo un miembro activo del comite puede editar.', 1;
    DECLARE @Estado VARCHAR(20), @TipoActual INT, @Antes NVARCHAR(MAX), @Despues NVARCHAR(MAX);
    SELECT @Estado=e.Codigo, @TipoActual=s.IdTipoCambio FROM dbo.SolicitudCambio s JOIN dbo.Estado e ON e.IdEstado=s.IdEstado WHERE s.IdSolicitud=@IdSolicitud;
    IF @Estado IS NULL THROW 53011, 'La solicitud no existe.', 1;
    IF @Estado NOT IN ('ENVIADA','EN_COMITE','MODIFICACION','APROBADA') THROW 53012, 'La solicitud ya no se puede editar en este estado.', 1;
    IF @Estado='APROBADA' AND @TipoActual<>@IdTipoCambio THROW 53013, 'No se puede cambiar el tipo despues de aprobar.', 1;
    IF NULLIF(LTRIM(RTRIM(@Asunto)),N'') IS NULL THROW 53014, 'El titulo es obligatorio.', 1;
    BEGIN TRAN;
    SELECT @Antes=(SELECT Asunto, IdSistema, ModuloAfectado, IdTipoCambio, IdPrioridad FROM dbo.SolicitudCambio WHERE IdSolicitud=@IdSolicitud FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
    UPDATE dbo.SolicitudCambio SET Asunto=LTRIM(RTRIM(@Asunto)), IdSistema=@IdSistema,
        ModuloAfectado=@ModuloAfectado, IdTipoCambio=@IdTipoCambio, IdPrioridad=@IdPrioridad WHERE IdSolicitud=@IdSolicitud;
    SELECT @Despues=(SELECT Asunto, IdSistema, ModuloAfectado, IdTipoCambio, IdPrioridad FROM dbo.SolicitudCambio WHERE IdSolicitud=@IdSolicitud FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
    EXEC dbo.sp_RegistrarEvento @IdComite, @IdSolicitud, 'EDICION_COMITE', 'SolicitudCambio', @Antes, @Despues, NULL;
    COMMIT;
END;
GO

/* 5. Transiciones permitidas, validadas por trigger */
IF OBJECT_ID('dbo.TransicionEstado', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.TransicionEstado (
        IdEstadoDesde TINYINT NOT NULL REFERENCES dbo.Estado(IdEstado),
        IdEstadoHacia TINYINT NOT NULL REFERENCES dbo.Estado(IdEstado),
        CONSTRAINT PK_TransicionEstado PRIMARY KEY (IdEstadoDesde, IdEstadoHacia)
    );
END;
GO

INSERT dbo.TransicionEstado (IdEstadoDesde, IdEstadoHacia)
SELECT d.IdEstado, h.IdEstado
FROM (VALUES
    ('ENVIADA', 'EN_COMITE'),
    ('ENVIADA', 'PENDIENTE_CLIENTE'), ('ENVIADA', 'PENDIENTE_EXPERTO'),
    ('PENDIENTE_CLIENTE', 'EN_COMITE'), ('PENDIENTE_EXPERTO', 'EN_COMITE'),
    ('EN_COMITE', 'MODIFICACION'), ('EN_COMITE', 'APROBADA'), ('EN_COMITE', 'RECHAZADA'),
    ('EN_COMITE', 'PENDIENTE_CLIENTE'), ('EN_COMITE', 'PENDIENTE_EXPERTO'),
    ('MODIFICACION', 'EN_COMITE'), ('MODIFICACION', 'RECHAZADA'),
    ('APROBADA', 'ASIGNADA'),
    ('ASIGNADA', 'EN_IMPLEMENTACION'),
    ('EN_IMPLEMENTACION', 'EN_REVISION'),
    ('EN_REVISION', 'CERRADA'), ('EN_REVISION', 'EN_IMPLEMENTACION'),
    ('ENVIADA', 'CANCELADA'), ('EN_COMITE', 'CANCELADA'), ('MODIFICACION', 'CANCELADA'),
    ('APROBADA', 'CANCELADA'), ('ASIGNADA', 'CANCELADA'), ('EN_IMPLEMENTACION', 'CANCELADA')
) x (Desde, Hacia)
JOIN dbo.Estado d ON d.Codigo = x.Desde
JOIN dbo.Estado h ON h.Codigo = x.Hacia
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.TransicionEstado t
    WHERE t.IdEstadoDesde = d.IdEstado AND t.IdEstadoHacia = h.IdEstado
);
GO

CREATE OR ALTER TRIGGER dbo.trg_SolicitudCambio_Transicion
ON dbo.SolicitudCambio
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT UPDATE(IdEstado) RETURN;

    IF EXISTS (
        SELECT 1
        FROM inserted i
        JOIN deleted d ON d.IdSolicitud = i.IdSolicitud
        WHERE i.IdEstado <> d.IdEstado
          AND NOT EXISTS (
              SELECT 1 FROM dbo.TransicionEstado t
              WHERE t.IdEstadoDesde = d.IdEstado AND t.IdEstadoHacia = i.IdEstado)
    )
        THROW 54000, 'Transición de estado no permitida por el flujo del control de cambios.', 1;
END;
GO

/* 6. Procedimientos de implementación */

-- Crear tarea (solo comité, con el cambio asignado o en implementación)
CREATE OR ALTER PROCEDURE dbo.sp_CrearTarea
    @IdSolicitud INT,
    @IdComite INT,
    @Descripcion NVARCHAR(300),
    @Tipo VARCHAR(20),
    @IdResponsable INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (
        SELECT 1 FROM dbo.ComiteMiembro cm
        JOIN dbo.Usuario u ON u.IdUsuario = cm.IdUsuario
        JOIN dbo.Rol r ON r.IdRol = u.IdRol
        WHERE cm.IdUsuario = @IdComite AND cm.Activo = 1 AND u.Activo = 1 AND r.Codigo = 'COMITE'
    )
        THROW 53030, 'Solo el comité crea tareas.', 1;

    IF NOT EXISTS (
        SELECT 1 FROM dbo.SolicitudCambio s JOIN dbo.Estado e ON e.IdEstado = s.IdEstado
        WHERE s.IdSolicitud = @IdSolicitud AND e.Codigo IN ('ASIGNADA', 'EN_IMPLEMENTACION')
    )
        THROW 53031, 'Solo se crean tareas de un cambio asignado.', 1;

    IF NOT EXISTS (
        SELECT 1 FROM dbo.Usuario u JOIN dbo.Rol r ON r.IdRol = u.IdRol
        WHERE u.IdUsuario = @IdResponsable AND u.Activo = 1 AND r.Codigo = 'EXPERTO'
    )
        THROW 53032, 'El responsable debe ser un experto activo.', 1;

    DECLARE @Orden TINYINT = ISNULL((SELECT MAX(Orden) FROM dbo.TareaImplementacion WHERE IdSolicitud = @IdSolicitud), 0) + 1;

    INSERT dbo.TareaImplementacion (IdSolicitud, Orden, Descripcion, Tipo, IdResponsable)
    VALUES (@IdSolicitud, @Orden, LTRIM(RTRIM(@Descripcion)), @Tipo, @IdResponsable);

    EXEC dbo.sp_RegistrarEvento @IdComite, @IdSolicitud, 'CREAR_TAREA', 'TareaImplementacion',
         NULL, NULL, @Descripcion;
END;
GO

-- Completar tarea (solo su responsable)
CREATE OR ALTER PROCEDURE dbo.sp_CompletarTarea
    @IdTarea INT,
    @IdUsuario INT,
    @Evidencia NVARCHAR(400) = NULL,
    @NoAplica BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @IdSolicitud INT, @Responsable INT, @Estado VARCHAR(12);

    SELECT @IdSolicitud = IdSolicitud, @Responsable = IdResponsable, @Estado = Estado
    FROM dbo.TareaImplementacion WHERE IdTarea = @IdTarea;

    IF @IdSolicitud IS NULL THROW 53040, 'La tarea no existe.', 1;
    IF @Responsable <> @IdUsuario THROW 53041, 'Solo el responsable de la tarea puede completarla.', 1;
    IF @Estado <> 'PENDIENTE' THROW 53042, 'La tarea ya fue cerrada.', 1;

    IF @NoAplica = 0 AND NULLIF(LTRIM(RTRIM(@Evidencia)), N'') IS NULL
        THROW 53043, 'Adjunta evidencia (enlace, resultado o captura).', 1;

    IF @NoAplica = 1 AND NULLIF(LTRIM(RTRIM(@Evidencia)), N'') IS NULL
        THROW 53044, 'Explica por quÃ© la tarea no aplica.', 1;

    UPDATE dbo.TareaImplementacion
    SET Estado = CASE WHEN @NoAplica = 1 THEN 'NO_APLICA' ELSE 'HECHA' END,
        Evidencia = LTRIM(RTRIM(@Evidencia)),
        FechaHecha = SYSDATETIME()
    WHERE IdTarea = @IdTarea;

    DECLARE @Accion VARCHAR(40) =
        CASE WHEN @NoAplica = 1 THEN 'TAREA_NO_APLICA' ELSE 'TAREA_HECHA' END;

    EXEC dbo.sp_RegistrarEvento @IdUsuario, @IdSolicitud, @Accion,
         'TareaImplementacion', NULL, NULL, @Evidencia;
END;
GO

-- Confirmar rama y PR (la verificación contra GitHub la hace la aplicación)
CREATE OR ALTER PROCEDURE dbo.sp_ConfirmarRama
    @IdSolicitud INT,
    @IdUsuario INT,
    @RamaGit NVARCHAR(150),
    @PullRequestUrl NVARCHAR(400),
    @Fusionada BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (
        SELECT 1 FROM dbo.CicloCambio
        WHERE IdSolicitud = @IdSolicitud AND IdImplementador = @IdUsuario AND RamaGit = @RamaGit
    )
        THROW 53050, 'La rama no corresponde a la asignada a este cambio.', 1;

    UPDATE dbo.CicloCambio
    SET RamaEstado = CASE WHEN @Fusionada = 1 THEN 'FUSIONADA' ELSE 'CREADA' END,
        PullRequestUrl = @PullRequestUrl,
        FechaRama = COALESCE(FechaRama, SYSDATETIME()),
        FechaFusion = CASE WHEN @Fusionada = 1 THEN SYSDATETIME() ELSE FechaFusion END
    WHERE IdSolicitud = @IdSolicitud;

    DECLARE @Accion VARCHAR(40) =
        CASE WHEN @Fusionada = 1 THEN 'RAMA_FUSIONADA' ELSE 'RAMA_CONFIRMADA' END;

    EXEC dbo.sp_RegistrarEvento @IdUsuario, @IdSolicitud, @Accion,
         'CicloCambio', NULL, NULL, @PullRequestUrl;
END;
GO

-- Iniciar implementación: solo desde ASIGNADA, solo el responsable, con tareas creadas
CREATE OR ALTER PROCEDURE dbo.sp_IniciarImplementacion
    @IdSolicitud INT,
    @IdUsuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (
        SELECT 1 FROM dbo.SolicitudCambio s JOIN dbo.Estado e ON e.IdEstado = s.IdEstado
        WHERE s.IdSolicitud = @IdSolicitud AND e.Codigo = 'ASIGNADA'
    )
        THROW 52001, 'Solo se puede implementar un cambio asignado.', 1;

    IF NOT EXISTS (SELECT 1 FROM dbo.CicloCambio WHERE IdSolicitud = @IdSolicitud AND IdImplementador = @IdUsuario)
        THROW 52008, 'Solo el desarrollador asignado puede iniciar la implementación.', 1;

    IF NOT EXISTS (SELECT 1 FROM dbo.TareaImplementacion WHERE IdSolicitud = @IdSolicitud)
        THROW 52010, 'El comité debe crear las tareas antes de iniciar.', 1;

    DECLARE @Actor NVARCHAR(150) = (SELECT Nombre FROM dbo.Usuario WHERE IdUsuario = @IdUsuario);

    BEGIN TRAN;

    UPDATE dbo.CicloCambio SET FechaInicio = SYSDATETIME() WHERE IdSolicitud = @IdSolicitud;

    EXEC dbo.sp_CambiarEstado @IdSolicitud = @IdSolicitud, @Codigo = 'EN_IMPLEMENTACION',
         @IdUsuario = @IdUsuario, @Actor = @Actor, @Comentario = N'Inicio de la implementación.';

    COMMIT;
END;
GO

/* 7. Cierre: solo si todo estÃ¡ terminado y verificado */
CREATE OR ALTER PROCEDURE dbo.sp_CerrarCambio
    @IdSolicitud INT,
    @IdUsuario INT,
    @Resultado VARCHAR(12),
    @Comentario NVARCHAR(1000) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (
        SELECT 1 FROM dbo.ComiteMiembro cm JOIN dbo.Usuario u ON u.IdUsuario = cm.IdUsuario
        JOIN dbo.Rol r ON r.IdRol = u.IdRol
        WHERE cm.IdUsuario = @IdUsuario AND cm.Activo = 1 AND u.Activo = 1 AND r.Codigo = 'COMITE'
    )
        THROW 52011, 'Solo el comité cierra cambios.', 1;

    IF NOT EXISTS (
        SELECT 1 FROM dbo.SolicitudCambio s JOIN dbo.Estado e ON e.IdEstado = s.IdEstado
        WHERE s.IdSolicitud = @IdSolicitud AND e.Codigo = 'EN_REVISION'
    )
        THROW 52004, 'La solicitud no estÃ¡ en revisión.', 1;

    IF @Resultado NOT IN ('EXITOSO', 'FALLIDO', 'INCOMPLETO')
        THROW 52005, 'Resultado de cierre invÃ¡lido.', 1;

    IF NOT EXISTS (SELECT 1 FROM dbo.CicloCambio WHERE IdSolicitud = @IdSolicitud AND FechaRevision IS NOT NULL)
        THROW 52006, 'Registra primero la revisión y la auditorÃ­a.', 1;

    IF EXISTS (SELECT 1 FROM dbo.TareaImplementacion WHERE IdSolicitud = @IdSolicitud AND Estado = 'PENDIENTE')
        THROW 52012, 'Hay tareas pendientes. No se puede cerrar.', 1;

    IF @Resultado = 'EXITOSO' AND NOT EXISTS (
        SELECT 1 FROM dbo.CicloCambio WHERE IdSolicitud = @IdSolicitud AND RamaEstado = 'FUSIONADA')
        THROW 52013, 'Para cerrar como exitoso, la rama debe estar fusionada.', 1;

    IF @Resultado <> 'EXITOSO' AND NULLIF(LTRIM(RTRIM(@Comentario)), N'') IS NULL
        THROW 52007, 'Explica por quÃ© el cambio no fue exitoso.', 1;

    DECLARE @Actor NVARCHAR(150) = (SELECT Nombre FROM dbo.Usuario WHERE IdUsuario = @IdUsuario);

    BEGIN TRAN;

    UPDATE dbo.CicloCambio
    SET ResultadoCierre = @Resultado,
        FechaCierre = SYSDATETIME(),
        IdCierre = @IdUsuario,
        ComentarioCierre = NULLIF(LTRIM(RTRIM(@Comentario)), N'')
    WHERE IdSolicitud = @IdSolicitud;

    EXEC dbo.sp_CambiarEstado @IdSolicitud = @IdSolicitud, @Codigo = 'CERRADA',
         @IdUsuario = @IdUsuario, @Actor = @Actor,
         @Comentario = N'Cambio cerrado.';

    EXEC dbo.sp_RegistrarEvento @IdUsuario, @IdSolicitud, 'CERRAR', 'CicloCambio',
         NULL, NULL, @Resultado;

    COMMIT;
END;
GO

/* 8. Cancelación con motivo obligatorio */
CREATE OR ALTER PROCEDURE dbo.sp_CancelarCambio
    @IdSolicitud INT,
    @IdComite INT,
    @Motivo NVARCHAR(1000)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (
        SELECT 1 FROM dbo.ComiteMiembro cm JOIN dbo.Usuario u ON u.IdUsuario = cm.IdUsuario
        JOIN dbo.Rol r ON r.IdRol = u.IdRol
        WHERE cm.IdUsuario = @IdComite AND cm.Activo = 1 AND u.Activo = 1 AND r.Codigo = 'COMITE'
    )
        THROW 52014, 'Solo el comité cancela cambios.', 1;

    IF NULLIF(LTRIM(RTRIM(@Motivo)), N'') IS NULL
        THROW 52015, 'El motivo de cancelación es obligatorio.', 1;

    DECLARE @Actor NVARCHAR(150) = (SELECT Nombre FROM dbo.Usuario WHERE IdUsuario = @IdComite);

    BEGIN TRAN;

    EXEC dbo.sp_CambiarEstado @IdSolicitud = @IdSolicitud, @Codigo = 'CANCELADA',
         @IdUsuario = @IdComite, @Actor = @Actor, @Comentario = @Motivo;

    EXEC dbo.sp_RegistrarEvento @IdComite, @IdSolicitud, 'CANCELAR', 'SolicitudCambio',
         NULL, NULL, @Motivo;

    COMMIT;
END;
GO

/* 9. Vistas para auditorÃ­a y dashboard */
CREATE OR ALTER VIEW dbo.vw_AuditoriaEventos
AS
SELECT
    ev.IdEvento,
    ev.Fecha,
    ev.IdUsuario,
    ev.NombreUsuario AS Usuario,
    ev.RolUsuario AS Rol,
    ev.CodigoCambio,
    s.Asunto,
    LEFT(tc.Codigo, 3) AS TipoCodigo,
    tc.Nombre AS TipoCambio,
    e.Codigo AS EstadoCodigo,
    e.Nombre AS EstadoActual,
    ev.Accion,
    ev.Entidad,
    ev.Antes,
    ev.Despues,
    ev.Detalle
FROM dbo.AuditoriaEvento ev
LEFT JOIN dbo.SolicitudCambio s ON s.IdSolicitud = ev.IdSolicitud
LEFT JOIN dbo.TipoCambio tc ON tc.IdTipoCambio = s.IdTipoCambio
LEFT JOIN dbo.Estado e ON e.IdEstado = s.IdEstado;
GO

-- Una fila por cambio: trazabilidad completa
CREATE OR ALTER VIEW dbo.vw_TrazabilidadCambio
AS
SELECT
    s.IdSolicitud,
    s.CodigoCambio,
    s.Asunto,
    sis.Nombre AS Sistema,
    s.ModuloAfectado AS Modulo,
    LEFT(tc.Codigo, 3) AS TipoCodigo,
    tc.Nombre AS TipoCambio,
    p.Nombre AS Prioridad,
    e.Codigo AS EstadoCodigo,
    e.Nombre AS Estado,
    s.FechaEnvio,
    c.FechaAsignacion,
    dev.Nombre AS Desarrollador,
    c.RamaGit,
    c.RamaEstado,
    c.PullRequestUrl,
    c.ResultadoCierre,
    c.FechaCierre,
    CAST(CASE WHEN e.Codigo = 'CANCELADA' THEN 1 ELSE 0 END AS BIT) AS Cancelado,
    (SELECT COUNT(*) FROM dbo.TareaImplementacion t WHERE t.IdSolicitud = s.IdSolicitud) AS TareasTotal,
    (SELECT COUNT(*) FROM dbo.TareaImplementacion t
      WHERE t.IdSolicitud = s.IdSolicitud AND t.Estado IN ('HECHA', 'NO_APLICA')) AS TareasCompletas
FROM dbo.SolicitudCambio s
JOIN dbo.Estado e ON e.IdEstado = s.IdEstado
JOIN dbo.Sistema sis ON sis.IdSistema = s.IdSistema
JOIN dbo.TipoCambio tc ON tc.IdTipoCambio = s.IdTipoCambio
JOIN dbo.Prioridad p ON p.IdPrioridad = s.IdPrioridad
LEFT JOIN dbo.CicloCambio c ON c.IdSolicitud = s.IdSolicitud
LEFT JOIN dbo.Usuario dev ON dev.IdUsuario = c.IdImplementador;
GO

PRINT 'UtaFlow: gestor de cambios completo aplicado.';
GO

