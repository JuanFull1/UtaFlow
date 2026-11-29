
/*
============================================================
UTAFLOW - SQL 08
IDENTIFICACION Y CONTROL DE REVISIONES DOCUMENTALES

Formato:
XXX-YYY-Z-RL-NNN

Ejemplo:
UTF-001-D-0-001

XXX = Organizacion
YYY = Proyecto
Z   = Tipo de documento
RL  = Nivel de revision
NNN = Atributo consecutivo del documento

REQUISITO:
Ejecutar previamente los scripts SQL 01 al 07.

IMPORTANTE:
Este script NO modifica CodigoSeguimiento ni el codigo RFC
de las solicitudes existentes.
============================================================
*/

USE UtaFlow;
GO

SET NOCOUNT ON;
GO

-- =========================================================
-- 1. COMPROBAR ESTRUCTURA EXISTENTE
-- =========================================================

IF OBJECT_ID(N'dbo.SolicitudCambio', N'U') IS NULL
BEGIN
    THROW 51000,
        'Falta dbo.SolicitudCambio. Ejecute primero los SQL anteriores.',
        1;
END;
GO

IF OBJECT_ID(N'dbo.Usuario', N'U') IS NULL
BEGIN
    THROW 51001,
        'Falta dbo.Usuario. Ejecute primero los SQL anteriores.',
        1;
END;
GO

-- =========================================================
-- 2. CATALOGO DE TIPOS DOCUMENTALES
-- =========================================================

IF OBJECT_ID(N'dbo.TipoDocumento', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.TipoDocumento
    (
        Codigo CHAR(1) NOT NULL,

        Nombre NVARCHAR(100) NOT NULL,

        Descripcion NVARCHAR(250) NULL,

        Activo BIT NOT NULL
            CONSTRAINT DF_TipoDocumento_Activo
            DEFAULT (1),

        CONSTRAINT PK_TipoDocumento
            PRIMARY KEY (Codigo),

        CONSTRAINT CK_TipoDocumento_Codigo
            CHECK (
                Codigo COLLATE Latin1_General_100_BIN2
                IN ('P','R','D','S','T','U','I','M')
            )
    );
END;
GO

-- Cargar los ocho tipos indicados en la Unidad 3.1.

INSERT INTO dbo.TipoDocumento
(
    Codigo,
    Nombre,
    Descripcion
)
SELECT
    datos.Codigo,
    datos.Nombre,
    datos.Descripcion
FROM
(
    VALUES
    (
        'P',
        N'Plan',
        N'Documento de planificacion'
    ),
    (
        'R',
        N'Especificacion de requisitos',
        N'Documento con los requisitos del software'
    ),
    (
        'D',
        N'Documento de diseno',
        N'Documento de arquitectura y diseno tecnico'
    ),
    (
        'S',
        N'Listado fuente',
        N'Referencia a codigo fuente del software'
    ),
    (
        'T',
        N'Documentacion de pruebas',
        N'Evidencias, casos y resultados de pruebas'
    ),
    (
        'U',
        N'Manual del usuario',
        N'Instrucciones para utilizar el sistema'
    ),
    (
        'I',
        N'Guia de instalacion',
        N'Instrucciones para instalar y configurar'
    ),
    (
        'M',
        N'Manual de mantenimiento',
        N'Procedimientos de mantenimiento del software'
    )
) AS datos(Codigo, Nombre, Descripcion)
WHERE NOT EXISTS
(
    SELECT 1
    FROM dbo.TipoDocumento t
    WHERE t.Codigo = datos.Codigo
);
GO

-- =========================================================
-- 3. PROYECTOS DOCUMENTALES
-- =========================================================

IF OBJECT_ID(N'dbo.ProyectoDocumental', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ProyectoDocumental
    (
        IdProyectoDocumental INT IDENTITY(1,1)
            NOT NULL,

        CodigoEmpresa CHAR(3) NOT NULL,

        CodigoProyecto CHAR(3) NOT NULL,

        NombreProyecto NVARCHAR(150) NOT NULL,

        Descripcion NVARCHAR(500) NULL,

        Activo BIT NOT NULL
            CONSTRAINT DF_ProyectoDocumental_Activo
            DEFAULT (1),

        FechaRegistro DATETIME2(0) NOT NULL
            CONSTRAINT DF_ProyectoDocumental_Fecha
            DEFAULT SYSUTCDATETIME(),

        CONSTRAINT PK_ProyectoDocumental
            PRIMARY KEY (IdProyectoDocumental),

        CONSTRAINT UQ_ProyectoDocumental_Codigos
            UNIQUE (CodigoEmpresa, CodigoProyecto),

        CONSTRAINT CK_ProyectoDocumental_Empresa
            CHECK (
                CodigoEmpresa COLLATE Latin1_General_100_BIN2
                LIKE '[A-Z][A-Z][A-Z]'
            ),

        CONSTRAINT CK_ProyectoDocumental_Proyecto
            CHECK (
                CodigoProyecto COLLATE Latin1_General_100_BIN2
                LIKE '[0-9][0-9][0-9]'
            ),

        CONSTRAINT CK_ProyectoDocumental_Nombre
            CHECK (
                LEN(LTRIM(RTRIM(NombreProyecto))) > 0
            )
    );
END;
GO

-- =========================================================
-- 4. DOCUMENTOS CONTROLADOS
-- =========================================================

IF OBJECT_ID(N'dbo.DocumentoControlado', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DocumentoControlado
    (
        IdDocumento INT IDENTITY(1,1) NOT NULL,

        IdProyectoDocumental INT NOT NULL,

        -- Vinculo opcional a una solicitud de cambio.
        IdSolicitud INT NULL,

        CodigoTipoDocumento CHAR(1) NOT NULL,

        -- Atributo consecutivo: 001, 002, 003...
        Atributo CHAR(3) NOT NULL,

        Titulo NVARCHAR(200) NOT NULL,

        Descripcion NVARCHAR(1000) NULL,

        FechaDocumento DATE NOT NULL
            CONSTRAINT DF_DocumentoControlado_FechaDoc
            DEFAULT CONVERT(DATE, SYSDATETIME()),

        FechaRegistro DATETIME2(0) NOT NULL
            CONSTRAINT DF_DocumentoControlado_Fecha
            DEFAULT SYSUTCDATETIME(),

        Activo BIT NOT NULL
            CONSTRAINT DF_DocumentoControlado_Activo
            DEFAULT (1),

        CONSTRAINT PK_DocumentoControlado
            PRIMARY KEY (IdDocumento),

        CONSTRAINT FK_DocumentoControlado_Proyecto
            FOREIGN KEY (IdProyectoDocumental)
            REFERENCES dbo.ProyectoDocumental(
                IdProyectoDocumental
            ),

        CONSTRAINT FK_DocumentoControlado_Solicitud
            FOREIGN KEY (IdSolicitud)
            REFERENCES dbo.SolicitudCambio(IdSolicitud),

        CONSTRAINT FK_DocumentoControlado_Tipo
            FOREIGN KEY (CodigoTipoDocumento)
            REFERENCES dbo.TipoDocumento(Codigo),

        -- Impide que dos documentos del mismo proyecto
        -- y tipo reciban el mismo atributo.
        CONSTRAINT UQ_DocumentoControlado_Atributo
            UNIQUE
            (
                IdProyectoDocumental,
                CodigoTipoDocumento,
                Atributo
            ),

        CONSTRAINT CK_DocumentoControlado_Atributo
            CHECK (
                Atributo COLLATE Latin1_General_100_BIN2
                LIKE '[0-9][0-9][0-9]'
                AND Atributo <> '000'
            ),

        CONSTRAINT CK_DocumentoControlado_Titulo
            CHECK (
                LEN(LTRIM(RTRIM(Titulo))) > 0
            )
    );
END;
GO

-- =========================================================
-- 5. REVISIONES DE LOS DOCUMENTOS
-- =========================================================

IF OBJECT_ID(N'dbo.DocumentoRevision', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DocumentoRevision
    (
        IdRevision INT IDENTITY(1,1) NOT NULL,

        IdDocumento INT NOT NULL,

        -- 0 = original, 1 = primera revision, etc.
        NivelRevision INT NOT NULL,

        DescripcionRevision NVARCHAR(1000) NOT NULL,

        -- Responsable opcional.
        IdUsuarioResponsable INT NULL,

        FechaRegistro DATETIME2(0) NOT NULL
            CONSTRAINT DF_DocumentoRevision_Fecha
            DEFAULT SYSUTCDATETIME(),

        -- Reservado para una futura integracion de archivos.
        -- No representa todavia una subida de archivo.
        NombreArchivo NVARCHAR(255) NULL,

        CONSTRAINT PK_DocumentoRevision
            PRIMARY KEY (IdRevision),

        CONSTRAINT FK_DocumentoRevision_Documento
            FOREIGN KEY (IdDocumento)
            REFERENCES dbo.DocumentoControlado(IdDocumento),

        CONSTRAINT FK_DocumentoRevision_Usuario
            FOREIGN KEY (IdUsuarioResponsable)
            REFERENCES dbo.Usuario(IdUsuario),

        CONSTRAINT UQ_DocumentoRevision_Nivel
            UNIQUE (IdDocumento, NivelRevision),

        CONSTRAINT CK_DocumentoRevision_Nivel
            CHECK (NivelRevision >= 0),

        CONSTRAINT CK_DocumentoRevision_Descripcion
            CHECK (
                LEN(LTRIM(RTRIM(DescripcionRevision))) > 0
            )
    );
END;
GO

-- =========================================================
-- 6. INDICE PARA DOCUMENTOS ASOCIADOS A SOLICITUDES
-- =========================================================

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(
        N'dbo.DocumentoControlado'
    )
    AND name = N'IX_DocumentoControlado_Solicitud'
)
BEGIN
    CREATE INDEX IX_DocumentoControlado_Solicitud
    ON dbo.DocumentoControlado(IdSolicitud)
    WHERE IdSolicitud IS NOT NULL;
END;
GO

-- =========================================================
-- 7. VISTA CON EL CODIGO DOCUMENTAL COMPLETO
-- =========================================================

CREATE OR ALTER VIEW dbo.vw_DocumentosControlados
AS
SELECT
    d.IdDocumento,
    r.IdRevision,

    p.IdProyectoDocumental,

    RTRIM(p.CodigoEmpresa) AS CodigoEmpresa,
    RTRIM(p.CodigoProyecto) AS CodigoProyecto,

    p.NombreProyecto,

    d.IdSolicitud,

    RTRIM(t.Codigo) AS CodigoTipoDocumento,
    t.Nombre AS TipoDocumento,

    d.Titulo,
    d.Descripcion,

    RTRIM(d.Atributo) AS Atributo,

    r.NivelRevision,

    CAST(
        RTRIM(p.CodigoEmpresa)
        + '-'
        + RTRIM(p.CodigoProyecto)
        + '-'
        + RTRIM(t.Codigo)
        + '-'
        + CONVERT(VARCHAR(11), r.NivelRevision)
        + '-'
        + RTRIM(d.Atributo)
        AS VARCHAR(60)
    ) AS CodigoDocumento,

    d.FechaDocumento,
    d.FechaRegistro AS FechaCreacionDocumento,

    r.FechaRegistro AS FechaRevision,
    r.DescripcionRevision,
    r.IdUsuarioResponsable,
    r.NombreArchivo,

    d.Activo AS DocumentoActivo

FROM dbo.DocumentoControlado d

INNER JOIN dbo.ProyectoDocumental p
    ON p.IdProyectoDocumental = d.IdProyectoDocumental

INNER JOIN dbo.TipoDocumento t
    ON t.Codigo = d.CodigoTipoDocumento

INNER JOIN dbo.DocumentoRevision r
    ON r.IdDocumento = d.IdDocumento;
GO

-- =========================================================
-- 8. PROTEGER LOS IDENTIFICADORES DEL PROYECTO
-- =========================================================

CREATE OR ALTER TRIGGER
dbo.trg_ProyectoDocumental_CodigosInmutables
ON dbo.ProyectoDocumental
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS
    (
        SELECT 1
        FROM inserted i
        INNER JOIN deleted d
            ON i.IdProyectoDocumental =
               d.IdProyectoDocumental
        WHERE
            i.CodigoEmpresa <> d.CodigoEmpresa
            OR i.CodigoProyecto <> d.CodigoProyecto
    )
    BEGIN
        THROW 51002,
            'No se pueden modificar los codigos del proyecto.',
            1;
    END;
END;
GO

-- =========================================================
-- 9. PROTEGER LA IDENTIDAD DE LOS DOCUMENTOS
-- =========================================================

CREATE OR ALTER TRIGGER
dbo.trg_DocumentoControlado_IdentidadInmutable
ON dbo.DocumentoControlado
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS
    (
        SELECT 1
        FROM inserted i
        INNER JOIN deleted d
            ON i.IdDocumento = d.IdDocumento
        WHERE
            i.IdProyectoDocumental <>
                d.IdProyectoDocumental
            OR i.CodigoTipoDocumento <>
                d.CodigoTipoDocumento
            OR i.Atributo <> d.Atributo
    )
    BEGIN
        THROW 51003,
            'El identificador documental no se puede cambiar.',
            1;
    END;
END;
GO

-- =========================================================
-- 10. PROTEGER EL HISTORIAL DE REVISIONES
-- =========================================================

CREATE OR ALTER TRIGGER
dbo.trg_DocumentoRevision_HistorialInmutable
ON dbo.DocumentoRevision
AFTER UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;

    THROW 51004,
        'Las revisiones no pueden editarse ni eliminarse. Registre una nueva revision.',
        1;
END;
GO

-- =========================================================
-- 11. REGISTRAR UN PROYECTO DOCUMENTAL
-- =========================================================

CREATE OR ALTER PROCEDURE
dbo.sp_RegistrarProyectoDocumental

    @CodigoEmpresa CHAR(3),

    @CodigoProyecto CHAR(3),

    @NombreProyecto NVARCHAR(150),

    @IdProyectoDocumental INT OUTPUT

AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @CodigoEmpresa IS NULL
       OR @CodigoEmpresa COLLATE Latin1_General_100_BIN2
          NOT LIKE '[A-Z][A-Z][A-Z]'
    BEGIN
        THROW 51005,
            'El codigo de empresa debe tener tres letras mayusculas.',
            1;
    END;

    IF @CodigoProyecto IS NULL
       OR @CodigoProyecto COLLATE Latin1_General_100_BIN2
          NOT LIKE '[0-9][0-9][0-9]'
    BEGIN
        THROW 51006,
            'El codigo del proyecto debe tener tres digitos.',
            1;
    END;

    IF NULLIF(LTRIM(RTRIM(@NombreProyecto)), N'')
       IS NULL
    BEGIN
        THROW 51007,
            'Debe ingresar el nombre del proyecto.',
            1;
    END;

    BEGIN TRY
        BEGIN TRANSACTION;

        SELECT
            @IdProyectoDocumental = IdProyectoDocumental
        FROM dbo.ProyectoDocumental
            WITH (UPDLOCK, HOLDLOCK)
        WHERE CodigoEmpresa = @CodigoEmpresa
          AND CodigoProyecto = @CodigoProyecto;

        IF @IdProyectoDocumental IS NULL
        BEGIN
            INSERT INTO dbo.ProyectoDocumental
            (
                CodigoEmpresa,
                CodigoProyecto,
                NombreProyecto
            )
            VALUES
            (
                @CodigoEmpresa,
                @CodigoProyecto,
                LTRIM(RTRIM(@NombreProyecto))
            );

            SET @IdProyectoDocumental =
                CONVERT(INT, SCOPE_IDENTITY());
        END;

        COMMIT TRANSACTION;

        SELECT
            IdProyectoDocumental,
            CodigoEmpresa,
            CodigoProyecto,
            NombreProyecto,
            Activo
        FROM dbo.ProyectoDocumental
        WHERE IdProyectoDocumental = @IdProyectoDocumental;

    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH;
END;
GO

-- =========================================================
-- 12. CREAR DOCUMENTO CON REVISION ORIGINAL
-- =========================================================

CREATE OR ALTER PROCEDURE
dbo.sp_CrearDocumentoControlado

    @IdProyectoDocumental INT,

    @CodigoTipoDocumento CHAR(1),

    @Titulo NVARCHAR(200),

    @Descripcion NVARCHAR(1000) = NULL,

    @IdSolicitud INT = NULL,

    @IdUsuarioResponsable INT = NULL,

    @IdDocumento INT OUTPUT

AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @NumeroSiguiente INT;
    DECLARE @Atributo CHAR(3);
    DECLARE @ResultadoBloqueo INT;
    DECLARE @Recurso NVARCHAR(255);

    IF NULLIF(LTRIM(RTRIM(@Titulo)), N'') IS NULL
    BEGIN
        THROW 51008,
            'El documento necesita un titulo.',
            1;
    END;

    BEGIN TRY
        SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
        BEGIN TRANSACTION;

        -- Bloquear la numeracion de este proyecto y tipo.
        SET @Recurso =
            N'UtaFlow.Documento.'
            + CONVERT(NVARCHAR(20), @IdProyectoDocumental)
            + N'.'
            + RTRIM(@CodigoTipoDocumento);

        EXEC @ResultadoBloqueo = sys.sp_getapplock
            @Resource = @Recurso,
            @LockMode = 'Exclusive',
            @LockOwner = 'Transaction',
            @LockTimeout = 10000;

        IF @ResultadoBloqueo < 0
        BEGIN
            THROW 51009,
                'No se pudo reservar la numeracion documental.',
                1;
        END;

        IF NOT EXISTS
        (
            SELECT 1
            FROM dbo.ProyectoDocumental
            WHERE IdProyectoDocumental = @IdProyectoDocumental
              AND Activo = 1
        )
        BEGIN
            THROW 51010,
                'El proyecto no existe o esta inactivo.',
                1;
        END;

        IF NOT EXISTS
        (
            SELECT 1
            FROM dbo.TipoDocumento
            WHERE Codigo = @CodigoTipoDocumento
              AND Activo = 1
        )
        BEGIN
            THROW 51011,
                'El tipo de documento no esta disponible.',
                1;
        END;

        IF @IdSolicitud IS NOT NULL
           AND NOT EXISTS
           (
               SELECT 1
               FROM dbo.SolicitudCambio
               WHERE IdSolicitud = @IdSolicitud
           )
        BEGIN
            THROW 51012,
                'La solicitud relacionada no existe.',
                1;
        END;

        -- Buscar el siguiente atributo por proyecto y tipo.
        SELECT
            @NumeroSiguiente =
                ISNULL(MAX(CONVERT(INT, Atributo)), 0) + 1
        FROM dbo.DocumentoControlado
            WITH (UPDLOCK, HOLDLOCK)
        WHERE IdProyectoDocumental = @IdProyectoDocumental
          AND CodigoTipoDocumento = @CodigoTipoDocumento;

        IF @NumeroSiguiente > 999
        BEGIN
            THROW 51013,
                'Se alcanzo el limite de 999 documentos para este proyecto y tipo.',
                1;
        END;

        SET @Atributo =
            RIGHT(
                '000' + CONVERT(VARCHAR(3), @NumeroSiguiente),
                3
            );

        INSERT INTO dbo.DocumentoControlado
        (
            IdProyectoDocumental,
            IdSolicitud,
            CodigoTipoDocumento,
            Atributo,
            Titulo,
            Descripcion
        )
        VALUES
        (
            @IdProyectoDocumental,
            @IdSolicitud,
            @CodigoTipoDocumento,
            @Atributo,
            LTRIM(RTRIM(@Titulo)),
            @Descripcion
        );

        SET @IdDocumento =
            CONVERT(INT, SCOPE_IDENTITY());

        -- Toda creacion empieza en revision 0.
        INSERT INTO dbo.DocumentoRevision
        (
            IdDocumento,
            NivelRevision,
            DescripcionRevision,
            IdUsuarioResponsable
        )
        VALUES
        (
            @IdDocumento,
            0,
            N'Version original del documento.',
            @IdUsuarioResponsable
        );

        COMMIT TRANSACTION;

        SELECT *
        FROM dbo.vw_DocumentosControlados
        WHERE IdDocumento = @IdDocumento
          AND NivelRevision = 0;

    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH;
END;
GO

-- =========================================================
-- 13. REGISTRAR UNA NUEVA REVISION
-- =========================================================

CREATE OR ALTER PROCEDURE
dbo.sp_RegistrarRevisionDocumento

    @IdDocumento INT,

    @DescripcionRevision NVARCHAR(1000),

    @IdUsuarioResponsable INT = NULL,

    @IdRevision INT OUTPUT

AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @NivelSiguiente INT;
    DECLARE @ResultadoBloqueo INT;
    DECLARE @Recurso NVARCHAR(255);

    IF NULLIF(
        LTRIM(RTRIM(@DescripcionRevision)),
        N''
    ) IS NULL
    BEGIN
        THROW 51014,
            'Debe describir los cambios de la revision.',
            1;
    END;

    BEGIN TRY
        SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
        BEGIN TRANSACTION;

        SET @Recurso =
            N'UtaFlow.Revision.'
            + CONVERT(NVARCHAR(20), @IdDocumento);

        EXEC @ResultadoBloqueo = sys.sp_getapplock
            @Resource = @Recurso,
            @LockMode = 'Exclusive',
            @LockOwner = 'Transaction',
            @LockTimeout = 10000;

        IF @ResultadoBloqueo < 0
        BEGIN
            THROW 51015,
                'No se pudo reservar la siguiente revision.',
                1;
        END;

        IF NOT EXISTS
        (
            SELECT 1
            FROM dbo.DocumentoControlado
            WHERE IdDocumento = @IdDocumento
              AND Activo = 1
        )
        BEGIN
            THROW 51016,
                'El documento no existe o esta inactivo.',
                1;
        END;

        SELECT
            @NivelSiguiente =
                ISNULL(MAX(NivelRevision), -1) + 1
        FROM dbo.DocumentoRevision
            WITH (UPDLOCK, HOLDLOCK)
        WHERE IdDocumento = @IdDocumento;

        INSERT INTO dbo.DocumentoRevision
        (
            IdDocumento,
            NivelRevision,
            DescripcionRevision,
            IdUsuarioResponsable
        )
        VALUES
        (
            @IdDocumento,
            @NivelSiguiente,
            LTRIM(RTRIM(@DescripcionRevision)),
            @IdUsuarioResponsable
        );

        SET @IdRevision =
            CONVERT(INT, SCOPE_IDENTITY());

        COMMIT TRANSACTION;

        SELECT *
        FROM dbo.vw_DocumentosControlados
        WHERE IdRevision = @IdRevision;

    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH;
END;
GO

-- =========================================================
-- 14. COMPROBACION FINAL DE LA MIGRACION
-- =========================================================

PRINT 'SQL 08 - Objetos documentales preparados.';

SELECT
    Codigo,
    Nombre,
    Activo
FROM dbo.TipoDocumento
ORDER BY Codigo;

SELECT
    name AS Tabla
FROM sys.tables
WHERE name IN
(
    'TipoDocumento',
    'ProyectoDocumental',
    'DocumentoControlado',
    'DocumentoRevision'
)
ORDER BY name;
GO
