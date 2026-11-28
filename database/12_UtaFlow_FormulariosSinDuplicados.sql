/*
   UtaFlow - 12: Formularios sin duplicados
   - El experto PROPONE el tipo ITIL; el comité lo define (ya no se escribe en
     SolicitudCambio desde el anÃ¡lisis).
   - Componentes técnicos y campos de pruebas/riesgos quedan en AnalisisTecnico.
   Requiere 01 a 11. Idempotente. Usar sqlcmd -I.
   ============================================================================ */
USE UtaFlow;
GO
SET NOCOUNT ON;
GO

IF COL_LENGTH('dbo.AnalisisTecnico', 'TipoCambioPropuesto') IS NULL
    ALTER TABLE dbo.AnalisisTecnico ADD TipoCambioPropuesto VARCHAR(20) NULL;
GO
IF COL_LENGTH('dbo.AnalisisTecnico', 'JustificacionTipo') IS NULL
    ALTER TABLE dbo.AnalisisTecnico ADD JustificacionTipo NVARCHAR(1000) NULL;
GO
IF COL_LENGTH('dbo.AnalisisTecnico', 'ComponentesTecnicos') IS NULL
    ALTER TABLE dbo.AnalisisTecnico ADD ComponentesTecnicos NVARCHAR(600) NULL;
GO
IF COL_LENGTH('dbo.AnalisisTecnico', 'Riesgos') IS NULL
    ALTER TABLE dbo.AnalisisTecnico ADD Riesgos NVARCHAR(MAX) NULL;
GO
IF COL_LENGTH('dbo.AnalisisTecnico', 'PlanPruebas') IS NULL
    ALTER TABLE dbo.AnalisisTecnico ADD PlanPruebas NVARCHAR(MAX) NULL;
GO
IF COL_LENGTH('dbo.AnalisisTecnico', 'CriteriosAceptacion') IS NULL
    ALTER TABLE dbo.AnalisisTecnico ADD CriteriosAceptacion NVARCHAR(MAX) NULL;
GO

CREATE OR ALTER PROCEDURE dbo.sp_GuardarAnalisis
    @IdSolicitud INT,
    @IdAnalista INT,
    @ComponentesTecnicos NVARCHAR(600) = NULL,
    @EspecificacionTecnica NVARCHAR(MAX) = NULL,
    @CodigoTipoCambio VARCHAR(20) = NULL,       -- propuesta del experto (EST/NOR/EME)
    @JustificacionTipo NVARCHAR(1000) = NULL,
    @IdImpacto TINYINT = NULL,
    @Riesgos NVARCHAR(MAX) = NULL,
    @BdAfectada BIT = 0,
    @PlanRollout NVARCHAR(MAX) = NULL,          -- plan de implementación
    @PlanPruebas NVARCHAR(MAX) = NULL,
    @CriteriosAceptacion NVARCHAR(MAX) = NULL,
    @PlanBackout NVARCHAR(MAX) = NULL,          -- plan de reversión
    @HorasEstimadas DECIMAL(6,1) = NULL,
    @CostoEstimado DECIMAL(12,2) = NULL,
    @Recomendacion VARCHAR(10) = NULL,
    @Sugerencia NVARCHAR(MAX) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (
        SELECT 1 FROM dbo.Usuario u JOIN dbo.Rol r ON r.IdRol = u.IdRol
        WHERE u.IdUsuario = @IdAnalista AND u.Activo = 1
          AND r.Codigo IN ('EXPERTO', 'COMITE', 'ADMIN')
    )
        THROW 50005, 'El anÃ¡lisis requiere sesión de experto.', 1;

    IF @CodigoTipoCambio IS NOT NULL
       AND @CodigoTipoCambio NOT IN ('EST', 'NOR', 'EME')
        THROW 50008, 'El tipo ITIL propuesto no es vÃ¡lido.', 1;

    BEGIN TRAN;

    IF EXISTS (SELECT 1 FROM dbo.AnalisisTecnico WHERE IdSolicitud = @IdSolicitud)
        UPDATE dbo.AnalisisTecnico SET
            IdAnalista = @IdAnalista,
            FechaAnalisis = CAST(SYSDATETIME() AS DATE),
            ComponentesTecnicos = @ComponentesTecnicos,
            EspecificacionTecnica = @EspecificacionTecnica,
            TipoCambioPropuesto = @CodigoTipoCambio,
            JustificacionTipo = @JustificacionTipo,
            Riesgos = @Riesgos,
            BdAfectada = @BdAfectada,
            PlanRollout = @PlanRollout,
            PlanPruebas = @PlanPruebas,
            CriteriosAceptacion = @CriteriosAceptacion,
            PlanBackout = @PlanBackout,
            HorasEstimadas = @HorasEstimadas,
            Sugerencia = @Sugerencia,
            Recomendacion = @Recomendacion
        WHERE IdSolicitud = @IdSolicitud;
    ELSE
        INSERT dbo.AnalisisTecnico (
            IdSolicitud, IdAnalista, ComponentesTecnicos, EspecificacionTecnica,
            TipoCambioPropuesto, JustificacionTipo, Riesgos, BdAfectada,
            PlanRollout, PlanPruebas, CriteriosAceptacion, PlanBackout,
            HorasEstimadas, Sugerencia, Recomendacion
        )
        VALUES (
            @IdSolicitud, @IdAnalista, @ComponentesTecnicos, @EspecificacionTecnica,
            @CodigoTipoCambio, @JustificacionTipo, @Riesgos, @BdAfectada,
            @PlanRollout, @PlanPruebas, @CriteriosAceptacion, @PlanBackout,
            @HorasEstimadas, @Sugerencia, @Recomendacion
        );

    -- El impacto estimado sÃ­ lo propone el experto; el comité puede corregirlo.
    UPDATE dbo.SolicitudCambio
    SET IdImpacto = COALESCE(@IdImpacto, IdImpacto)
    WHERE IdSolicitud = @IdSolicitud;

    COMMIT;
END;
GO

PRINT 'UtaFlow: formularios sin duplicados aplicados.';
GO
