
USE [UtaFlow_PR9];
GO

SET NOCOUNT ON;
GO

IF DB_NAME() <> N'UtaFlow_PR9'
    THROW 54100, 'Esta migracion solo se permite en UtaFlow_PR9.', 1;
GO

IF OBJECT_ID(N'dbo.PlanificacionComite', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PlanificacionComite
    (
        IdSolicitud INT NOT NULL,
        Ronda INT NOT NULL,
        EstadoPlan VARCHAR(10) NOT NULL
            CONSTRAINT DF_PlanificacionComite_Estado DEFAULT ('BORRADOR'),
        Impacto VARCHAR(10) NULL,
        Riesgos NVARCHAR(2000) NULL,
        ServiciosAfectados NVARCHAR(500) NULL,
        Dependencias NVARCHAR(1500) NULL,
        HorasEstimadas DECIMAL(10,2) NULL,
        CostoEstimado DECIMAL(12,2) NULL,
        AmbientePrevisto VARCHAR(20) NULL,
        BdAfectada BIT NOT NULL
            CONSTRAINT DF_PlanificacionComite_BD DEFAULT (0),
        PlanRollout NVARCHAR(4000) NULL,
        PlanBackout NVARCHAR(4000) NULL,
        PlanPruebas NVARCHAR(4000) NULL,
        CriteriosAceptacion NVARCHAR(2000) NULL,
        IdUsuarioEditor INT NOT NULL,
        FechaActualizacion DATETIME2(0) NOT NULL
            CONSTRAINT DF_PlanificacionComite_Fecha DEFAULT (SYSDATETIME()),

        CONSTRAINT PK_PlanificacionComite
            PRIMARY KEY (IdSolicitud, Ronda),

        CONSTRAINT FK_PlanificacionComite_Solicitud
            FOREIGN KEY (IdSolicitud)
            REFERENCES dbo.SolicitudCambio(IdSolicitud),

        CONSTRAINT FK_PlanificacionComite_Usuario
            FOREIGN KEY (IdUsuarioEditor)
            REFERENCES dbo.Usuario(IdUsuario),

        CONSTRAINT CK_PlanificacionComite_Estado
            CHECK (EstadoPlan IN ('BORRADOR','LISTO')),

        CONSTRAINT CK_PlanificacionComite_Impacto
            CHECK (Impacto IS NULL OR Impacto IN ('BAJO','MEDIO','ALTO')),

        CONSTRAINT CK_PlanificacionComite_Ambiente
            CHECK (
                AmbientePrevisto IS NULL
                OR AmbientePrevisto IN ('DESARROLLO','PRUEBAS','PRODUCCION')
            ),

        CONSTRAINT CK_PlanificacionComite_Horas
            CHECK (HorasEstimadas IS NULL OR HorasEstimadas >= 0),

        CONSTRAINT CK_PlanificacionComite_Costo
            CHECK (CostoEstimado IS NULL OR CostoEstimado >= 0)
    );
END;
GO

IF OBJECT_ID(N'dbo.AuditoriaPlanificacionComite', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AuditoriaPlanificacionComite
    (
        IdAuditoria BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        IdSolicitud INT NOT NULL,
        Ronda INT NOT NULL,
        IdUsuarioEditor INT NOT NULL,
        Fecha DATETIME2(0) NOT NULL
            CONSTRAINT DF_AuditoriaPlanificacion_Fecha DEFAULT (SYSDATETIME()),
        Accion VARCHAR(10) NOT NULL,
        DatosAntes NVARCHAR(MAX) NULL,
        DatosDespues NVARCHAR(MAX) NOT NULL,

        CONSTRAINT FK_AuditoriaPlanificacion_Solicitud
            FOREIGN KEY (IdSolicitud)
            REFERENCES dbo.SolicitudCambio(IdSolicitud),

        CONSTRAINT FK_AuditoriaPlanificacion_Usuario
            FOREIGN KEY (IdUsuarioEditor)
            REFERENCES dbo.Usuario(IdUsuario)
    );

    CREATE INDEX IX_AuditoriaPlanificacion_Solicitud
        ON dbo.AuditoriaPlanificacionComite
        (IdSolicitud, Ronda, IdAuditoria DESC);
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_GuardarPlanificacionComite
    @IdSolicitud INT,
    @IdUsuario INT,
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

    IF @EstadoPlan NOT IN ('BORRADOR', 'LISTO') OR @EstadoPlan IS NULL
        THROW 54101, 'Estado de planificacion invalido.', 1;

    IF @Impacto IS NOT NULL AND @Impacto NOT IN ('BAJO','MEDIO','ALTO')
        THROW 54102, 'Impacto invalido.', 1;

    IF @AmbientePrevisto IS NOT NULL
        AND @AmbientePrevisto NOT IN ('DESARROLLO','PRUEBAS','PRODUCCION')
        THROW 54103, 'Ambiente invalido.', 1;

    IF @HorasEstimadas < 0 OR @CostoEstimado < 0
        THROW 54104, 'Las estimaciones no pueden ser negativas.', 1;

    IF @EstadoPlan = 'LISTO' AND (
        @Impacto IS NULL
        OR LEN(LTRIM(RTRIM(ISNULL(@Riesgos,N'')))) < 10
        OR LEN(LTRIM(RTRIM(ISNULL(@PlanRollout,N'')))) < 10
        OR LEN(LTRIM(RTRIM(ISNULL(@PlanBackout,N'')))) < 10
        OR LEN(LTRIM(RTRIM(ISNULL(@PlanPruebas,N'')))) < 10
        OR LEN(LTRIM(RTRIM(ISNULL(@CriteriosAceptacion,N'')))) < 10
    )
        THROW 54105,
            'Para finalizar completa impacto, riesgos, rollout, backout, pruebas y criterios.',
            1;

    DECLARE
        @Ronda INT,
        @Estado VARCHAR(25),
        @Antes NVARCHAR(MAX),
        @Despues NVARCHAR(MAX),
        @Accion VARCHAR(10);

    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS (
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
            THROW 54106,
                'Solo un integrante activo del comite puede guardar.', 1;

        SELECT
            @Ronda = CONVERT(INT,s.Ronda),
            @Estado = e.Codigo
        FROM dbo.SolicitudCambio s WITH (UPDLOCK, HOLDLOCK)
        INNER JOIN dbo.Estado e
            ON e.IdEstado = s.IdEstado
        WHERE s.IdSolicitud = @IdSolicitud;

        IF @Ronda IS NULL
            THROW 54107, 'Solicitud no encontrada.', 1;

        IF @Estado <> 'EN_COMITE'
            THROW 54108,
                'La planificacion solo se edita mientras la solicitud esta en comite.',
                1;

        IF EXISTS (
            SELECT 1
            FROM dbo.VotoComite
            WHERE IdSolicitud = @IdSolicitud
              AND Ronda = @Ronda
        )
        OR EXISTS (
            SELECT 1
            FROM dbo.DecisionComite
            WHERE IdSolicitud = @IdSolicitud
              AND Ronda = @Ronda
        )
            THROW 54109,
                'La votacion ya inicio. No es posible cambiar la planificacion.',
                1;

        SELECT @Antes = (
            SELECT
                EstadoPlan,
                Impacto,
                Riesgos,
                ServiciosAfectados,
                Dependencias,
                HorasEstimadas,
                CostoEstimado,
                AmbientePrevisto,
                BdAfectada,
                PlanRollout,
                PlanBackout,
                PlanPruebas,
                CriteriosAceptacion,
                IdUsuarioEditor,
                FechaActualizacion
            FROM dbo.PlanificacionComite
            WHERE IdSolicitud = @IdSolicitud
              AND Ronda = @Ronda
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
        );

        SET @Accion = CASE
            WHEN EXISTS (
                SELECT 1
                FROM dbo.PlanificacionComite
                WHERE IdSolicitud = @IdSolicitud
                  AND Ronda = @Ronda
            )
            THEN 'EDICION'
            ELSE 'CREACION'
        END;

        IF @Accion = 'CREACION'
        BEGIN
            INSERT dbo.PlanificacionComite
            (
                IdSolicitud, Ronda, EstadoPlan,
                Impacto, Riesgos, ServiciosAfectados,
                Dependencias, HorasEstimadas,
                CostoEstimado, AmbientePrevisto,
                BdAfectada, PlanRollout, PlanBackout,
                PlanPruebas, CriteriosAceptacion,
                IdUsuarioEditor
            )
            VALUES
            (
                @IdSolicitud, @Ronda, @EstadoPlan,
                @Impacto, @Riesgos, @ServiciosAfectados,
                @Dependencias, @HorasEstimadas,
                @CostoEstimado, @AmbientePrevisto,
                @BdAfectada, @PlanRollout, @PlanBackout,
                @PlanPruebas, @CriteriosAceptacion,
                @IdUsuario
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
                IdUsuarioEditor = @IdUsuario,
                FechaActualizacion = SYSDATETIME()
            WHERE IdSolicitud = @IdSolicitud
              AND Ronda = @Ronda;
        END;

        SELECT @Despues = (
            SELECT
                EstadoPlan,
                Impacto,
                Riesgos,
                ServiciosAfectados,
                Dependencias,
                HorasEstimadas,
                CostoEstimado,
                AmbientePrevisto,
                BdAfectada,
                PlanRollout,
                PlanBackout,
                PlanPruebas,
                CriteriosAceptacion,
                IdUsuarioEditor,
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
            @Ronda AS ronda,
            @EstadoPlan AS estadoPlan;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH;
END;
GO

PRINT 'Planificacion del comite instalada en UtaFlow_PR9.';
GO
