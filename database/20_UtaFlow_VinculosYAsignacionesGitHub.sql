SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID('dbo.GitHubUsuarioVinculo', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.GitHubUsuarioVinculo (
        IdUsuario INT NOT NULL PRIMARY KEY
            REFERENCES dbo.Usuario(IdUsuario),

        GitHubId BIGINT NOT NULL UNIQUE,
        LoginGitHub NVARCHAR(100) NOT NULL,

        VinculadoPor INT NOT NULL
            REFERENCES dbo.Usuario(IdUsuario),

        FechaVinculo DATETIME2 NOT NULL
            DEFAULT SYSUTCDATETIME(),

        FechaVerificacion DATETIME2 NULL
    );
END;
GO

IF OBJECT_ID('dbo.GitHubAsignacionCambio', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.GitHubAsignacionCambio (
        IdSolicitud INT NOT NULL PRIMARY KEY
            REFERENCES dbo.SolicitudCambio(IdSolicitud),

        IdDesarrollador INT NOT NULL
            REFERENCES dbo.Usuario(IdUsuario),

        GitHubId BIGINT NOT NULL,
        LoginGitHub NVARCHAR(100) NOT NULL,
        Repositorio NVARCHAR(200) NOT NULL,
        CodigoCambio NVARCHAR(50) NOT NULL,

        IdComite INT NOT NULL
            REFERENCES dbo.Usuario(IdUsuario),

        FechaAsignacion DATETIME2 NOT NULL
            DEFAULT SYSUTCDATETIME()
    );
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_GitHubAsignarCambio
    @IdSolicitud INT,
    @IdDesarrollador INT,
    @GitHubId BIGINT,
    @LoginGitHub NVARCHAR(100),
    @Repositorio NVARCHAR(200),
    @IdComite INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1
            FROM dbo.Usuario u
            JOIN dbo.Rol r
                ON r.IdRol = u.IdRol
            JOIN dbo.ComiteMiembro c
                ON c.IdUsuario = u.IdUsuario
            WHERE u.IdUsuario = @IdComite
                AND u.Activo = 1
                AND c.Activo = 1
                AND r.Codigo = 'COMITE'
        )
            THROW 52101, 'Comite no autorizado.', 1;

        IF NOT EXISTS (
            SELECT 1
            FROM dbo.Usuario u
            JOIN dbo.Rol r
                ON r.IdRol = u.IdRol
            WHERE u.IdUsuario = @IdDesarrollador
                AND u.Activo = 1
                AND (
                    r.Codigo = 'EXPERTO'
                    OR (
                        r.Codigo = 'COMITE'
                        AND EXISTS (
                            SELECT 1
                            FROM dbo.ComiteMiembro cm
                            WHERE cm.IdUsuario = u.IdUsuario
                                AND cm.Activo = 1
                        )
                    )
                )
        )
            THROW 52102, 'Desarrollador no autorizado.', 1;

        IF @IdDesarrollador = @IdComite
            THROW 52103, 'Otro miembro debe registrar esta asignacion.', 1;

        IF NOT EXISTS (
            SELECT 1
            FROM dbo.SolicitudCambio s WITH (UPDLOCK, HOLDLOCK)
            JOIN dbo.Estado e
                ON e.IdEstado = s.IdEstado
            JOIN dbo.Sistema sis
                ON sis.IdSistema = s.IdSistema
            WHERE s.IdSolicitud = @IdSolicitud
                AND e.Codigo = 'APROBADA'
                AND sis.Nombre = 'EcuaRutas'
        )
            THROW 52104, 'El cambio debe estar aprobado y pertenecer a EcuaRutas.', 1;

        DECLARE @CodigoCambio NVARCHAR(50);

        SELECT @CodigoCambio = Base
        FROM dbo.vw_IdentificadorCambio
        WHERE IdSolicitud = @IdSolicitud;

        IF @CodigoCambio IS NULL
            THROW 52105, 'No existe identificador del cambio.', 1;

        IF EXISTS (
            SELECT 1
            FROM dbo.GitHubAsignacionCambio WITH (UPDLOCK, HOLDLOCK)
            WHERE IdSolicitud = @IdSolicitud
        )
        BEGIN
            IF EXISTS (
                SELECT 1
                FROM dbo.GitHubAsignacionCambio
                WHERE IdSolicitud = @IdSolicitud
                    AND IdDesarrollador = @IdDesarrollador
                    AND GitHubId = @GitHubId
                    AND Repositorio = @Repositorio
            )
            BEGIN
                COMMIT TRANSACTION;
                RETURN;
            END;

            THROW 52106, 'El cambio ya tiene una asignacion registrada.', 1;
        END;

        IF EXISTS (
            SELECT 1
            FROM dbo.GitHubUsuarioVinculo WITH (UPDLOCK, HOLDLOCK)
            WHERE GitHubId = @GitHubId
                AND IdUsuario <> @IdDesarrollador
        )
            THROW 52107, 'La cuenta GitHub pertenece a otro usuario de UTAFLOW.', 1;

        IF EXISTS (
            SELECT 1
            FROM dbo.GitHubUsuarioVinculo WITH (UPDLOCK, HOLDLOCK)
            WHERE IdUsuario = @IdDesarrollador
                AND GitHubId <> @GitHubId
        )
            THROW 52108, 'El desarrollador ya tiene otra cuenta vinculada.', 1;

        IF NOT EXISTS (
            SELECT 1
            FROM dbo.GitHubUsuarioVinculo
            WHERE IdUsuario = @IdDesarrollador
        )
        BEGIN
            INSERT INTO dbo.GitHubUsuarioVinculo (
                IdUsuario,
                GitHubId,
                LoginGitHub,
                VinculadoPor
            )
            VALUES (
                @IdDesarrollador,
                @GitHubId,
                @LoginGitHub,
                @IdComite
            );
        END;

        INSERT INTO dbo.GitHubAsignacionCambio (
            IdSolicitud,
            IdDesarrollador,
            GitHubId,
            LoginGitHub,
            Repositorio,
            CodigoCambio,
            IdComite
        )
        VALUES (
            @IdSolicitud,
            @IdDesarrollador,
            @GitHubId,
            @LoginGitHub,
            @Repositorio,
            @CodigoCambio,
            @IdComite
        );

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH;
END;
GO