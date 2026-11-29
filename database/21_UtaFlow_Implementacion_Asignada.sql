/* UtaFlow PR9 - IMPLEMENTACION para EXPERTO o COMITE asignado.
   NO ejecutar contra la base UtaFlow de produccion.
   Requiere las tablas/procedimientos de SQL 09 y 20.
   Conserva todos los historicos; cambia las reglas para operaciones futuras.
*/
USE [UtaFlow_PR9];
GO
SET NOCOUNT ON;
GO
IF DB_NAME() <> N'UtaFlow_PR9'
    THROW 52120, 'La migracion solo puede ejecutarse en UtaFlow_PR9.', 1;
IF OBJECT_ID(N'dbo.GitHubAsignacionCambio', N'U') IS NULL
   OR OBJECT_ID(N'dbo.CicloCambio', N'U') IS NULL
   OR OBJECT_ID(N'dbo.sp_CambiarEstado', N'P') IS NULL
    THROW 52121, 'Faltan dependencias de SQL 09 o SQL 20.', 1;
GO

/* Un EXPERTO o COMITE activo puede iniciar SOLO su propia asignacion. */
CREATE OR ALTER PROCEDURE dbo.sp_IniciarImplementacion
    @IdSolicitud INT,
    @IdUsuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @Estado VARCHAR(30);
        DECLARE @Actor NVARCHAR(150);

        SELECT @Estado = e.Codigo
        FROM dbo.SolicitudCambio s WITH (UPDLOCK, HOLDLOCK)
        INNER JOIN dbo.Estado e ON e.IdEstado = s.IdEstado
        WHERE s.IdSolicitud = @IdSolicitud;

        IF ISNULL(@Estado, '') <> 'APROBADA'
            THROW 52001, 'Solo se puede iniciar una solicitud aprobada.', 1;

        IF NOT EXISTS (
            SELECT 1
            FROM dbo.GitHubAsignacionCambio a WITH (UPDLOCK, HOLDLOCK)
            INNER JOIN dbo.Usuario u ON u.IdUsuario = a.IdDesarrollador
            INNER JOIN dbo.Rol r ON r.IdRol = u.IdRol
            WHERE a.IdSolicitud = @IdSolicitud
              AND a.IdDesarrollador = @IdUsuario
              AND u.Activo = 1
              AND (
                  r.Codigo = 'EXPERTO'
                  OR (
                      r.Codigo = 'COMITE'
                      AND EXISTS (
                          SELECT 1 FROM dbo.ComiteMiembro m
                          WHERE m.IdUsuario = u.IdUsuario AND m.Activo = 1
                      )
                  )
              )
        )
            THROW 52008, 'Solo el desarrollador asignado y activo puede iniciar esta implementacion.', 1;

        SELECT @Actor = Nombre FROM dbo.Usuario WHERE IdUsuario = @IdUsuario;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.CicloCambio WITH (UPDLOCK, HOLDLOCK)
            WHERE IdSolicitud = @IdSolicitud
        )
            INSERT INTO dbo.CicloCambio (IdSolicitud) VALUES (@IdSolicitud);

        UPDATE dbo.CicloCambio
        SET IdImplementador = @IdUsuario,
            FechaInicio = SYSDATETIME()
        WHERE IdSolicitud = @IdSolicitud;

        EXEC dbo.sp_CambiarEstado
            @IdSolicitud = @IdSolicitud,
            @Codigo = 'EN_IMPLEMENTACION',
            @IdUsuario = @IdUsuario,
            @Actor = @Actor,
            @Comentario = N'Inicio por desarrollador asignado.';

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

/* Solo el implementador que inicio puede completar el cambio. */
CREATE OR ALTER PROCEDURE dbo.sp_RegistrarImplementacion
    @IdSolicitud INT,
    @IdUsuario INT,
    @VersionLiberada NVARCHAR(50),
    @RamaGit NVARCHAR(150) = NULL,
    @EnlaceGit NVARCHAR(400) = NULL,
    @Notas NVARCHAR(2000) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @Estado VARCHAR(30);
        DECLARE @Actor NVARCHAR(150);

        SELECT @Estado = e.Codigo
        FROM dbo.SolicitudCambio s WITH (UPDLOCK, HOLDLOCK)
        INNER JOIN dbo.Estado e ON e.IdEstado = s.IdEstado
        WHERE s.IdSolicitud = @IdSolicitud;

        IF ISNULL(@Estado, '') <> 'EN_IMPLEMENTACION'
            THROW 52002, 'La solicitud no esta en implementacion.', 1;

        IF NULLIF(LTRIM(RTRIM(@VersionLiberada)), N'') IS NULL
            THROW 52003, 'Indica la version liberada.', 1;

        IF NOT EXISTS (
            SELECT 1
            FROM dbo.GitHubAsignacionCambio a WITH (UPDLOCK, HOLDLOCK)
            INNER JOIN dbo.CicloCambio c WITH (UPDLOCK, HOLDLOCK)
                ON c.IdSolicitud = a.IdSolicitud
            INNER JOIN dbo.Usuario u ON u.IdUsuario = a.IdDesarrollador
            INNER JOIN dbo.Rol r ON r.IdRol = u.IdRol
            WHERE a.IdSolicitud = @IdSolicitud
              AND a.IdDesarrollador = @IdUsuario
              AND c.IdImplementador = @IdUsuario
              AND c.FechaInicio IS NOT NULL
              AND c.FechaImplementacion IS NULL
              AND u.Activo = 1
              AND (
                  r.Codigo = 'EXPERTO'
                  OR (
                      r.Codigo = 'COMITE'
                      AND EXISTS (
                          SELECT 1 FROM dbo.ComiteMiembro m
                          WHERE m.IdUsuario = u.IdUsuario AND m.Activo = 1
                      )
                  )
              )
        )
            THROW 52009, 'Solo quien inicio la implementacion asignada puede terminarla.', 1;

        SELECT @Actor = Nombre FROM dbo.Usuario WHERE IdUsuario = @IdUsuario;

        UPDATE dbo.CicloCambio
        SET FechaImplementacion = SYSDATETIME(),
            VersionLiberada = LTRIM(RTRIM(@VersionLiberada)),
            RamaGit = NULLIF(LTRIM(RTRIM(@RamaGit)), N''),
            EnlaceGit = NULLIF(LTRIM(RTRIM(@EnlaceGit)), N''),
            NotasImplementacion = NULLIF(LTRIM(RTRIM(@Notas)), N'')
        WHERE IdSolicitud = @IdSolicitud;

        EXEC dbo.sp_CambiarEstado
            @IdSolicitud = @IdSolicitud,
            @Codigo = 'EN_REVISION',
            @IdUsuario = @IdUsuario,
            @Actor = @Actor,
            @Comentario = N'Implementacion completada por el responsable asignado.';

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

/* No sobrescribir la auditoria si otro integrante ya la guardo. */
CREATE OR ALTER PROCEDURE dbo.sp_RegistrarRevision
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

        IF NOT EXISTS (
            SELECT 1
            FROM dbo.SolicitudCambio s WITH (UPDLOCK, HOLDLOCK)
            INNER JOIN dbo.Estado e ON e.IdEstado = s.IdEstado
            WHERE s.IdSolicitud = @IdSolicitud
              AND e.Codigo = 'EN_REVISION'
        )
            THROW 52004, 'La solicitud no esta en revision.', 1;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.Usuario u
            INNER JOIN dbo.Rol r ON r.IdRol = u.IdRol
            INNER JOIN dbo.ComiteMiembro m ON m.IdUsuario = u.IdUsuario
            WHERE u.IdUsuario = @IdUsuario AND u.Activo = 1
              AND r.Codigo = 'COMITE' AND m.Activo = 1
        )
            THROW 52011, 'Solo un integrante activo del comite puede revisar.', 1;

        UPDATE dbo.CicloCambio
        SET IdRevisor = @IdUsuario,
            FechaRevision = SYSDATETIME(),
            AudCambioRealizado = @CambioRealizado,
            AudRevisionTecnica = @RevisionTecnica,
            AudProcesoSeguido = @ProcesoSeguido,
            AudCambioRegistrado = @CambioRegistrado,
            AudRelacionadosActualizados = @RelacionadosActualizados,
            ObservacionesRevision = NULLIF(LTRIM(RTRIM(@Observaciones)), N'')
        WHERE IdSolicitud = @IdSolicitud
          AND FechaImplementacion IS NOT NULL
          AND FechaRevision IS NULL;

        IF @@ROWCOUNT <> 1
            THROW 52010, 'La revision ya se registro o falta la implementacion.', 1;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

/* Cierre solamente desde revision, sin cambiar el criterio 2-de-3. */
CREATE OR ALTER PROCEDURE dbo.sp_CerrarCambio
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

        IF NOT EXISTS (
            SELECT 1
            FROM dbo.SolicitudCambio s WITH (UPDLOCK, HOLDLOCK)
            INNER JOIN dbo.Estado e ON e.IdEstado = s.IdEstado
            WHERE s.IdSolicitud = @IdSolicitud
              AND e.Codigo = 'EN_REVISION'
        )
            THROW 52004, 'La solicitud no esta en revision.', 1;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.Usuario u
            INNER JOIN dbo.Rol r ON r.IdRol = u.IdRol
            INNER JOIN dbo.ComiteMiembro m ON m.IdUsuario = u.IdUsuario
            WHERE u.IdUsuario = @IdUsuario AND u.Activo = 1
              AND r.Codigo = 'COMITE' AND m.Activo = 1
        )
            THROW 52011, 'Solo un integrante activo del comite puede cerrar.', 1;

        IF ISNULL(@Resultado, '') NOT IN ('EXITOSO', 'FALLIDO', 'INCOMPLETO')
            THROW 52005, 'Resultado de cierre invalido.', 1;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.CicloCambio WITH (UPDLOCK, HOLDLOCK)
            WHERE IdSolicitud = @IdSolicitud AND FechaRevision IS NOT NULL
              AND FechaImplementacion IS NOT NULL AND FechaCierre IS NULL
        )
            THROW 52006, 'Primero registra la revision; el cierre no debe repetirse.', 1;

        IF @Resultado <> 'EXITOSO'
           AND NULLIF(LTRIM(RTRIM(@Comentario)), N'') IS NULL
            THROW 52007, 'Explica por que el cambio no fue exitoso.', 1;

        DECLARE @Actor NVARCHAR(150);
        SELECT @Actor = Nombre FROM dbo.Usuario WHERE IdUsuario = @IdUsuario;

        UPDATE dbo.CicloCambio
        SET ResultadoCierre = @Resultado,
            FechaCierre = SYSDATETIME(),
            IdCierre = @IdUsuario,
            ComentarioCierre = NULLIF(LTRIM(RTRIM(@Comentario)), N'')
        WHERE IdSolicitud = @IdSolicitud AND FechaCierre IS NULL;

        DECLARE @ComentarioEstado NVARCHAR(200);
        SET @ComentarioEstado = N'Cambio cerrado: ' + @Resultado + N'.';

        EXEC dbo.sp_CambiarEstado
            @IdSolicitud = @IdSolicitud,
            @Codigo = 'CERRADA',
            @IdUsuario = @IdUsuario,
            @Actor = @Actor,
            @Comentario = @ComentarioEstado;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

PRINT 'SQL 21 instalado: implementacion asignada (EXPERTO/COMITE), revision y cierre protegidos.';
GO



