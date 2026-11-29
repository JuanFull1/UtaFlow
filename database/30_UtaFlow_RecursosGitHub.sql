SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID('dbo.GitHubRecursoCambio', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.GitHubRecursoCambio
    (
        IdSolicitud INT NOT NULL
            CONSTRAINT PK_GitHubRecursoCambio PRIMARY KEY
            REFERENCES dbo.SolicitudCambio(IdSolicitud),

        IdDesarrollador INT NOT NULL
            REFERENCES dbo.Usuario(IdUsuario),

        GitHubId BIGINT NOT NULL,
        LoginGitHub NVARCHAR(100) NOT NULL,
        Repositorio NVARCHAR(200) NOT NULL,
        CodigoCambio NVARCHAR(30) NOT NULL,

        RamaBase NVARCHAR(150) NOT NULL,
        Rama NVARCHAR(150) NOT NULL,

        ShaBase VARCHAR(40) NULL,
        RamaRegistrada BIT NOT NULL DEFAULT 0,

        NumeroIssue INT NULL,
        IssueIntentado BIT NOT NULL DEFAULT 0,
        IssueVerificado BIT NOT NULL DEFAULT 0,

        IdComite INT NOT NULL
            REFERENCES dbo.Usuario(IdUsuario),

        IdActorRama INT NULL
            REFERENCES dbo.Usuario(IdUsuario),

        IdActorIssue INT NULL
            REFERENCES dbo.Usuario(IdUsuario),

        FechaRegistro DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        FechaRama DATETIME2 NULL,
        FechaIssue DATETIME2 NULL,
        FechaActualizacion DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),

        CONSTRAINT CK_GitHubRecurso_NumeroIssue
            CHECK (NumeroIssue IS NULL OR NumeroIssue > 0),

        CONSTRAINT UQ_GitHubRecurso_Rama
            UNIQUE (Repositorio, Rama)
    );

    CREATE UNIQUE INDEX UX_GitHubRecurso_Issue
    ON dbo.GitHubRecursoCambio(Repositorio, NumeroIssue)
    WHERE NumeroIssue IS NOT NULL;
END;
GO

PRINT 'UTAFLOW: Registro de recursos GitHub disponible.';
GO
