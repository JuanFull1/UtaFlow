using System.ComponentModel.DataAnnotations;

namespace UtaFlow.Application.Solicitudes;

public sealed class AsignacionRequest
{
    [Range(1, int.MaxValue)]
    public int IdDesarrollador { get; set; }
}

public sealed class ImplementacionRequest
{
    [Required, StringLength(50, MinimumLength = 1)]
    public string VersionLiberada { get; set; } = "";

    [StringLength(400)]
    [RegularExpression(@"^https?://\S+$", ErrorMessage = "El enlace debe empezar con http:// o https://")]
    public string? EnlaceGit { get; set; }

    [StringLength(2000)]
    public string? Notas { get; set; }
}

public sealed class RevisionRequest
{
    public bool CambioRealizado { get; set; }
    public bool RevisionTecnica { get; set; }
    public bool ProcesoSeguido { get; set; }
    public bool CambioRegistrado { get; set; }
    public bool RelacionadosActualizados { get; set; }

    [StringLength(2000)]
    public string? Observaciones { get; set; }
}

public sealed class CierreRequest
{
    [Required]
    public string Resultado { get; set; } = "";

    [StringLength(1000)]
    public string? Comentario { get; set; }
}

public sealed record DatosRama(string CodigoCambio, string Asunto, string TipoCodigo);

public sealed record FiltroAuditoria(
    DateOnly? Desde,
    DateOnly? Hasta,
    string? Tipo,
    string? Urgencia,
    int? DesarrolladorId,
    string? Persona = null,
    string? Impacto = null,
    string? Estado = null,
    string? Resultado = null);

public sealed class EditarSolicitudComiteRequest
{
    [Required, StringLength(200, MinimumLength = 5)]
    public string Asunto { get; set; } = "";

    [Required, StringLength(4000, MinimumLength = 10)]
    public string Descripcion { get; set; } = "";

    [StringLength(500)] public string? Razon { get; set; }

    [Range(1, int.MaxValue)]
    public int IdSistema { get; set; }

    public int? IdModuloSistema { get; set; }

    [StringLength(150)] public string? ModuloAfectado { get; set; }

    [Range(1, int.MaxValue)]
    public int IdTipoCambio { get; set; }

    [Range(1, int.MaxValue)]
    public int IdPrioridad { get; set; }

    [Range(1, 3)] public int? IdImpacto { get; set; }
    [Range(1, 3)] public int? Urgencia { get; set; }
    public DateOnly? FechaLimite { get; set; }
    [StringLength(150)] public string? EmpresaArea { get; set; }
    [StringLength(1000)] public string? AfectacionActual { get; set; }
    [StringLength(2000)] public string? EstadoDeseado { get; set; }
    [StringLength(1000)] public string? ConsecuenciaNoHacer { get; set; }
    [StringLength(1000)] public string? RiesgosIniciales { get; set; }
    [StringLength(300)] public string? UsuariosAfectados { get; set; }
    [StringLength(1000)] public string? DependenciasPrevias { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal? CostoEstimadoSolicitado { get; set; }
}
