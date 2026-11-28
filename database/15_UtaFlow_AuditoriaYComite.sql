/* UtaFlow 15: comité puede corregir la solicitud completa y toda corrección
   conserva una instantánea antes/después. La rama usa Proyecto-CI-NNNN. */
USE UtaFlow;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF COL_LENGTH('dbo.AuditoriaEvento','CodigoCambio') IS NOT NULL
    ALTER TABLE dbo.AuditoriaEvento ALTER COLUMN CodigoCambio VARCHAR(50) NULL;
GO

CREATE OR ALTER PROCEDURE dbo.sp_RegistrarEvento
    @IdUsuario INT = NULL, @IdSolicitud INT = NULL, @Accion VARCHAR(40),
    @Entidad VARCHAR(40) = NULL, @Antes NVARCHAR(MAX) = NULL,
    @Despues NVARCHAR(MAX) = NULL, @Detalle NVARCHAR(1000) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.AuditoriaEvento
        (IdUsuario, NombreUsuario, RolUsuario, IdSolicitud, CodigoCambio,
         Accion, Entidad, Antes, Despues, Detalle)
    SELECT u.IdUsuario, COALESCE(u.Nombre,s.SolicitanteNombre,N'Sistema'), r.Codigo,
           @IdSolicitud, i.Base, @Accion, @Entidad, @Antes, @Despues, @Detalle
    FROM (SELECT 1 AS Uno) x
    LEFT JOIN dbo.Usuario u ON u.IdUsuario=@IdUsuario
    LEFT JOIN dbo.Rol r ON r.IdRol=u.IdRol
    LEFT JOIN dbo.SolicitudCambio s ON s.IdSolicitud=@IdSolicitud
    LEFT JOIN dbo.vw_IdentificadorCambio i ON i.IdSolicitud=@IdSolicitud;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_SolicitudCambio_AuditarCreacion
ON dbo.SolicitudCambio
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.AuditoriaEvento
        (IdUsuario, NombreUsuario, RolUsuario, IdSolicitud, CodigoCambio, Accion, Entidad, Despues, Detalle)
    SELECT i.IdSolicitante, COALESCE(u.Nombre,i.SolicitanteNombre,N'Sistema'), r.Codigo,
           i.IdSolicitud,
           COALESCE(p.Codigo,UPPER(LEFT(p.Nombre,3)))+'-'+COALESCE(ci.Codigo,'GEN')+'-'+CASE WHEN i.IdSolicitud<10000 THEN RIGHT('0000'+CAST(i.IdSolicitud AS VARCHAR(10)),4) ELSE CAST(i.IdSolicitud AS VARCHAR(10)) END,
           'CREACION', 'SolicitudCambio',
           (SELECT i.Asunto, i.Origen, i.IdSistema, i.ModuloAfectado FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
           N'Solicitud registrada y enviada directamente al comite.'
    FROM inserted i
    JOIN dbo.Sistema p ON p.IdSistema=i.IdSistema
    LEFT JOIN dbo.ModuloSistema ci ON ci.IdSistema=i.IdSistema AND ci.Nombre=i.ModuloAfectado AND ci.Activo=1
    LEFT JOIN dbo.Usuario u ON u.IdUsuario=i.IdSolicitante
    LEFT JOIN dbo.Rol r ON r.IdRol=u.IdRol;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_EditarSolicitudComite
    @IdSolicitud INT, @IdComite INT,
    @Asunto NVARCHAR(200), @Descripcion NVARCHAR(MAX), @Razon NVARCHAR(500),
    @IdSistema INT, @IdModuloSistema INT = NULL, @ModuloAfectado NVARCHAR(150),
    @IdTipoCambio INT, @IdPrioridad INT, @IdImpacto INT = NULL,
    @Urgencia TINYINT = NULL, @FechaLimite DATE = NULL,
    @EmpresaArea NVARCHAR(150) = NULL, @AfectacionActual NVARCHAR(1000) = NULL,
    @EstadoDeseado NVARCHAR(2000) = NULL, @ConsecuenciaNoHacer NVARCHAR(1000) = NULL,
    @RiesgosIniciales NVARCHAR(1000) = NULL, @UsuariosAfectados NVARCHAR(300) = NULL,
    @DependenciasPrevias NVARCHAR(1000) = NULL,
    @CostoEstimadoSolicitado DECIMAL(12,2) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.ComiteMiembro cm JOIN dbo.Usuario u ON u.IdUsuario=cm.IdUsuario
        JOIN dbo.Rol r ON r.IdRol=u.IdRol WHERE cm.IdUsuario=@IdComite AND cm.Activo=1 AND u.Activo=1 AND r.Codigo='COMITE')
        THROW 53110, 'Solo un miembro activo del comite puede editar.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.Sistema WHERE IdSistema=@IdSistema AND Activo=1)
        THROW 53111, 'El proyecto no existe o esta inactivo.', 1;
    IF @IdModuloSistema IS NOT NULL AND NOT EXISTS
        (SELECT 1 FROM dbo.ModuloSistema WHERE IdModulo=@IdModuloSistema AND IdSistema=@IdSistema AND Activo=1)
        THROW 53112, 'El elemento de configuracion no pertenece al proyecto activo.', 1;

    DECLARE @Estado VARCHAR(20), @Antes NVARCHAR(MAX), @Despues NVARCHAR(MAX);
    SELECT @Estado=e.Codigo FROM dbo.SolicitudCambio s JOIN dbo.Estado e ON e.IdEstado=s.IdEstado WHERE s.IdSolicitud=@IdSolicitud;
    IF @Estado IS NULL THROW 53113, 'La solicitud no existe.', 1;
    IF @Estado NOT IN ('ENVIADA','EN_COMITE','MODIFICACION') THROW 53114, 'La solicitud ya no se puede editar en este estado.', 1;
    IF NULLIF(LTRIM(RTRIM(@Asunto)),N'') IS NULL OR NULLIF(LTRIM(RTRIM(@Descripcion)),N'') IS NULL
        THROW 53115, 'El asunto y la descripcion son obligatorios.', 1;
    IF @Urgencia IS NOT NULL AND @Urgencia NOT BETWEEN 1 AND 3 THROW 53116, 'Urgencia no valida.', 1;
    IF @CostoEstimadoSolicitado < 0 THROW 53117, 'El costo no puede ser negativo.', 1;

    BEGIN TRAN;
    SELECT @Antes=(SELECT Asunto,Descripcion,Razon,IdSistema,IdModuloSistema,ModuloAfectado,
        IdTipoCambio,IdPrioridad,IdImpacto,Urgencia,FechaLimite,EmpresaArea,AfectacionActual,
        EstadoDeseado,ConsecuenciaNoHacer,RiesgosIniciales,UsuariosAfectados,DependenciasPrevias,
        CostoEstimadoSolicitado FROM dbo.SolicitudCambio WHERE IdSolicitud=@IdSolicitud
        FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
    UPDATE dbo.SolicitudCambio SET
        Asunto=LTRIM(RTRIM(@Asunto)), Descripcion=@Descripcion, Razon=NULLIF(LTRIM(RTRIM(@Razon)),N''),
        IdSistema=@IdSistema, IdModuloSistema=@IdModuloSistema,
        ModuloAfectado=NULLIF(LTRIM(RTRIM(@ModuloAfectado)),N''), IdTipoCambio=@IdTipoCambio,
        IdPrioridad=@IdPrioridad, IdImpacto=@IdImpacto, Urgencia=@Urgencia,
        FechaLimite=@FechaLimite, EmpresaArea=NULLIF(LTRIM(RTRIM(@EmpresaArea)),N''),
        AfectacionActual=NULLIF(LTRIM(RTRIM(@AfectacionActual)),N''),
        EstadoDeseado=NULLIF(LTRIM(RTRIM(@EstadoDeseado)),N''),
        ConsecuenciaNoHacer=NULLIF(LTRIM(RTRIM(@ConsecuenciaNoHacer)),N''),
        RiesgosIniciales=NULLIF(LTRIM(RTRIM(@RiesgosIniciales)),N''),
        UsuariosAfectados=NULLIF(LTRIM(RTRIM(@UsuariosAfectados)),N''),
        DependenciasPrevias=NULLIF(LTRIM(RTRIM(@DependenciasPrevias)),N''),
        CostoEstimadoSolicitado=@CostoEstimadoSolicitado,
        TipoCambioConfirmado=1
    WHERE IdSolicitud=@IdSolicitud;
    SELECT @Despues=(SELECT Asunto,Descripcion,Razon,IdSistema,IdModuloSistema,ModuloAfectado,
        IdTipoCambio,IdPrioridad,IdImpacto,Urgencia,FechaLimite,EmpresaArea,AfectacionActual,
        EstadoDeseado,ConsecuenciaNoHacer,RiesgosIniciales,UsuariosAfectados,DependenciasPrevias,
        CostoEstimadoSolicitado FROM dbo.SolicitudCambio WHERE IdSolicitud=@IdSolicitud
        FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
    EXEC dbo.sp_RegistrarEvento @IdComite, @IdSolicitud, 'EDICION_COMITE', 'SolicitudCambio', @Antes, @Despues, N'Correccion y clasificacion del comite.';
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_AsignarDesarrollador
    @IdSolicitud INT, @IdComite INT, @IdDesarrollador INT, @RamaGit NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.ComiteMiembro cm JOIN dbo.Usuario u ON u.IdUsuario=cm.IdUsuario
        JOIN dbo.Rol r ON r.IdRol=u.IdRol WHERE cm.IdUsuario=@IdComite AND cm.Activo=1 AND u.Activo=1 AND r.Codigo='COMITE')
        THROW 53020, 'Solo el comite puede asignar desarrolladores.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.SolicitudCambio s JOIN dbo.Estado e ON e.IdEstado=s.IdEstado
        WHERE s.IdSolicitud=@IdSolicitud AND e.Codigo='APROBADA')
        THROW 53021, 'Solo se asigna un cambio aprobado.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.Usuario u JOIN dbo.Rol r ON r.IdRol=u.IdRol
        WHERE u.IdUsuario=@IdDesarrollador AND u.Activo=1 AND r.Codigo='EXPERTO')
        THROW 53022, 'El desarrollador debe tener rol EXPERTO y estar activo.', 1;

    DECLARE @Tipo VARCHAR(20), @Base VARCHAR(50), @Prefijo NVARCHAR(80), @Slug NVARCHAR(150), @Actor NVARCHAR(150);
    SELECT @Tipo=tc.Codigo, @Base=i.Base
    FROM dbo.SolicitudCambio s JOIN dbo.TipoCambio tc ON tc.IdTipoCambio=s.IdTipoCambio
    JOIN dbo.vw_IdentificadorCambio i ON i.IdSolicitud=s.IdSolicitud WHERE s.IdSolicitud=@IdSolicitud;
    SET @Prefijo=CASE WHEN @Tipo='EME' THEN N'hotfix/' ELSE N'feature/' END + @Base + N'-';
    IF @RamaGit IS NULL OR LEN(@RamaGit)>150 OR LEFT(@RamaGit,LEN(@Prefijo)) COLLATE Latin1_General_100_BIN2<>@Prefijo COLLATE Latin1_General_100_BIN2
        THROW 53023, 'La rama debe usar el identificador de proyecto, CI y cambio asignado.', 1;
    SET @Slug=SUBSTRING(@RamaGit,LEN(@Prefijo)+1,150);
    IF @Slug=N'' OR @Slug COLLATE Latin1_General_100_BIN2 LIKE N'%[^a-z0-9-]%'
        OR @Slug LIKE N'-%' OR RIGHT(@Slug,1)=N'-' OR @Slug LIKE N'%--%'
        THROW 53023, 'Nombre de rama no valido.', 1;

    SET @Actor=(SELECT Nombre FROM dbo.Usuario WHERE IdUsuario=@IdComite);
    BEGIN TRAN;
    IF NOT EXISTS (SELECT 1 FROM dbo.CicloCambio WHERE IdSolicitud=@IdSolicitud)
        INSERT dbo.CicloCambio(IdSolicitud) VALUES(@IdSolicitud);
    UPDATE dbo.CicloCambio SET IdImplementador=@IdDesarrollador, FechaAsignacion=SYSDATETIME(), RamaGit=@RamaGit
      WHERE IdSolicitud=@IdSolicitud;
    EXEC dbo.sp_CambiarEstado @IdSolicitud=@IdSolicitud,@Codigo='ASIGNADA',@IdUsuario=@IdComite,@Actor=@Actor,@Comentario=N'Asignado a desarrollador. Rama registrada.';
    EXEC dbo.sp_RegistrarEvento @IdComite,@IdSolicitud,'ASIGNACION','CicloCambio',NULL,NULL,@RamaGit;
    COMMIT;
END;
GO

CREATE OR ALTER VIEW dbo.vw_AuditoriaCambios
AS
SELECT s.IdSolicitud, i.Base AS CodigoCambio, s.CodigoCambio AS CodigoInterno,
       i.CodigoProyecto, i.CodigoElemento, s.Asunto, sis.Nombre AS Proyecto,
       ci.Nombre AS ElementoConfiguracion, s.ModuloAfectado AS Modulo,
       LEFT(tc.Codigo,3) AS TipoCodigo, tc.Nombre AS TipoCambio, p.Nombre AS Prioridad,
       CASE s.Urgencia WHEN 1 THEN N'Baja' WHEN 2 THEN N'Media' WHEN 3 THEN N'Alta' ELSE N'No indicada' END AS Urgencia,
       CASE s.IdImpacto WHEN 1 THEN N'Bajo' WHEN 2 THEN N'Medio' WHEN 3 THEN N'Alto' ELSE N'No indicado' END AS Impacto,
       e.Codigo AS EstadoCodigo, e.Nombre AS Estado,
       CAST(CASE WHEN e.Codigo='CANCELADA' THEN 1 ELSE 0 END AS BIT) AS Cancelado,
       CAST(CASE WHEN c.ResultadoCierre='EXITOSO' THEN 1 ELSE 0 END AS BIT) AS ExitosoCerrado,
       c.IdImplementador AS IdDesarrollador, dev.Nombre AS Desarrollador,
       s.IdSolicitante, COALESCE(u.Nombre,s.SolicitanteNombre) AS Solicitante,
       s.FechaEnvio, c.FechaAsignacion, c.FechaCierre, c.ResultadoCierre
FROM dbo.SolicitudCambio s JOIN dbo.vw_IdentificadorCambio i ON i.IdSolicitud=s.IdSolicitud
JOIN dbo.Estado e ON e.IdEstado=s.IdEstado JOIN dbo.Sistema sis ON sis.IdSistema=s.IdSistema
JOIN dbo.TipoCambio tc ON tc.IdTipoCambio=s.IdTipoCambio JOIN dbo.Prioridad p ON p.IdPrioridad=s.IdPrioridad
LEFT JOIN dbo.ModuloSistema ci ON ci.IdModulo=s.IdModuloSistema
LEFT JOIN dbo.Usuario u ON u.IdUsuario=s.IdSolicitante
LEFT JOIN dbo.CicloCambio c ON c.IdSolicitud=s.IdSolicitud
LEFT JOIN dbo.Usuario dev ON dev.IdUsuario=c.IdImplementador;
GO

CREATE OR ALTER PROCEDURE dbo.sp_RegistrarImplementacion
    @IdSolicitud INT, @IdUsuario INT, @VersionLiberada NVARCHAR(50),
    @EnlaceGit NVARCHAR(400) = NULL, @Notas NVARCHAR(2000) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.SolicitudCambio s JOIN dbo.Estado e ON e.IdEstado=s.IdEstado
        WHERE s.IdSolicitud=@IdSolicitud AND e.Codigo='EN_IMPLEMENTACION')
        THROW 52002, 'La solicitud no esta en implementacion.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.CicloCambio WHERE IdSolicitud=@IdSolicitud AND IdImplementador=@IdUsuario)
        THROW 52009, 'Solo el desarrollador asignado puede registrar la implementacion.', 1;
    IF NULLIF(LTRIM(RTRIM(@VersionLiberada)),N'') IS NULL
        THROW 52003, 'Indica la version liberada.', 1;
    IF EXISTS (SELECT 1 FROM dbo.TareaImplementacion WHERE IdSolicitud=@IdSolicitud AND Estado='PENDIENTE')
        THROW 52014, 'Completa todas las tareas o justifica por que no aplican antes de enviar a revision.', 1;
    DECLARE @Actor NVARCHAR(150)=(SELECT Nombre FROM dbo.Usuario WHERE IdUsuario=@IdUsuario);
    DECLARE @Tag NVARCHAR(80)=CASE WHEN LEFT(LTRIM(RTRIM(@VersionLiberada)),1)=N'v'
        THEN LTRIM(RTRIM(@VersionLiberada)) ELSE N'v'+LTRIM(RTRIM(@VersionLiberada)) END;
    DECLARE @Despues NVARCHAR(MAX);
    SELECT @Despues=(SELECT @VersionLiberada AS VersionLiberada,@Tag AS TagRelease,@EnlaceGit AS EnlaceGit FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
    BEGIN TRAN;
    UPDATE dbo.CicloCambio SET FechaImplementacion=SYSDATETIME(),
        VersionLiberada=LTRIM(RTRIM(@VersionLiberada)), TagRelease=@Tag,
        EnlaceGit=NULLIF(LTRIM(RTRIM(@EnlaceGit)),N''),
        NotasImplementacion=NULLIF(LTRIM(RTRIM(@Notas)),N'')
    WHERE IdSolicitud=@IdSolicitud;
    EXEC dbo.sp_RegistrarEvento @IdUsuario,@IdSolicitud,'IMPLEMENTACION_REGISTRADA','CicloCambio',NULL,@Despues,N'Implementacion registrada.';
    EXEC dbo.sp_CambiarEstado @IdSolicitud=@IdSolicitud,@Codigo='EN_REVISION',@IdUsuario=@IdUsuario,
        @Actor=@Actor,@Comentario=N'Implementacion terminada. Version y etiqueta registradas.';
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_RegistrarRevision
    @IdSolicitud INT,@IdUsuario INT,@CambioRealizado BIT,@RevisionTecnica BIT,
    @ProcesoSeguido BIT,@CambioRegistrado BIT,@RelacionadosActualizados BIT,
    @Observaciones NVARCHAR(2000)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.ComiteMiembro cm JOIN dbo.Usuario u ON u.IdUsuario=cm.IdUsuario
        JOIN dbo.Rol r ON r.IdRol=u.IdRol WHERE cm.IdUsuario=@IdUsuario AND cm.Activo=1 AND u.Activo=1 AND r.Codigo='COMITE')
        THROW 52100, 'Solo el comite puede registrar la revision posterior.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.SolicitudCambio s JOIN dbo.Estado e ON e.IdEstado=s.IdEstado
        WHERE s.IdSolicitud=@IdSolicitud AND e.Codigo='EN_REVISION')
        THROW 52004, 'La solicitud no esta en revision.', 1;
    DECLARE @Antes NVARCHAR(MAX),@Despues NVARCHAR(MAX);
    BEGIN TRAN;
    SELECT @Antes=(SELECT AudCambioRealizado,AudRevisionTecnica,AudProcesoSeguido,AudCambioRegistrado,
        AudRelacionadosActualizados,ObservacionesRevision FROM dbo.CicloCambio WHERE IdSolicitud=@IdSolicitud
        FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
    UPDATE dbo.CicloCambio SET IdRevisor=@IdUsuario,FechaRevision=SYSDATETIME(),
        AudCambioRealizado=@CambioRealizado,AudRevisionTecnica=@RevisionTecnica,
        AudProcesoSeguido=@ProcesoSeguido,AudCambioRegistrado=@CambioRegistrado,
        AudRelacionadosActualizados=@RelacionadosActualizados,
        ObservacionesRevision=NULLIF(LTRIM(RTRIM(@Observaciones)),N'')
    WHERE IdSolicitud=@IdSolicitud;
    SELECT @Despues=(SELECT AudCambioRealizado,AudRevisionTecnica,AudProcesoSeguido,AudCambioRegistrado,
        AudRelacionadosActualizados,ObservacionesRevision FROM dbo.CicloCambio WHERE IdSolicitud=@IdSolicitud
        FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
    EXEC dbo.sp_RegistrarEvento @IdUsuario,@IdSolicitud,'REVISION_POSTIMPLEMENTACION','CicloCambio',@Antes,@Despues,N'Revision y controles post-implementacion.';
    COMMIT;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_VotoComite_Auditar
ON dbo.VotoComite
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.AuditoriaEvento
        (IdUsuario,NombreUsuario,RolUsuario,IdSolicitud,CodigoCambio,Accion,Entidad,Antes,Despues,Detalle)
    SELECT n.IdUsuario,u.Nombre,r.Codigo,n.IdSolicitud,i.Base,
        CASE WHEN d.IdVoto IS NULL THEN 'VOTO_REGISTRADO' ELSE 'VOTO_ACTUALIZADO' END,
        'VotoComite',
        CASE WHEN d.IdVoto IS NULL THEN NULL ELSE (SELECT d.Voto,d.Comentario FOR JSON PATH,WITHOUT_ARRAY_WRAPPER) END,
        (SELECT n.Voto,n.Comentario FOR JSON PATH,WITHOUT_ARRAY_WRAPPER),
        N'Voto del comite en ronda '+CONVERT(NVARCHAR(3),n.Ronda)
    FROM inserted n
    LEFT JOIN deleted d ON d.IdVoto=n.IdVoto
    JOIN dbo.Usuario u ON u.IdUsuario=n.IdUsuario
    JOIN dbo.Rol r ON r.IdRol=u.IdRol
    JOIN dbo.vw_IdentificadorCambio i ON i.IdSolicitud=n.IdSolicitud;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_DecisionComite_Auditar
ON dbo.DecisionComite
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.AuditoriaEvento
        (IdUsuario,NombreUsuario,RolUsuario,IdSolicitud,CodigoCambio,Accion,Entidad,Despues,Detalle)
    SELECT n.IdPrincipal,u.Nombre,r.Codigo,n.IdSolicitud,i.Base,'DECISION_FORMALIZADA','DecisionComite',
        (SELECT n.Resultado,n.Justificacion,n.Condiciones,n.VersionPrevista,n.VotosAprobar,
                n.VotosRechazar,n.VotosModificar,n.TotalIntegrantes FOR JSON PATH,WITHOUT_ARRAY_WRAPPER),
        N'Decision registrada por la persona principal del comite.'
    FROM inserted n JOIN dbo.Usuario u ON u.IdUsuario=n.IdPrincipal
    JOIN dbo.Rol r ON r.IdRol=u.IdRol
    JOIN dbo.vw_IdentificadorCambio i ON i.IdSolicitud=n.IdSolicitud;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_HistorialEstado_Auditar
ON dbo.HistorialEstado
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.AuditoriaEvento
        (IdUsuario,NombreUsuario,RolUsuario,IdSolicitud,CodigoCambio,Accion,Entidad,Antes,Despues,Detalle)
    SELECT n.IdUsuario,COALESCE(u.Nombre,n.Actor,N'Sistema'),r.Codigo,n.IdSolicitud,i.Base,
        'CAMBIO_ESTADO','SolicitudCambio',
        CASE WHEN previo.Codigo IS NULL THEN NULL ELSE
            (SELECT previo.Codigo AS Codigo,previo.Nombre AS Nombre FOR JSON PATH,WITHOUT_ARRAY_WRAPPER) END,
        (SELECT actual.Codigo,actual.Nombre FOR JSON PATH,WITHOUT_ARRAY_WRAPPER),n.Comentario
    FROM inserted n
    JOIN dbo.Estado actual ON actual.IdEstado=n.IdEstado
    JOIN dbo.vw_IdentificadorCambio i ON i.IdSolicitud=n.IdSolicitud
    LEFT JOIN dbo.Usuario u ON u.IdUsuario=n.IdUsuario
    LEFT JOIN dbo.Rol r ON r.IdRol=u.IdRol
    OUTER APPLY (
        SELECT TOP (1) e.Codigo,e.Nombre FROM dbo.HistorialEstado h
        JOIN dbo.Estado e ON e.IdEstado=h.IdEstado
        WHERE h.IdSolicitud=n.IdSolicitud AND h.IdHistorial<n.IdHistorial
        ORDER BY h.IdHistorial DESC
    ) previo
    WHERE previo.Codigo IS NOT NULL;
END;
GO

PRINT 'UtaFlow: correccion integral del comite y auditoria aplicada.';
GO
