
/*
============================================================
UTAFLOW - SQL 11
EDICION AUDITADA DE SOLICITUDES POR EL COMITE

Requisitos: SQL 01 a 10.

Permite corregir solicitudes EN_COMITE antes de votar.
Registra valores anteriores, nuevos, usuario y motivo.

No modifica el codigo privado de seguimiento.
============================================================
*/

USE UtaFlow;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

-- 1. Historial de correcciones

IF OBJECT_ID('dbo.AuditoriaEdicionComite', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.AuditoriaEdicionComite
    (
        IdAuditoria BIGINT IDENTITY(1,1) PRIMARY KEY,

        IdSolicitud INT NOT NULL
            REFERENCES dbo.SolicitudCambio(IdSolicitud),

        IdUsuarioEditor INT NOT NULL
            REFERENCES dbo.Usuario(IdUsuario),

        Fecha DATETIME2(0) NOT NULL
            DEFAULT SYSUTCDATETIME(),

        Ronda INT NOT NULL,

        Motivo NVARCHAR(1000) NOT NULL,

        DatosAntes NVARCHAR(MAX) NOT NULL,

        DatosDespues NVARCHAR(MAX) NOT NULL
    );
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE name = 'IX_AuditoriaEdicionComite_Solicitud'
      AND object_id = OBJECT_ID('dbo.AuditoriaEdicionComite')
)
BEGIN
    CREATE INDEX IX_AuditoriaEdicionComite_Solicitud
    ON dbo.AuditoriaEdicionComite
    (
        IdSolicitud,
        Fecha DESC
    );
END;
GO

-- 2. Procedimiento de correccion

CREATE OR ALTER PROCEDURE dbo.sp_CorregirSolicitudComite
    @IdSolicitud INT,
    @IdUsuario INT,
    @Datos NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF ISJSON(@Datos) <> 1
        THROW 51100, 'Datos JSON invalidos.', 1;

    DECLARE
        @Motivo NVARCHAR(1000) =
            JSON_VALUE(@Datos, '$.motivo'),

        @Asunto NVARCHAR(200) =
            JSON_VALUE(@Datos, '$.asunto'),

        @Descripcion NVARCHAR(4000) =
            JSON_VALUE(@Datos, '$.descripcion'),

        @Razon NVARCHAR(500) =
            JSON_VALUE(@Datos, '$.razon'),

        @EmpresaArea NVARCHAR(150) =
            JSON_VALUE(@Datos, '$.empresaArea'),

        @ModuloAfectado NVARCHAR(150) =
            JSON_VALUE(@Datos, '$.moduloAfectado'),

        @VersionSoftware NVARCHAR(50) =
            JSON_VALUE(@Datos, '$.versionSoftware'),

        @AfectacionActual NVARCHAR(1000) =
            JSON_VALUE(@Datos, '$.afectacionActual'),

        @EstadoDeseado NVARCHAR(2000) =
            JSON_VALUE(@Datos, '$.estadoDeseado'),

        @TipoCambio VARCHAR(20) =
            JSON_VALUE(@Datos, '$.codigoTipoCambio'),

        @Mantenimiento VARCHAR(20) =
            JSON_VALUE(@Datos, '$.tipoMantenimiento'),

        @Componentes NVARCHAR(600) =
            JSON_VALUE(@Datos, '$.componentesAfectados'),

        @IdImpacto TINYINT =
            TRY_CONVERT(
                TINYINT,
                JSON_VALUE(@Datos, '$.idImpacto')
            ),

        @Urgencia TINYINT =
            TRY_CONVERT(
                TINYINT,
                JSON_VALUE(@Datos, '$.urgencia')
            ),

        @EditarAnalisis BIT =
            CASE
                WHEN JSON_VALUE(@Datos, '$.editarAnalisis') = 'true'
                THEN 1
                ELSE 0
            END,

        @EspecificacionTecnica NVARCHAR(MAX) =
            JSON_VALUE(@Datos, '$.especificacionTecnica'),

        @AnalisisImpacto NVARCHAR(MAX) =
            JSON_VALUE(@Datos, '$.analisisImpacto'),

        @PlanPruebas NVARCHAR(MAX) =
            JSON_VALUE(@Datos, '$.planPruebas'),

        @Recomendacion VARCHAR(10) =
            JSON_VALUE(@Datos, '$.recomendacion'),

        @Ronda INT,
        @Estado VARCHAR(20),
        @Antes NVARCHAR(MAX),
        @Despues NVARCHAR(MAX);

    IF NULLIF(LTRIM(RTRIM(@Motivo)), '') IS NULL
       OR LEN(LTRIM(RTRIM(@Motivo))) < 10
        THROW 51101, 'Explica el motivo de la correccion (minimo 10 caracteres).', 1;

    IF NULLIF(LTRIM(RTRIM(@Asunto)), '') IS NULL
       OR NULLIF(LTRIM(RTRIM(@Descripcion)), '') IS NULL
       OR LEN(LTRIM(RTRIM(@Descripcion))) < 10
       OR NULLIF(LTRIM(RTRIM(@Razon)), '') IS NULL
        THROW 51102, 'Faltan datos obligatorios de la solicitud.', 1;

    IF NOT EXISTS
    (
        SELECT 1
        FROM dbo.TipoCambio
        WHERE Codigo = @TipoCambio
    )
        THROW 51103, 'Tipo ITIL invalido.', 1;

    IF @Mantenimiento IS NOT NULL
       AND @Mantenimiento NOT IN
       (
           'CORRECTIVO',
           'ADAPTATIVO',
           'PERFECTIVO',
           'PREVENTIVO'
       )
        THROW 51104, 'Tipo de mantenimiento invalido.', 1;

    IF @IdImpacto IS NOT NULL
       AND @IdImpacto NOT BETWEEN 1 AND 3
        THROW 51105, 'Impacto invalido.', 1;

    IF @Urgencia IS NOT NULL
       AND @Urgencia NOT BETWEEN 1 AND 3
        THROW 51106, 'Urgencia invalida.', 1;

    IF @EditarAnalisis = 1
       AND @Recomendacion NOT IN
       (
           'APROBAR',
           'RECHAZAR',
           'MODIFICAR'
       )
        THROW 51107, 'Recomendacion invalida.', 1;

    BEGIN TRY
        BEGIN TRANSACTION;

        -- Verificar que sea miembro activo del comite.
        IF NOT EXISTS
        (
            SELECT 1
            FROM dbo.ComiteMiembro cm
            INNER JOIN dbo.Usuario u
                ON u.IdUsuario = cm.IdUsuario
            INNER JOIN dbo.Rol r
                ON r.IdRol = u.IdRol
            WHERE cm.IdUsuario = @IdUsuario
              AND cm.Activo = 1
              AND u.Activo = 1
              AND r.Codigo = 'COMITE'
        )
            THROW 51108, 'El usuario no pertenece al comite activo.', 1;

        SELECT
            @Ronda = s.Ronda,
            @Estado = e.Codigo
        FROM dbo.SolicitudCambio s WITH (UPDLOCK, HOLDLOCK)
        INNER JOIN dbo.Estado e
            ON e.IdEstado = s.IdEstado
        WHERE s.IdSolicitud = @IdSolicitud;

        IF @Estado IS NULL
            THROW 51109, 'La solicitud no existe.', 1;

        IF @Estado <> 'EN_COMITE'
            THROW 51110, 'Solo se permite corregir solicitudes pendientes de decision.', 1;

        -- No permitir correcciones una vez iniciada la votacion.
        IF EXISTS
        (
            SELECT 1
            FROM dbo.VotoComite WITH (UPDLOCK, HOLDLOCK)
            WHERE IdSolicitud = @IdSolicitud
              AND Ronda = @Ronda
        )
        OR EXISTS
        (
            SELECT 1
            FROM dbo.DecisionComite WITH (UPDLOCK, HOLDLOCK)
            WHERE IdSolicitud = @IdSolicitud
              AND Ronda = @Ronda
        )
            THROW 51111, 'La ronda ya tiene votos o una decision. No se pueden alterar los datos.', 1;

        IF @EditarAnalisis = 1
           AND NOT EXISTS
           (
               SELECT 1
               FROM dbo.AnalisisTecnico
               WHERE IdSolicitud = @IdSolicitud
           )
            THROW 51112, 'No existe una evaluacion del experto para corregir.', 1;

        -- Fotografia de los campos modificables.
        SELECT @Antes =
        (
            SELECT
                s.Asunto,
                s.Descripcion,
                s.Razon,
                s.EmpresaArea,
                s.ModuloAfectado,
                s.VersionSoftware,
                s.AfectacionActual,
                s.EstadoDeseado,
                tc.Codigo AS TipoITIL,
                s.TipoMantenimiento,
                s.ComponentesAfectados,
                s.IdImpacto,
                s.Urgencia,
                a.EspecificacionTecnica,
                a.AnalisisImpacto,
                a.PlanPruebas,
                a.Recomendacion
            FROM dbo.SolicitudCambio s
            INNER JOIN dbo.TipoCambio tc
                ON tc.IdTipoCambio = s.IdTipoCambio
            LEFT JOIN dbo.AnalisisTecnico a
                ON a.IdSolicitud = s.IdSolicitud
            WHERE s.IdSolicitud = @IdSolicitud
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER,
                     INCLUDE_NULL_VALUES
        );

        UPDATE dbo.SolicitudCambio
        SET
            Asunto = LTRIM(RTRIM(@Asunto)),
            Descripcion = LTRIM(RTRIM(@Descripcion)),
            Razon = LTRIM(RTRIM(@Razon)),
            EmpresaArea = NULLIF(LTRIM(RTRIM(@EmpresaArea)), ''),
            ModuloAfectado = NULLIF(LTRIM(RTRIM(@ModuloAfectado)), ''),
            VersionSoftware = NULLIF(LTRIM(RTRIM(@VersionSoftware)), ''),
            AfectacionActual = NULLIF(LTRIM(RTRIM(@AfectacionActual)), ''),
            EstadoDeseado = NULLIF(LTRIM(RTRIM(@EstadoDeseado)), ''),
            IdTipoCambio =
            (
                SELECT IdTipoCambio
                FROM dbo.TipoCambio
                WHERE Codigo = @TipoCambio
            ),
            TipoMantenimiento = @Mantenimiento,
            ComponentesAfectados =
                NULLIF(LTRIM(RTRIM(@Componentes)), ''),
            IdImpacto = @IdImpacto,
            Urgencia = @Urgencia
        WHERE IdSolicitud = @IdSolicitud;

        IF @EditarAnalisis = 1
        BEGIN
            UPDATE dbo.AnalisisTecnico
            SET
                EspecificacionTecnica = @EspecificacionTecnica,
                AnalisisImpacto = @AnalisisImpacto,
                PlanPruebas = @PlanPruebas,
                Recomendacion = @Recomendacion
            WHERE IdSolicitud = @IdSolicitud;
        END;

        SELECT @Despues =
        (
            SELECT
                s.Asunto,
                s.Descripcion,
                s.Razon,
                s.EmpresaArea,
                s.ModuloAfectado,
                s.VersionSoftware,
                s.AfectacionActual,
                s.EstadoDeseado,
                tc.Codigo AS TipoITIL,
                s.TipoMantenimiento,
                s.ComponentesAfectados,
                s.IdImpacto,
                s.Urgencia,
                a.EspecificacionTecnica,
                a.AnalisisImpacto,
                a.PlanPruebas,
                a.Recomendacion
            FROM dbo.SolicitudCambio s
            INNER JOIN dbo.TipoCambio tc
                ON tc.IdTipoCambio = s.IdTipoCambio
            LEFT JOIN dbo.AnalisisTecnico a
                ON a.IdSolicitud = s.IdSolicitud
            WHERE s.IdSolicitud = @IdSolicitud
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER,
                     INCLUDE_NULL_VALUES
        );

        INSERT INTO dbo.AuditoriaEdicionComite
        (
            IdSolicitud,
            IdUsuarioEditor,
            Ronda,
            Motivo,
            DatosAntes,
            DatosDespues
        )
        VALUES
        (
            @IdSolicitud,
            @IdUsuario,
            @Ronda,
            @Motivo,
            @Antes,
            @Despues
        );

        COMMIT TRANSACTION;

        SELECT
            @IdSolicitud AS IdSolicitud,
            N'Correccion registrada correctamente.' AS Mensaje;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH;
END;
GO

PRINT 'SQL 11: edicion y auditoria del comite preparadas.';
GO
