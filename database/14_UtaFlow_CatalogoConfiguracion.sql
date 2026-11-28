/* ============================================================================
   UtaFlow - 14: Proyectos, elementos de configuración e identidad estable
   Requiere scripts 01 a 13. Idempotente; preserva solicitudes existentes.

   Sistema funciona como proyecto gestionado y ModuloSistema como CI/componente.
   El identificador de trabajo es PROYECTO-CI-NNNN; ronda y tipo ITIL se guardan
   como atributos separados y nunca cambian la identidad del cambio.
   ============================================================================ */
USE UtaFlow;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF COL_LENGTH('dbo.Sistema', 'Activo') IS NULL
    ALTER TABLE dbo.Sistema ADD Activo BIT NOT NULL CONSTRAINT DF_Sistema_Activo DEFAULT (1) WITH VALUES;
GO
IF COL_LENGTH('dbo.Sistema', 'RepositorioUrl') IS NULL
    ALTER TABLE dbo.Sistema ADD RepositorioUrl NVARCHAR(300) NULL;
GO
IF COL_LENGTH('dbo.Sistema', 'RamaPrincipal') IS NULL
    ALTER TABLE dbo.Sistema ADD RamaPrincipal NVARCHAR(100) NOT NULL CONSTRAINT DF_Sistema_RamaPrincipal DEFAULT (N'main') WITH VALUES;
GO
IF COL_LENGTH('dbo.Sistema', 'IdResponsable') IS NULL
    ALTER TABLE dbo.Sistema ADD IdResponsable INT NULL REFERENCES dbo.Usuario(IdUsuario);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.Sistema') AND name='UX_Sistema_Codigo')
    CREATE UNIQUE INDEX UX_Sistema_Codigo ON dbo.Sistema(Codigo) WHERE Codigo IS NOT NULL;
GO

IF COL_LENGTH('dbo.ModuloSistema', 'TipoElemento') IS NULL
    ALTER TABLE dbo.ModuloSistema ADD TipoElemento VARCHAR(24) NOT NULL CONSTRAINT DF_ModuloSistema_TipoElemento DEFAULT ('COMPONENTE') WITH VALUES;
GO
IF COL_LENGTH('dbo.ModuloSistema', 'RutaRepositorio') IS NULL
    ALTER TABLE dbo.ModuloSistema ADD RutaRepositorio NVARCHAR(300) NULL;
GO
IF COL_LENGTH('dbo.ModuloSistema', 'VersionActual') IS NULL
    ALTER TABLE dbo.ModuloSistema ADD VersionActual NVARCHAR(50) NULL;
GO
IF COL_LENGTH('dbo.ModuloSistema', 'Ambiente') IS NULL
    ALTER TABLE dbo.ModuloSistema ADD Ambiente VARCHAR(20) NULL;
GO
IF COL_LENGTH('dbo.ModuloSistema', 'Criticidad') IS NULL
    ALTER TABLE dbo.ModuloSistema ADD Criticidad VARCHAR(12) NOT NULL CONSTRAINT DF_ModuloSistema_Criticidad DEFAULT ('MEDIA') WITH VALUES;
GO
IF COL_LENGTH('dbo.ModuloSistema', 'IdResponsable') IS NULL
    ALTER TABLE dbo.ModuloSistema ADD IdResponsable INT NULL REFERENCES dbo.Usuario(IdUsuario);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.ModuloSistema') AND name='UX_ModuloSistema_Codigo')
    CREATE UNIQUE INDEX UX_ModuloSistema_Codigo ON dbo.ModuloSistema(IdSistema,Codigo) WHERE Codigo IS NOT NULL;
GO

IF OBJECT_ID('dbo.RelacionModuloSistema','U') IS NULL
BEGIN
    CREATE TABLE dbo.RelacionModuloSistema
    (
        IdModulo INT NOT NULL REFERENCES dbo.ModuloSistema(IdModulo),
        IdModuloRelacionado INT NOT NULL REFERENCES dbo.ModuloSistema(IdModulo),
        TipoRelacion VARCHAR(24) NOT NULL CHECK (TipoRelacion IN ('DEPENDE_DE','CONTENIDO_EN','INTEGRADO_CON','REEMPLAZA')),
        Detalle NVARCHAR(300) NULL,
        CONSTRAINT PK_RelacionModuloSistema PRIMARY KEY (IdModulo,IdModuloRelacionado,TipoRelacion),
        CONSTRAINT CK_RelacionModuloSistema_NoAuto CHECK (IdModulo<>IdModuloRelacionado)
    );
END;
GO

IF COL_LENGTH('dbo.SolicitudCambio','IdModuloSistema') IS NULL
    ALTER TABLE dbo.SolicitudCambio ADD IdModuloSistema INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name='FK_SolicitudCambio_ModuloSistema')
    ALTER TABLE dbo.SolicitudCambio ADD CONSTRAINT FK_SolicitudCambio_ModuloSistema
        FOREIGN KEY (IdModuloSistema) REFERENCES dbo.ModuloSistema(IdModulo);
GO
IF COL_LENGTH('dbo.SolicitudCambio','Categoria') IS NULL
    ALTER TABLE dbo.SolicitudCambio ADD Categoria NVARCHAR(40) NULL;
GO
IF COL_LENGTH('dbo.SolicitudCambio','TipoCambioConfirmado') IS NULL
    ALTER TABLE dbo.SolicitudCambio ADD TipoCambioConfirmado BIT NOT NULL CONSTRAINT DF_SolicitudCambio_TipoCambioConfirmado DEFAULT (0) WITH VALUES;
GO
IF COL_LENGTH('dbo.CicloCambio','TagRelease') IS NULL
    ALTER TABLE dbo.CicloCambio ADD TagRelease NVARCHAR(80) NULL;
GO

/* La tabla Sistema contiene varios catálogos de ejemplo. Solo EcuaRutas queda
   disponible como proyecto gestionado inicialmente; los demás se conservan y
   podrán activarse/configurarse desde Administración más adelante. */
UPDATE dbo.Sistema SET Activo=CASE WHEN Codigo='ECR' THEN 1 ELSE 0 END;
GO

UPDATE s SET IdModuloSistema=m.IdModulo
FROM dbo.SolicitudCambio s
JOIN dbo.ModuloSistema m ON m.IdSistema=s.IdSistema AND m.Nombre=s.ModuloAfectado
WHERE s.IdModuloSistema IS NULL AND NULLIF(s.ModuloAfectado,N'') IS NOT NULL;
GO

CREATE OR ALTER TRIGGER dbo.trg_SolicitudCambio_MapearCI
ON dbo.SolicitudCambio
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT (UPDATE(IdSistema) OR UPDATE(ModuloAfectado) OR UPDATE(IdModuloSistema)) RETURN;
    UPDATE s SET IdModuloSistema=m.IdModulo
    FROM dbo.SolicitudCambio s
    JOIN inserted i ON i.IdSolicitud=s.IdSolicitud
    LEFT JOIN dbo.ModuloSistema m ON m.IdSistema=i.IdSistema AND m.Nombre=i.ModuloAfectado AND m.Activo=1;
END;
GO

CREATE OR ALTER VIEW dbo.vw_IdentificadorCambio
AS
SELECT
    s.IdSolicitud,
    b.Base,
    b.Base AS Identificador,
    b.Base + '-R' + CAST(s.Ronda AS VARCHAR(3)) + '-' + LEFT(tc.Codigo,3) AS IdentificadorDetalle,
    s.Ronda,
    LEFT(tc.Codigo,3) AS TipoCambioCodigo,
    p.Codigo AS CodigoProyecto,
    COALESCE(ci.Codigo,'GEN') AS CodigoElemento
FROM dbo.SolicitudCambio s
JOIN dbo.Sistema p ON p.IdSistema=s.IdSistema
JOIN dbo.TipoCambio tc ON tc.IdTipoCambio=s.IdTipoCambio
LEFT JOIN dbo.ModuloSistema ci ON ci.IdModulo=s.IdModuloSistema
CROSS APPLY
(
    SELECT COALESCE(p.Codigo,UPPER(LEFT(p.Nombre,3))) + '-' +
           COALESCE(ci.Codigo,'GEN') + '-' +
           CASE WHEN s.IdSolicitud<10000 THEN RIGHT('0000'+CAST(s.IdSolicitud AS VARCHAR(10)),4)
                ELSE CAST(s.IdSolicitud AS VARCHAR(10)) END AS Base
) b;
GO

CREATE OR ALTER VIEW dbo.vw_AuditoriaCambios
AS
SELECT
    s.IdSolicitud,
    i.Base AS CodigoCambio,
    s.CodigoCambio AS CodigoInterno,
    i.CodigoProyecto,
    i.CodigoElemento,
    s.Asunto,
    sis.Nombre AS Sistema,
    ci.Nombre AS ElementoConfiguracion,
    s.ModuloAfectado AS Modulo,
    LEFT(tc.Codigo,3) AS TipoCodigo,
    tc.Nombre AS TipoCambio,
    p.Nombre AS Prioridad,
    CASE s.Urgencia WHEN 1 THEN N'Baja' WHEN 2 THEN N'Media' WHEN 3 THEN N'Alta' ELSE N'No indicada' END AS Urgencia,
    CASE s.IdImpacto WHEN 1 THEN N'Bajo' WHEN 2 THEN N'Medio' WHEN 3 THEN N'Alto' ELSE N'No indicado' END AS Impacto,
    e.Codigo AS EstadoCodigo,
    e.Nombre AS Estado,
    CAST(CASE WHEN e.Codigo='CANCELADA' THEN 1 ELSE 0 END AS BIT) AS Cancelado,
    CAST(CASE WHEN c.ResultadoCierre='EXITOSO' THEN 1 ELSE 0 END AS BIT) AS ExitosoCerrado,
    c.IdImplementador AS IdDesarrollador,
    dev.Nombre AS Desarrollador,
    s.FechaEnvio,
    c.FechaAsignacion,
    c.FechaCierre,
    c.ResultadoCierre
FROM dbo.SolicitudCambio s
JOIN dbo.vw_IdentificadorCambio i ON i.IdSolicitud=s.IdSolicitud
JOIN dbo.Estado e ON e.IdEstado=s.IdEstado
JOIN dbo.Sistema sis ON sis.IdSistema=s.IdSistema
JOIN dbo.TipoCambio tc ON tc.IdTipoCambio=s.IdTipoCambio
JOIN dbo.Prioridad p ON p.IdPrioridad=s.IdPrioridad
LEFT JOIN dbo.ModuloSistema ci ON ci.IdModulo=s.IdModuloSistema
LEFT JOIN dbo.CicloCambio c ON c.IdSolicitud=s.IdSolicitud
LEFT JOIN dbo.Usuario dev ON dev.IdUsuario=c.IdImplementador;
GO

CREATE OR ALTER VIEW dbo.vw_ReporteEstado
AS
SELECT s.IdSolicitud, i.Base AS Identificador, s.Asunto,
       sis.Nombre AS Sistema, s.ModuloAfectado AS Modulo,
       tc.Nombre AS TipoCambio, p.Nombre AS Prioridad,
       CASE s.Urgencia WHEN 1 THEN N'Baja' WHEN 2 THEN N'Media' WHEN 3 THEN N'Alta' ELSE N'No indicada' END AS Urgencia,
       CASE s.IdImpacto WHEN 1 THEN N'Bajo' WHEN 2 THEN N'Medio' WHEN 3 THEN N'Alto' ELSE N'No indicado' END AS Impacto,
       e.Codigo AS EstadoCodigo, e.Nombre AS Estado, s.FechaEnvio,
       (SELECT MAX(h.Fecha) FROM dbo.HistorialEstado h WHERE h.IdSolicitud=s.IdSolicitud) AS UltimoMovimiento,
       (SELECT TOP (1) COALESCE(h.Actor,N'Solicitante') FROM dbo.HistorialEstado h
         WHERE h.IdSolicitud=s.IdSolicitud ORDER BY h.Fecha DESC,h.IdHistorial DESC) AS UltimoActor,
       s.ComponentesAfectados, c.VersionLiberada, c.TagRelease, c.RamaGit,
       c.EnlaceGit, c.PullRequestUrl, c.FechaImplementacion, c.ResultadoCierre, c.FechaCierre
FROM dbo.SolicitudCambio s
JOIN dbo.vw_IdentificadorCambio i ON i.IdSolicitud=s.IdSolicitud
JOIN dbo.Estado e ON e.IdEstado=s.IdEstado
JOIN dbo.Sistema sis ON sis.IdSistema=s.IdSistema
JOIN dbo.TipoCambio tc ON tc.IdTipoCambio=s.IdTipoCambio
JOIN dbo.Prioridad p ON p.IdPrioridad=s.IdPrioridad
LEFT JOIN dbo.CicloCambio c ON c.IdSolicitud=s.IdSolicitud;
GO

CREATE OR ALTER VIEW dbo.vw_TrazabilidadCambio
AS
SELECT
    s.IdSolicitud,
    i.Base AS CodigoCambio,
    s.CodigoCambio AS CodigoInterno,
    i.CodigoProyecto,
    i.CodigoElemento,
    s.Asunto,
    sis.Nombre AS Proyecto,
    ci.Nombre AS ElementoConfiguracion,
    s.ModuloAfectado AS Modulo,
    LEFT(tc.Codigo,3) AS TipoCodigo,
    tc.Nombre AS TipoCambio,
    p.Nombre AS Prioridad,
    CASE s.Urgencia WHEN 1 THEN N'Baja' WHEN 2 THEN N'Media' WHEN 3 THEN N'Alta' ELSE N'No indicada' END AS Urgencia,
    CASE s.IdImpacto WHEN 1 THEN N'Bajo' WHEN 2 THEN N'Medio' WHEN 3 THEN N'Alto' ELSE N'No indicado' END AS Impacto,
    e.Codigo AS EstadoCodigo,
    e.Nombre AS Estado,
    s.FechaEnvio,
    c.FechaAsignacion,
    dev.IdUsuario AS IdDesarrollador,
    dev.Nombre AS Desarrollador,
    c.RamaGit,
    c.RamaEstado,
    c.PullRequestUrl,
    c.TagRelease,
    c.ResultadoCierre,
    c.FechaCierre,
    CAST(CASE WHEN e.Codigo='CANCELADA' THEN 1 ELSE 0 END AS BIT) AS Cancelado,
    (SELECT COUNT(*) FROM dbo.TareaImplementacion t WHERE t.IdSolicitud=s.IdSolicitud) AS TareasTotal,
    (SELECT COUNT(*) FROM dbo.TareaImplementacion t WHERE t.IdSolicitud=s.IdSolicitud AND t.Estado IN ('HECHA','NO_APLICA')) AS TareasCompletas
FROM dbo.SolicitudCambio s
JOIN dbo.vw_IdentificadorCambio i ON i.IdSolicitud=s.IdSolicitud
JOIN dbo.Estado e ON e.IdEstado=s.IdEstado
JOIN dbo.Sistema sis ON sis.IdSistema=s.IdSistema
JOIN dbo.TipoCambio tc ON tc.IdTipoCambio=s.IdTipoCambio
JOIN dbo.Prioridad p ON p.IdPrioridad=s.IdPrioridad
LEFT JOIN dbo.ModuloSistema ci ON ci.IdModulo=s.IdModuloSistema
LEFT JOIN dbo.CicloCambio c ON c.IdSolicitud=s.IdSolicitud
LEFT JOIN dbo.Usuario dev ON dev.IdUsuario=c.IdImplementador;
GO

PRINT 'UtaFlow: catálogo de proyectos/CI, trazabilidad e identificador corto aplicados.';
GO
