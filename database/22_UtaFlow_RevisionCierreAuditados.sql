SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID('dbo.sp_RegistrarRevision', 'P') IS NULL
    THROW 52004, 'Falta el procedimiento original de revision.', 1;

IF OBJECT_ID('dbo.sp_CerrarCambio', 'P') IS NULL
    THROW 52004, 'Falta el procedimiento original de cierre.', 1;
GO

BEGIN TRANSACTION;
GO

CREATE OR ALTER PROCEDURE dbo.sp_RegistrarRevisionAuditada
    @IdSolicitud INT,
    @IdUsuario INT,
    @CambioRealizado BIT,
    @RevisionTecnica BIT,
    @ProcesoSeguido BIT,
    @CambioRegistrado BIT,
    @RelacionadosActualizados BIT,
    @Observaciones NVARCHAR(2000) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @Bloqueo INT;
        DECLARE @Implementador INT;
        DECLARE @FechaImplementacion DATETIME2;

        SELECT @Bloqueo = IdSolicitud
        FROM dbo.SolicitudCambio WITH (UPDLOCK, HOLDLOCK)
        WHERE IdSolicitud = @IdSolicitud;

        IF @Bloqueo IS NULL
            THROW 52004, 'La solicitud no existe.', 1;

        SELECT
            @Implementador = IdImplementador,
            @FechaImplementacion = FechaImplementacion
        FROM dbo.CicloCambio WITH (UPDLOCK, HOLDLOCK)
        WHERE IdSolicitud = @IdSolicitud;

        IF @Implementador IS NULL OR @FechaImplementacion IS NULL
            THROW 52006, 'Falta registrar la implementacion.', 1;

        IF @Implementador = @IdUsuario
            THROW 52011, 'No puedes revisar tu propia implementacion.', 1;

        IF @CambioRealizado IS NULL
            OR @RevisionTecnica IS NULL
            OR @ProcesoSeguido IS NULL
            OR @CambioRegistrado IS NULL
            OR @RelacionadosActualizados IS NULL
            THROW 52005, 'Responde todos los criterios de revision.', 1;

        IF (
            @CambioRealizado = 0
            OR @RevisionTecnica = 0
            OR @ProcesoSeguido = 0
            OR @CambioRegistrado = 0
            OR @RelacionadosActualizados = 0
        )
        AND NULLIF(LTRIM(RTRIM(@Observaciones)), N'') IS NULL
            THROW 52007, 'Registra las no conformidades encontradas.', 1;

        EXEC dbo.sp_RegistrarRevision
            @IdSolicitud = @IdSolicitud,
            @IdUsuario = @IdUsuario,
            @CambioRealizado = @CambioRealizado,
            @RevisionTecnica = @RevisionTecnica,
            @ProcesoSeguido = @ProcesoSeguido,
            @CambioRegistrado = @CambioRegistrado,
            @RelacionadosActualizados = @RelacionadosActualizados,
            @Observaciones = @Observaciones;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_CerrarCambioAuditado
    @IdSolicitud INT,
    @IdUsuario INT,
    @Resultado VARCHAR(12),
    @Comentario NVARCHAR(1000) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @Bloqueo INT;
        DECLARE @Implementador INT;
        DECLARE @FechaRevision DATETIME2;
        DECLARE @Conforme BIT;

        SELECT @Bloqueo = IdSolicitud
        FROM dbo.SolicitudCambio WITH (UPDLOCK, HOLDLOCK)
        WHERE IdSolicitud = @IdSolicitud;

        IF @Bloqueo IS NULL
            THROW 52004, 'La solicitud no existe.', 1;

        SELECT
            @Implementador = IdImplementador,
            @FechaRevision = FechaRevision,
            @Conforme = CASE
                WHEN AudCambioRealizado = 1
                 AND AudRevisionTecnica = 1
                 AND AudProcesoSeguido = 1
                 AND AudCambioRegistrado = 1
                 AND AudRelacionadosActualizados = 1
                THEN 1
                ELSE 0
            END
        FROM dbo.CicloCambio WITH (UPDLOCK, HOLDLOCK)
        WHERE IdSolicitud = @IdSolicitud;

        IF @Implementador IS NULL OR @FechaRevision IS NULL
            THROW 52006, 'Primero registra la revision.', 1;

        IF @Implementador = @IdUsuario
            THROW 52011, 'No puedes cerrar tu propia implementacion.', 1;

        IF @Resultado = 'EXITOSO' AND ISNULL(@Conforme, 0) <> 1
            THROW 52005, 'El cambio contiene criterios no conformes.', 1;

        IF @Resultado <> 'EXITOSO'
            AND NULLIF(LTRIM(RTRIM(@Comentario)), N'') IS NULL
            THROW 52007, 'Registra el motivo del resultado.', 1;

        EXEC dbo.sp_CerrarCambio
            @IdSolicitud = @IdSolicitud,
            @IdUsuario = @IdUsuario,
            @Resultado = @Resultado,
            @Comentario = @Comentario;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH;
END;
GO

COMMIT TRANSACTION;
GO

PRINT 'Revision y cierre auditados instalados correctamente.';
GO
