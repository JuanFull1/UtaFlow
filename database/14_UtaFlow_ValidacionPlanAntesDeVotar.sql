
USE [UtaFlow_PR9];
GO

SET NOCOUNT ON;
GO

IF DB_NAME() <> N'UtaFlow_PR9'
    THROW 54140,
        'Esta migracion solo se permite en UtaFlow_PR9.', 1;
GO

IF OBJECT_ID(N'dbo.VotoComite', N'U') IS NULL
   OR OBJECT_ID(N'dbo.PlanificacionComite', N'U') IS NULL
   OR OBJECT_ID(N'dbo.SolicitudCambio', N'U') IS NULL
BEGIN
    THROW 54141,
        'Faltan las tablas necesarias para validar la votacion.', 1;
END;
GO

-- =====================================================
-- VALIDACION DE LA ETAPA DE APROBACION
--
-- Solo se permiten votos nuevos cuando:
-- 1. La solicitud esta EN_COMITE.
-- 2. El voto corresponde a la ronda actual.
-- 3. La planificacion de esa ronda esta LISTO.
--
-- No modifica votos ni decisiones ya registrados.
-- =====================================================

CREATE OR ALTER TRIGGER dbo.TR_VotoComite_PlanificacionLista
ON dbo.VotoComite
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS
    (
        SELECT 1
        FROM inserted i

        LEFT JOIN dbo.SolicitudCambio s
            WITH (UPDLOCK, HOLDLOCK)
            ON s.IdSolicitud = i.IdSolicitud

        LEFT JOIN dbo.Estado e
            ON e.IdEstado = s.IdEstado

        LEFT JOIN dbo.PlanificacionComite p
            ON p.IdSolicitud = i.IdSolicitud
           AND p.Ronda = i.Ronda

        WHERE
            s.IdSolicitud IS NULL

            OR e.Codigo IS NULL
            OR e.Codigo <> 'EN_COMITE'

            OR s.Ronda <> i.Ronda

            OR p.EstadoPlan IS NULL
            OR p.EstadoPlan <> 'LISTO'
    )
    BEGIN
        THROW 51010,
            'La planificacion debe estar lista antes de registrar votos.',
            1;
    END;
END;
GO

PRINT 'Validacion PLANIFICACION -> APROBACION instalada.';
GO
