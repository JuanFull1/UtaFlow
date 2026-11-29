SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF DB_NAME() <> N'UtaFlow_PR9'
    THROW 54200, 'Base de datos incorrecta.', 1;
GO

IF OBJECT_ID(
    N'dbo.AuditoriaRegularizacionRonda',
    N'U'
) IS NULL
BEGIN
    CREATE TABLE dbo.AuditoriaRegularizacionRonda
    (
        IdAuditoria BIGINT IDENTITY(1,1) PRIMARY KEY,
        IdSolicitud INT NOT NULL,
        RondaAnterior INT NOT NULL,
        RondaNueva INT NOT NULL,
        Motivo NVARCHAR(1000) NOT NULL,
        UsuarioSql NVARCHAR(128) NOT NULL,
        FechaUTC DATETIME2 NOT NULL
            DEFAULT SYSUTCDATETIME(),

        CONSTRAINT FK_Regularizacion_Solicitud
            FOREIGN KEY (IdSolicitud)
            REFERENCES dbo.SolicitudCambio(IdSolicitud),

        CONSTRAINT UQ_Regularizacion_Ronda
            UNIQUE (IdSolicitud, RondaAnterior)
    );
END;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @IdSolicitud INT = 6;
    DECLARE @Ronda INT;
    DECLARE @Estado VARCHAR(30);

    SELECT
        @Ronda = s.Ronda,
        @Estado = e.Codigo
    FROM dbo.SolicitudCambio s
        WITH (UPDLOCK, HOLDLOCK)
    JOIN dbo.Estado e
        ON e.IdEstado = s.IdEstado
    WHERE s.IdSolicitud = @IdSolicitud;

    IF @Ronda IS NULL
        THROW 54201, 'La solicitud no existe.', 1;

    IF EXISTS (
        SELECT 1
        FROM dbo.AuditoriaRegularizacionRonda
        WHERE IdSolicitud = @IdSolicitud
          AND RondaAnterior = 1
    )
    BEGIN
        COMMIT TRANSACTION;
        PRINT 'La solicitud ya fue regularizada.';
        RETURN;
    END;

    IF @Estado <> 'EN_COMITE' OR @Ronda <> 1
        THROW 54202, 'El estado o la ronda cambiaron. Revisar manualmente.', 1;

    IF NOT EXISTS (
        SELECT 1
        FROM dbo.VotoComite
        WHERE IdSolicitud = @IdSolicitud
          AND Ronda = @Ronda
    )
        THROW 54203, 'No existe un voto anterior que regularizar.', 1;

    IF EXISTS (
        SELECT 1
        FROM dbo.PlanificacionComite
        WHERE IdSolicitud = @IdSolicitud
          AND Ronda = @Ronda
          AND EstadoPlan = 'LISTO'
    )
        THROW 54204, 'La planificacion ya esta completa.', 1;

    IF EXISTS (
        SELECT 1
        FROM dbo.DecisionComite
        WHERE IdSolicitud = @IdSolicitud
          AND Ronda = @Ronda
    )
        THROW 54205, 'Ya existe una decision formal del comite.', 1;

    IF EXISTS (
        SELECT 1
        FROM dbo.GitHubAsignacionCambio
        WHERE IdSolicitud = @IdSolicitud
    )
    OR EXISTS (
        SELECT 1
        FROM dbo.GitHubRecursoCambio
        WHERE IdSolicitud = @IdSolicitud
    )
        THROW 54206, 'La solicitud ya tiene recursos o asignaciones.', 1;

    IF EXISTS (
        SELECT 1
        FROM dbo.VotoComite
        WHERE IdSolicitud = @IdSolicitud
          AND Ronda > @Ronda
    )
    OR EXISTS (
        SELECT 1
        FROM dbo.PlanificacionComite
        WHERE IdSolicitud = @IdSolicitud
          AND Ronda > @Ronda
    )
    OR EXISTS (
        SELECT 1
        FROM dbo.DecisionComite
        WHERE IdSolicitud = @IdSolicitud
          AND Ronda > @Ronda
    )
        THROW 54207, 'Existen registros de rondas posteriores.', 1;

    -- Evitar modificar identificadores de cambios
    -- que ya tengan recursos vinculados.
    IF EXISTS (
        SELECT 1
        FROM dbo.SolicitudCambio s
        JOIN dbo.Sistema sis
            ON sis.IdSistema = s.IdSistema
        JOIN dbo.ModuloSistema m
            ON m.IdSistema = s.IdSistema
           AND m.Nombre = s.ModuloAfectado
        WHERE sis.Codigo = 'ECR'
          AND m.Codigo IS NULL
          AND (
              EXISTS (
                  SELECT 1
                  FROM dbo.GitHubAsignacionCambio a
                  WHERE a.IdSolicitud = s.IdSolicitud
              )
              OR EXISTS (
                  SELECT 1
                  FROM dbo.GitHubRecursoCambio g
                  WHERE g.IdSolicitud = s.IdSolicitud
              )
          )
    )
        THROW 54208, 'Hay identificadores vinculados que requieren revision.', 1;

    -- Corregir los codigos faltantes del catalogo.
    UPDATE m
    SET m.Codigo = v.Codigo
    FROM dbo.ModuloSistema m
    JOIN dbo.Sistema sis
        ON sis.IdSistema = m.IdSistema
    JOIN (
        VALUES
            (
                N'Autenticaci' + NCHAR(243) + N'n y usuarios',
                'AUT'
            ),
            (
                N'Mapas y ubicaci' + NCHAR(243) + N'n',
                'MAP'
            ),
            (
                N'Administraci' + NCHAR(243) + N'n',
                'ADM'
            )
    ) v (Nombre, Codigo)
        ON v.Nombre = m.Nombre
    WHERE sis.Codigo = 'ECR'
      AND m.Codigo IS NULL;

    -- Abrir una nueva ronda sin borrar votos anteriores.
    UPDATE dbo.SolicitudCambio
    SET Ronda = @Ronda + 1
    WHERE IdSolicitud = @IdSolicitud
      AND Ronda = @Ronda;

    INSERT INTO dbo.AuditoriaRegularizacionRonda
    (
        IdSolicitud,
        RondaAnterior,
        RondaNueva,
        Motivo,
        UsuarioSql
    )
    VALUES
    (
        @IdSolicitud,
        @Ronda,
        @Ronda + 1,
        N'Regularizacion de datos anteriores a la validacion obligatoria de planificacion. Se conservan los votos historicos.',
        ORIGINAL_LOGIN()
    );

    COMMIT TRANSACTION;

    PRINT 'Solicitud regularizada correctamente.';
    PRINT 'Los votos anteriores se conservaron.';

END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;

    THROW;
END CATCH;
GO

PRINT '===== ESTADO ACTUAL =====';

SELECT
    s.IdSolicitud,
    s.Ronda,
    e.Codigo AS Estado,
    i.Identificador
FROM dbo.SolicitudCambio s
JOIN dbo.Estado e
    ON e.IdEstado = s.IdEstado
LEFT JOIN dbo.vw_IdentificadorCambio i
    ON i.IdSolicitud = s.IdSolicitud
WHERE s.IdSolicitud = 6;

PRINT '===== VOTOS HISTORICOS =====';

SELECT
    Ronda,
    COUNT(*) AS TotalVotos
FROM dbo.VotoComite
WHERE IdSolicitud = 6
GROUP BY Ronda;

PRINT '===== AUDITORIA DE REGULARIZACION =====';

SELECT *
FROM dbo.AuditoriaRegularizacionRonda
WHERE IdSolicitud = 6;
GO
