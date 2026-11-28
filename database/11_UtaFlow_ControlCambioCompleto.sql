/* ============================================================================
   UtaFlow - 11: Control de cambios completo
   Flujo: Registro -> Análisis -> Comité (edición y decisión) -> Asignación
          (crea la rama) -> Implementación -> Revisión -> Cierre
   Idempotente. Requiere haber ejecutado 01 a 10. Usar sqlcmd -I.
   ============================================================================ */
USE UtaFlow;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID('dbo.CicloCambio', 'U') IS NULL
    THROW 53900, 'Ejecuta primero el script 09.', 1;
GO

/* 1. Codigo corto legado interno; las ramas usan Proyecto-CI-NNNN desde la migracion 15. */
IF COL_LENGTH('dbo.SolicitudCambio', 'CodigoCambio') IS NULL
    ALTER TABLE dbo.SolicitudCambio ADD CodigoCambio AS (
        'GC-' + CASE WHEN IdSolicitud < 1000
                     THEN RIGHT('000' + CAST(IdSolicitud AS VARCHAR(10)), 3)
                     ELSE CAST(IdSolicitud AS VARCHAR(10)) END
    ) PERSISTED;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_SolicitudCambio_CodigoCambio')
    CREATE UNIQUE INDEX UX_SolicitudCambio_CodigoCambio
        ON dbo.SolicitudCambio (CodigoCambio);
GO

/* 2. Estado ASIGNADA (aprobada + asignada a un desarrollador) */
IF NOT EXISTS (SELECT 1 FROM dbo.Estado WHERE Codigo = 'ASIGNADA')
    INSERT dbo.Estado (Codigo, Nombre, Orden)
    VALUES ('ASIGNADA', N'Asignada a desarrollador', 9);
GO

/* 3. Fecha de asignación y rama única por cambio */
IF COL_LENGTH('dbo.CicloCambio', 'FechaAsignacion') IS NULL
    ALTER TABLE dbo.CicloCambio ADD FechaAsignacion DATETIME2(0) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_CicloCambio_RamaGit')
    CREATE UNIQUE INDEX UX_CicloCambio_RamaGit
        ON dbo.CicloCambio (RamaGit) WHERE RamaGit IS NOT NULL;
GO

/* 4. Bitácora de auditoría del comité (quién cambió qué y cuándo) */
IF OBJECT_ID('dbo.AuditoriaCambio', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.AuditoriaCambio (
        IdAuditoria INT IDENTITY(1,1) PRIMARY KEY,
        IdSolicitud INT NOT NULL REFERENCES dbo.SolicitudCambio(IdSolicitud),
        IdUsuario   INT NOT NULL REFERENCES dbo.Usuario(IdUsuario),
        Accion      VARCHAR(30) NOT NULL,
        Detalle     NVARCHAR(1000) NULL,
        Fecha       DATETIME2(0) NOT NULL
            CONSTRAINT DF_AuditoriaCambio_Fecha DEFAULT SYSDATETIME()
    );
END;
GO

/* ---------------------------------------------------------------------------
   5. Comité: editar cualquier campo de la solicitud (corrige mala clasificación)
   No se puede cambiar el tipo después de asignar: la rama ya lleva el prefijo.
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.sp_EditarSolicitudComite
    @IdSolicitud INT,
    @IdComite INT,
    @Asunto NVARCHAR(200),
    @IdSistema INT,
    @ModuloAfectado NVARCHAR(120),
    @IdTipoCambio INT,
    @IdPrioridad INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (
        SELECT 1
        FROM dbo.ComiteMiembro cm
        JOIN dbo.Usuario u ON u.IdUsuario = cm.IdUsuario
        JOIN dbo.Rol r ON r.IdRol = u.IdRol
        WHERE cm.IdUsuario = @IdComite AND cm.Activo = 1
          AND u.Activo = 1 AND r.Codigo = 'COMITE'
    )
        THROW 53010, 'Solo un miembro activo del comité puede editar.', 1;

    DECLARE @Estado VARCHAR(20), @TipoActual INT;

    SELECT @Estado = e.Codigo, @TipoActual = s.IdTipoCambio
    FROM dbo.SolicitudCambio s
    JOIN dbo.Estado e ON e.IdEstado = s.IdEstado
    WHERE s.IdSolicitud = @IdSolicitud;

    IF @Estado IS NULL
        THROW 53011, 'La solicitud no existe.', 1;

    IF @Estado NOT IN ('ENVIADA', 'EN_COMITE', 'MODIFICACION', 'APROBADA')
        THROW 53012, 'La solicitud ya no se puede editar en este estado.', 1;

    IF @Estado = 'APROBADA' AND @TipoActual <> @IdTipoCambio
        THROW 53013, 'No se puede cambiar el tipo de cambio después de aprobar; la rama ya depende de él.', 1;

    IF NULLIF(LTRIM(RTRIM(@Asunto)), N'') IS NULL
        THROW 53014, 'El título es obligatorio.', 1;

    BEGIN TRAN;

    UPDATE dbo.SolicitudCambio
    SET Asunto = LTRIM(RTRIM(@Asunto)),
        IdSistema = @IdSistema,
        ModuloAfectado = @ModuloAfectado,
        IdTipoCambio = @IdTipoCambio,
        IdPrioridad = @IdPrioridad
    WHERE IdSolicitud = @IdSolicitud;

    INSERT dbo.AuditoriaCambio (IdSolicitud, IdUsuario, Accion, Detalle)
    VALUES (@IdSolicitud, @IdComite, 'EDICION_COMITE',
            N'El comité corrigió los campos de clasificación.');

    COMMIT;
END;
GO

/* ---------------------------------------------------------------------------
   6. Comité: asignar desarrollador. AQUÍ se crea la rama (solo tras aprobar).
   La rama la genera la aplicación (RamaGitBuilder) y el servidor la valida.
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.sp_AsignarDesarrollador
    @IdSolicitud INT,
    @IdComite INT,
    @IdDesarrollador INT,
    @RamaGit NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (
        SELECT 1
        FROM dbo.ComiteMiembro cm
        JOIN dbo.Usuario u ON u.IdUsuario = cm.IdUsuario
        JOIN dbo.Rol r ON r.IdRol = u.IdRol
        WHERE cm.IdUsuario = @IdComite AND cm.Activo = 1
          AND u.Activo = 1 AND r.Codigo = 'COMITE'
    )
        THROW 53020, 'Solo el comité puede asignar desarrolladores.', 1;

    IF NOT EXISTS (
        SELECT 1
        FROM dbo.SolicitudCambio s
        JOIN dbo.Estado e ON e.IdEstado = s.IdEstado
        WHERE s.IdSolicitud = @IdSolicitud AND e.Codigo = 'APROBADA'
    )
        THROW 53021, 'Solo se asigna un cambio aprobado.', 1;

    IF NOT EXISTS (
        SELECT 1
        FROM dbo.Usuario u
        JOIN dbo.Rol r ON r.IdRol = u.IdRol
        WHERE u.IdUsuario = @IdDesarrollador AND u.Activo = 1 AND r.Codigo = 'EXPERTO'
    )
        THROW 53022, 'El desarrollador debe tener rol EXPERTO y estar activo.', 1;

    DECLARE @CodigoInicio INT = CASE
        WHEN LEFT(@RamaGit, 11) COLLATE Latin1_General_100_BIN2 = N'feature/GC-' THEN 12
        WHEN LEFT(@RamaGit, 10) COLLATE Latin1_General_100_BIN2 = N'hotfix/GC-' THEN 11
        ELSE 0
    END;
    DECLARE @SeparadorSlug INT = CASE
        WHEN @CodigoInicio > 0
            THEN CHARINDEX(N'-', @RamaGit, @CodigoInicio + 3)
        ELSE 0
    END;
    DECLARE @CodigoNumero NVARCHAR(150) = CASE WHEN @SeparadorSlug > 0
        THEN SUBSTRING(@RamaGit, @CodigoInicio, @SeparadorSlug - @CodigoInicio)
        ELSE N'' END;
    DECLARE @Slug NVARCHAR(150) = CASE WHEN @SeparadorSlug > 0
        THEN SUBSTRING(@RamaGit, @SeparadorSlug + 1, 150)
        ELSE N'' END;

    IF @RamaGit IS NULL
       OR LEN(@RamaGit) > 150
       OR @CodigoInicio = 0
       OR @SeparadorSlug = 0
       OR @CodigoNumero COLLATE Latin1_General_100_BIN2 LIKE N'%[^0-9]%'
       OR @Slug = N''
       OR @Slug COLLATE Latin1_General_100_BIN2 LIKE N'%[^a-z0-9-]%'
       OR @Slug LIKE N'-%'
       OR RIGHT(@Slug, 1) = N'-'
       OR @Slug LIKE N'%--%'
        THROW 53023, 'Nombre de rama no válido.', 1;

    DECLARE @Actor NVARCHAR(150) = (SELECT Nombre FROM dbo.Usuario WHERE IdUsuario = @IdComite);

    BEGIN TRAN;

    IF NOT EXISTS (SELECT 1 FROM dbo.CicloCambio WHERE IdSolicitud = @IdSolicitud)
        INSERT dbo.CicloCambio (IdSolicitud) VALUES (@IdSolicitud);

    UPDATE dbo.CicloCambio
    SET IdImplementador = @IdDesarrollador,
        FechaAsignacion = SYSDATETIME(),
        RamaGit = @RamaGit
    WHERE IdSolicitud = @IdSolicitud;

    EXEC dbo.sp_CambiarEstado
        @IdSolicitud = @IdSolicitud,
        @Codigo = 'ASIGNADA',
        @IdUsuario = @IdComite,
        @Actor = @Actor,
        @Comentario = N'Asignado a desarrollador. Rama creada.';

    INSERT dbo.AuditoriaCambio (IdSolicitud, IdUsuario, Accion, Detalle)
    VALUES (@IdSolicitud, @IdComite, 'ASIGNACION', @RamaGit);

    COMMIT;
END;
GO

/* ---------------------------------------------------------------------------
   7. Iniciar implementación: solo desde ASIGNADA y solo el desarrollador asignado
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.sp_IniciarImplementacion
    @IdSolicitud INT,
    @IdUsuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (
        SELECT 1
        FROM dbo.SolicitudCambio s
        JOIN dbo.Estado e ON e.IdEstado = s.IdEstado
        WHERE s.IdSolicitud = @IdSolicitud AND e.Codigo = 'ASIGNADA'
    )
        THROW 52001, 'Solo se puede implementar un cambio asignado.', 1;

    IF NOT EXISTS (
        SELECT 1 FROM dbo.CicloCambio
        WHERE IdSolicitud = @IdSolicitud AND IdImplementador = @IdUsuario
    )
        THROW 52008, 'Solo el desarrollador asignado puede iniciar la implementación.', 1;

    DECLARE @Actor NVARCHAR(150) = (SELECT Nombre FROM dbo.Usuario WHERE IdUsuario = @IdUsuario);

    BEGIN TRAN;

    UPDATE dbo.CicloCambio SET FechaInicio = SYSDATETIME()
    WHERE IdSolicitud = @IdSolicitud;

    EXEC dbo.sp_CambiarEstado
        @IdSolicitud = @IdSolicitud,
        @Codigo = 'EN_IMPLEMENTACION',
        @IdUsuario = @IdUsuario,
        @Actor = @Actor,
        @Comentario = N'Inicio de la implementación.';

    COMMIT;
END;
GO

/* ---------------------------------------------------------------------------
   8. Registrar implementación terminada. Ya NO modifica RamaGit (la fija el comité).
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.sp_RegistrarImplementacion
    @IdSolicitud INT,
    @IdUsuario INT,
    @VersionLiberada NVARCHAR(50),
    @EnlaceGit NVARCHAR(400) = NULL,
    @Notas NVARCHAR(2000) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (
        SELECT 1
        FROM dbo.SolicitudCambio s
        JOIN dbo.Estado e ON e.IdEstado = s.IdEstado
        WHERE s.IdSolicitud = @IdSolicitud AND e.Codigo = 'EN_IMPLEMENTACION'
    )
        THROW 52002, 'La solicitud no está en implementación.', 1;

    IF NOT EXISTS (
        SELECT 1 FROM dbo.CicloCambio
        WHERE IdSolicitud = @IdSolicitud AND IdImplementador = @IdUsuario
    )
        THROW 52009, 'Solo el desarrollador asignado puede registrar la implementación.', 1;

    IF NULLIF(LTRIM(RTRIM(@VersionLiberada)), N'') IS NULL
        THROW 52003, 'Indica la versión liberada.', 1;

    DECLARE @Actor NVARCHAR(150) = (SELECT Nombre FROM dbo.Usuario WHERE IdUsuario = @IdUsuario);

    BEGIN TRAN;

    UPDATE dbo.CicloCambio
    SET FechaImplementacion = SYSDATETIME(),
        VersionLiberada = LTRIM(RTRIM(@VersionLiberada)),
        EnlaceGit = NULLIF(LTRIM(RTRIM(@EnlaceGit)), N''),
        NotasImplementacion = NULLIF(LTRIM(RTRIM(@Notas)), N'')
    WHERE IdSolicitud = @IdSolicitud;

    EXEC dbo.sp_CambiarEstado
        @IdSolicitud = @IdSolicitud,
        @Codigo = 'EN_REVISION',
        @IdUsuario = @IdUsuario,
        @Actor = @Actor,
        @Comentario = N'Implementación terminada. Versión liberada registrada.';

    COMMIT;
END;
GO

/* ---------------------------------------------------------------------------
   9. Vista para el dashboard de auditoría
   Cancelado = estado RECHAZADA (el motivo queda en la documentación del cambio).
   --------------------------------------------------------------------------- */
CREATE OR ALTER VIEW dbo.vw_AuditoriaCambios
AS
SELECT
    s.IdSolicitud,
    s.CodigoCambio,
    s.Asunto,
    sis.Nombre AS Sistema,
    s.ModuloAfectado AS Modulo,
    LEFT(tc.Codigo, 3) AS TipoCodigo,      -- EST / NOR / EME
    tc.Nombre AS TipoCambio,
    p.Nombre AS Urgencia,
    e.Codigo AS EstadoCodigo,
    e.Nombre AS Estado,
    CASE WHEN e.Codigo = 'RECHAZADA' THEN 1 ELSE 0 END AS Cancelado,
    CASE WHEN c.ResultadoCierre = 'EXITOSO' THEN 1 ELSE 0 END AS ExitosoCerrado,
    c.IdImplementador AS IdDesarrollador,
    dev.Nombre AS Desarrollador,
    s.FechaEnvio,
    c.FechaAsignacion,
    c.FechaCierre,
    c.ResultadoCierre
FROM dbo.SolicitudCambio s
JOIN dbo.Estado e ON e.IdEstado = s.IdEstado
JOIN dbo.Sistema sis ON sis.IdSistema = s.IdSistema
JOIN dbo.TipoCambio tc ON tc.IdTipoCambio = s.IdTipoCambio
JOIN dbo.Prioridad p ON p.IdPrioridad = s.IdPrioridad
LEFT JOIN dbo.CicloCambio c ON c.IdSolicitud = s.IdSolicitud
LEFT JOIN dbo.Usuario dev ON dev.IdUsuario = c.IdImplementador;
GO

PRINT 'UtaFlow: control de cambios completo aplicado.';
GO
