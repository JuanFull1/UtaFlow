using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;

namespace UtaFlow.Api.Authentication;

public sealed class ApiExceptionHandler(ILogger<ApiExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken cancellationToken)
    {
        var status = exception is SqlException ? StatusCodes.Status503ServiceUnavailable : StatusCodes.Status500InternalServerError;
        logger.LogError(
            "Solicitud {TraceId} fallo: {ExceptionType}; codigo SQL {SqlCode}; traza {StackTrace}.",
            context.TraceIdentifier, exception.GetType().Name,
            (exception as SqlException)?.Number, exception.StackTrace);
        context.Response.StatusCode = status;
        context.Response.Headers.CacheControl = "no-store";
        var details = new ProblemDetails
        {
            Status = status,
            Title = status == 503 ? "Servicio de autenticacion temporalmente no disponible." : "No fue posible procesar la solicitud."
        };
        details.Extensions["traceId"] = context.TraceIdentifier;
        await context.Response.WriteAsJsonAsync(details, cancellationToken);
        return true;
    }
}
