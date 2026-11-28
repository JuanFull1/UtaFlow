using System.ComponentModel.DataAnnotations;
using System.Globalization;

namespace UtaFlow.Application.Solicitudes;

[AttributeUsage(AttributeTargets.Property | AttributeTargets.Field | AttributeTargets.Parameter)]
public sealed class DecimalRangeAttribute : ValidationAttribute
{
    private readonly decimal minimo;
    private readonly decimal maximo;

    public DecimalRangeAttribute(string minimo, string maximo)
    {
        this.minimo = decimal.Parse(minimo, CultureInfo.InvariantCulture);
        this.maximo = decimal.Parse(maximo, CultureInfo.InvariantCulture);
        ErrorMessage = "El valor debe estar dentro del rango permitido.";
    }

    public override bool IsValid(object? value) =>
        value is null || value is decimal numero && numero >= minimo && numero <= maximo;
}
