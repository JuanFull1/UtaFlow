USE [UtaFlow_PR9];
GO

SET NOCOUNT ON;
GO

IF DB_NAME() <> 'UtaFlow_PR9'
    THROW 54120, 'La migracion solo puede ejecutarse en UtaFlow_PR9.', 1;
GO

IF OBJECT_ID('dbo.PlanificacionComite', 'U') IS NULL
    THROW 54121, 'Primero debe instalarse SQL 12.', 1;
GO

IF COL_LENGTH('dbo.PlanificacionComite', 'Revision') IS NULL
BEGIN
    ALTER TABLE dbo.PlanificacionComite
    ADD Revision INT NOT NULL
        CONSTRAINT DF_PlanificacionComite_Revision
        DEFAULT (1) WITH VALUES;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_GuardarPlanificacionComite
    @IdSolicitud INT,
    @IdUsuario INT,
    @RevisionEsperada INT,
    @EstadoPlan VARCHAR(10),
    @Impacto VARCHAR(10) = NULL,
    @Riesgos NVARCHAR(2000) = NULL,
    @ServiciosAfectados NVARCHAR(500) = NULL,
    @Dependencias NVARCHAR(1500) = NULL,
    @HorasEstimadas DECIMAL(10,2) = NULL,
    @CostoEstimado DECIMAL(12,2) = NULL,
    @AmbientePrevisto VARCHAR(20) = NULL,
    @BdAfectada BIT = 0,
    @PlanRollout NVARCHAR(4000) = NULL,
    @PlanBackout NVARCHAR(4000) = NULL,
    @PlanPruebas NVARCHAR(4000) = NULL,
    @CriteriosAceptacion NVARCHAR(2000) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @RevisionEsperada IS NULL OR @RevisionEsperada < 0
        THROW 54110, 'Numero de revision invalido.', 1;

    IF @EstadoPlan IS NULL OR @EstadoPlan NOT IN ('BORRADOR', 'LISTO')
        THROW 54101, 'Estado de planificacion invalido.', 1;

    IF @Impacto IS NOT NULL AND @Impacto NOT IN ('BAJO','MEDIO','ALTO')
        THROW 54102, 'Impacto invalido.', 1;

    IF @AmbientePrevisto IS NOT NULL
       AND @AmbientePrevisto NOT IN ('DESARROLLO','PRUEBAS','PRODUCCION')
        THROW 54103, 'Ambiente invalido.', 1;

    IF @HorasEstimadas < 0 OR @CostoEstimado < 0
        THROW 54104, 'Estimaciones invalidas.', 1;

    IF @EstadoPlan = 'LISTO' AND
    (
        @Impacto IS NULL
        OR LEN(LTRIM(RTRIM(ISNULL(@Riesgos,N'')))) < 10
        OR LEN(LTRIM(RTRIM(ISNULL(@PlanRollout,N'')))) < 10
        OR LEN(LTRIM(RTRIM(ISNULL(@PlanBackout,N'')))) < 10
        OR LEN(LTRIM(RTRIM(ISNULL(@PlanPruebas,N'')))) < 10
        OR LEN(LTRIM(RTRIM(ISNULL(@CriteriosAceptacion,N'')))) < 10
    )
        THROW 54105, 'La planificacion esta incompleta.', 1;

    DECLARE
        @Ronda INT,
        @Estado VARCHAR(25),
        @RevisionActual INT,
        @RevisionNueva INT,
        @Antes NVARCHAR(MAX),
        @Despues NVARCHAR(MAX),
        @Accion VARCHAR(10);

    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS
        (
            SELECT 1
            FROM dbo.ComiteMiembro c
            INNER JOIN dbo.Usuario u
                ON u.IdUsuario = c.IdUsuario
            INNER JOIN dbo.Rol r
                ON r.IdRol = u.IdRol
            WHERE c.IdUsuario = @IdUsuario
              AND c.Activo = 1
              AND u.Activo = 1
              AND r.Codigo = 'COMITE'
        )
            THROW 54106, 'Usuario no autorizado.', 1;

        -- Bloqueo transaccional de la solicitud:
        -- serializa los guardados de todos los integrantes.
        SELECT
            @Ronda = CONVERT(INT, s.Ronda),
            @Estado = e.Codigo
        FROM dbo.SolicitudCambio s WITH (UPDLOCK, HOLDLOCK)
        INNER JOIN dbo.Estado e
            ON e.IdEstado = s.IdEstado
        WHERE s.IdSolicitud = @IdSolicitud;

        IF @Ronda IS NULL
            THROW 54107, 'Solicitud no encontrada.', 1;

        IF @Estado <> 'EN_COMITE'
            THROW 54108, 'La solicitud ya no admite planificacion.', 1;

        IF EXISTS
        (
            SELECT 1
            FROM dbo.VotoComite
            WHERE IdSolicitud = @IdSolicitud
              AND Ronda = @Ronda
        )
        OR EXISTS
        (
            SELECT 1
            FROM dbo.DecisionComite
            WHERE IdSolicitud = @IdSolicitud
              AND Ronda = @Ronda
        )
            THROW 54109, 'La votacion ya comenzo.', 1;

        SELECT @RevisionActual = Revision
        FROM dbo.PlanificacionComite WITH (UPDLOCK, HOLDLOCK)
        WHERE IdSolicitud = @IdSolicitud
          AND Ronda = @Ronda;

        SET @RevisionActual = ISNULL(@RevisionActual, 0);

        -- Impide sobrescribir una edicion mas reciente.
        IF @RevisionActual <> @RevisionEsperada
            THROW 54111,
                'Otro integrante modifico la planificacion. Recarga antes de guardar.',
                1;

        SELECT @Antes =
        (
            SELECT
                EstadoPlan, Impacto, Riesgos,
                ServiciosAfectados, Dependencias,
                HorasEstimadas, CostoEstimado,
                AmbientePrevisto, BdAfectada,
                PlanRollout, PlanBackout,
                PlanPruebas, CriteriosAceptacion,
                Revision, IdUsuarioEditor,
                FechaActualizacion
            FROM dbo.PlanificacionComite
            WHERE IdSolicitud = @IdSolicitud
              AND Ronda = @Ronda
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
        );

        SET @RevisionNueva = @RevisionActual + 1;

        SET @Accion = CASE
            WHEN @RevisionActual = 0 THEN 'CREACION'
            ELSE 'EDICION'
        END;

        IF @RevisionActual = 0
        BEGIN
            INSERT dbo.PlanificacionComite
            (
                IdSolicitud, Ronda, EstadoPlan,
                Impacto, Riesgos, ServiciosAfectados,
                Dependencias, HorasEstimadas,
                CostoEstimado, AmbientePrevisto,
                BdAfectada, PlanRollout, PlanBackout,
                PlanPruebas, CriteriosAceptacion,
                Revision, IdUsuarioEditor
            )
            VALUES
            (
                @IdSolicitud, @Ronda, @EstadoPlan,
                @Impacto, @Riesgos, @ServiciosAfectados,
                @Dependencias, @HorasEstimadas,
                @CostoEstimado, @AmbientePrevisto,
                @BdAfectada, @PlanRollout, @PlanBackout,
                @PlanPruebas, @CriteriosAceptacion,
                @RevisionNueva, @IdUsuario
            );
        END
        ELSE
        BEGIN
            UPDATE dbo.PlanificacionComite
            SET
                EstadoPlan = @EstadoPlan,
                Impacto = @Impacto,
                Riesgos = @Riesgos,
                ServiciosAfectados = @ServiciosAfectados,
                Dependencias = @Dependencias,
                HorasEstimadas = @HorasEstimadas,
                CostoEstimado = @CostoEstimado,
                AmbientePrevisto = @AmbientePrevisto,
                BdAfectada = @BdAfectada,
                PlanRollout = @PlanRollout,
                PlanBackout = @PlanBackout,
                PlanPruebas = @PlanPruebas,
                CriteriosAceptacion = @CriteriosAceptacion,
                Revision = @RevisionNueva,
                IdUsuarioEditor = @IdUsuario,
                FechaActualizacion = SYSDATETIME()
            WHERE IdSolicitud = @IdSolicitud
              AND Ronda = @Ronda;
        END;

        SELECT @Despues =
        (
            SELECT
                EstadoPlan, Impacto, Riesgos,
                ServiciosAfectados, Dependencias,
                HorasEstimadas, CostoEstimado,
                AmbientePrevisto, BdAfectada,
                PlanRollout, PlanBackout,
                PlanPruebas, CriteriosAceptacion,
                Revision, IdUsuarioEditor,
                FechaActualizacion
            FROM dbo.PlanificacionComite
            WHERE IdSolicitud = @IdSolicitud
              AND Ronda = @Ronda
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
        );

        INSERT dbo.AuditoriaPlanificacionComite
        (
            IdSolicitud, Ronda, IdUsuarioEditor,
            Accion, DatosAntes, DatosDespues
        )
        VALUES
        (
            @IdSolicitud, @Ronda, @IdUsuario,
            @Accion, @Antes, @Despues
        );

        COMMIT TRANSACTION;

        SELECT
            @RevisionNueva AS revision,
            @EstadoPlan AS estadoPlan;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH;
END;
GO

PRINT 'Control de concurrencia instalado.';
GO