using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace UtaFlow.Application.Solicitudes;

public static class RamaGitBuilder
{
    public static readonly Regex Valida =
        new(@"^(feature|hotfix)/[A-Z][A-Z0-9]{1,5}-[A-Z][A-Z0-9]{1,5}-\d{4,}-[a-z0-9]+(-[a-z0-9]+)*$", RegexOptions.Compiled);

    public static string Construir(string codigoCambio, string asunto, bool esEmergencia)
    {
        var prefijo = esEmergencia ? "hotfix" : "feature";
        var rama = $"{prefijo}/{codigoCambio}-{Slug(asunto)}";

        return rama.Length > 150 ? rama[..150].TrimEnd('-') : rama;
    }

    public static string Slug(string texto)
    {
        var sinTildes = new StringBuilder();

        foreach (var c in texto.Normalize(NormalizationForm.FormD))
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                sinTildes.Append(c);
        }

        var limpio = Regex.Replace(sinTildes.ToString().ToLowerInvariant(), "[^a-z0-9]+", "-")
            .Trim('-');

        if (limpio.Length == 0) return "cambio";

        return limpio.Length > 50 ? limpio[..50].TrimEnd('-') : limpio;
    }
}
