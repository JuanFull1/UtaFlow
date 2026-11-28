using System.ComponentModel.DataAnnotations;

namespace UtaFlow.Application.Solicitudes;

public sealed class CrearTareaRequest
{
    [Required, StringLength(300, MinimumLength = 5)] public string Descripcion { get; set; } = "";
    [Required, RegularExpression("^(CODIGO|PRUEBA|DESPLIEGUE|BD|DOCUMENTACION|REVISION)$")] public string Tipo { get; set; } = "";
    [Range(1, int.MaxValue)] public int IdResponsable { get; set; }
}

public sealed class CompletarTareaRequest
{
    [StringLength(400)] public string? Evidencia { get; set; }
    public bool NoAplica { get; set; }
}

public sealed class ConfirmarRamaRequest
{
    [Required, RegularExpression(@"^https://github\.com/[^/]+/[^/]+/pull/\d+/?$")] public string PullRequestUrl { get; set; } = "";
}

public sealed class CancelarCambioRequest
{
    [Required, StringLength(1000, MinimumLength = 10)] public string Motivo { get; set; } = "";
}

public sealed record FiltroEventos(string? Usuario, int? IdUsuario, string? Accion, string? Tipo,
    string? Estado, string? Codigo, DateOnly? Desde, DateOnly? Hasta, int Pagina, int Tamano);

public sealed record FiltroCambios(string? Tipo, string? Estado, string? Desarrollador, DateOnly? Desde, DateOnly? Hasta);
