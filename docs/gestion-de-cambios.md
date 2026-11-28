# Operación de gestión de cambios

## Alcance y responsables

UtaFlow gestiona cambios de proyectos de software. El catálogo inicial deja activo EcuaRutas; sus componentes son elementos de configuración (CI) que pueden relacionarse para identificar dependencias. La información técnica detallada se incorpora según avanza la solicitud, no se exige al usuario final.

- **Solicitante final:** registra proyecto, necesidad, motivo y evidencia disponible. Puede indicar el componente si lo conoce; no debe inventar riesgo, tipo ITIL ni prioridad técnica. La solicitud llega directamente al comité.
- **Experto:** presenta la solicitud interna con contexto técnico, CI/módulo, riesgos, esfuerzo, pruebas, aceptación, despliegue y reversa cuando los conoce. El paquete se guarda con el primer envío. No emite una evaluación independiente de su propio cambio.
- **Comité:** actualmente son Pablo Acuna (principal) y Lucia Mendez. Ambos evalúan y votan; con dos integrantes se requiere acuerdo de ambos. El principal formaliza la decisión colectiva. El comité puede corregir los datos de origen y técnicos mientras el cambio está en revisión, y esas ediciones quedan auditadas.
- **Desarrollador asignado:** ejecuta el plan aprobado y cierra sus tareas con evidencia. El experto que envía el análisis no recibe automáticamente la implementación.
- **Auditor:** consulta la bitácora y reportes; no modifica ni decide cambios.

Un cambio estándar debe tener un procedimiento repetible y previamente autorizado por la organización; no se debe clasificar como estándar solo porque parezca pequeño. Los cambios normales se evalúan antes de autorizarse. Una emergencia requiere riesgo urgente, justificación y revisión posterior. El criterio sigue el propósito de Change Enablement de evaluar riesgo, autorizar y calendarizar cambios: [PeopleCert — Change Enablement](https://www.peoplecert.org/browse-certifications/it-governance-and-service-management/ITIL-1/itil-4-practitioner-change-enablement-3794).

## Flujo de control

1. **Registro:** cada solicitud identifica un proyecto y describe necesidad, motivo, resultado esperado y afectación actual. El código de seguimiento del solicitante es privado.
2. **Enrutamiento:** solicitudes públicas e internas pasan directamente a `EN_COMITE`. El experto puede agregar análisis complementario a una solicitud pública; nunca se obliga al autor experto a volver a evaluar su propio cambio. Si el comité devuelve una solicitud para información, el solicitante experto completa solo lo pedido.
3. **Clasificación y votación del comité:** el comité confirma o corrige tipo ITIL, prioridad, urgencia, impacto y CI; registra la razón de la clasificación y el voto individual. No se cambia a aprobada/rechazada hasta que haya mayoría y el principal formalice el resultado. Con dos integrantes activos, se requieren dos votos coincidentes. La cuenta debe tener rol `COMITE`, estar activa y figurar como miembro activo en Administración → Comité.
4. **Asignación:** una vez aprobada se asigna experto/desarrollador y UtaFlow genera la rama. El comité define una lista ordenada de tareas (código, pruebas, BD, despliegue, documentación o revisión) con responsable.
5. **Implementación:** solo el responsable puede iniciar. Cierra las tareas con una URL/evidencia o explicación de por qué no aplican. La transición a revisión se rechaza si quedan tareas pendientes.
6. **PR y liberación:** registra PR, fusión, versión y etiqueta de release. La verificación automática del PR requiere el repositorio configurado. No se debe marcar la fusión como confirmada basándose solo en una URL.
7. **Revisión posterior y cierre:** comité registra controles de auditoría, resultado exitoso/fallido/incompleto y evidencia. No se considera exitoso si no está fusionado; todo resultado no exitoso debe llevar comentario. Los rechazos y las cancelaciones son estados distintos.

La práctica ITIL orienta el control, pero UtaFlow impone las reglas concretas anteriores mediante sus procedimientos SQL y estados. Si el proceso de EcuaRutas cambia, actualiza reglas y migración, no solo el texto del formulario.

El formulario interno separa los datos que identifican el cambio de su paquete técnico. Título, necesidad, motivo, estado actual/deseado y CI identifican la solicitud; tipo de mantenimiento e ITIL son propuestas; esfuerzo, plan de implementación, reversa, pruebas y criterios de aceptación forman el paquete técnico. El comité tiene autoridad para corregir la clasificación. El usuario final no llena controles técnicos que no conoce.

## Identificadores y trabajo en Git

El identificador público y permanente se forma así:

```text
<PROYECTO>-<CI>-<NÚMERO>
ECR-RUT-0012
```

`ECR` identifica EcuaRutas, `RUT` identifica el CI de Rutas y `0012` es el número secuencial de solicitud. Si no se conoce CI se usa `GEN` hasta que el comité lo clasifique. Este identificador no cambia por ronda, decisión o tipo. `GC-###` y `RFC-...` son códigos internos/legados y no se deben usar en ramas, commits ni PR.

Ramas generadas:

```text
feature/ECR-RUT-0012-ajustar-horarios
hotfix/ECR-AUT-0013-corregir-acceso
```

Se usa `hotfix` únicamente para urgencia de emergencia; otras implementaciones usan `feature`. El título del PR y los mensajes de commit deben incluir el identificador. Convención sugerida:

```text
feat(ECR-RUT-0012): mostrar horarios por ruta
fix(ECR-AUT-0013): validar sesión expirada
```

Los tipos más usados son `feat`, `fix`, `docs`, `test`, `refactor`, `build` y `chore`, con alcance y descripción breve. Es la estructura definida por [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/). No incluir datos personales ni el código privado de seguimiento en Git.

Al publicar una versión, usar etiqueta anotada con SemVer, por ejemplo `v1.4.0`, y ligar esa etiqueta al cierre del cambio. `VersionLiberada` debe coincidir con la versión desplegada y `TagRelease` debe guardar la etiqueta. No reutilizar ni mover una etiqueta ya publicada.

## Elementos de configuración (CMDB)

Un CI representa una pieza del servicio que puede cambiarse o relacionarse: aplicación, módulo, base de datos, API, infraestructura o integración. El catálogo registra código estable, tipo de elemento, ruta del repositorio, versión, ambiente, criticidad y responsable. Las relaciones (`DEPENDE_DE`, `CONTENIDO_EN`, `INTEGRADO_CON`, `REEMPLAZA`) permiten estudiar impacto antes de aprobar. Mantener los CI al nivel útil para decidir; no convertir cada archivo o campo en CI.

El formulario público permite elegir el proyecto y deja el CI opcional. El comité completa el CI del catálogo cuando la descripción no permite identificarlo. En solicitudes internas, el experto puede proponer módulo/CI y el comité confirma la relación. `ModuloAfectado` conserva la descripción comprensible; `IdModuloSistema` enlaza el registro de catálogo.

## Auditoría y preguntas de gestión

La vista **Auditoría de cambios** filtra por rango de fechas, tipo, urgencia, impacto, estado, resultado, solicitante y desarrollador. El informe calcula sobre solicitudes únicas, no sobre cantidad de eventos. Ejemplos:

- “¿Cuántos cambios estándar se enviaron ayer?”: tipo `EST` y un día de fecha de envío.
- “¿Cuántos terminaron exitosamente esta semana?”: resultado `EXITOSO` y el rango semanal.
- “¿Qué cambios tocó esta persona?”: buscar nombre en solicitante/desarrollador; en Bitácora filtrar usuario, acción y código.

La Bitácora guarda eventos con actor, rol, fecha, cambio, acción, entidad y valores antes/después cuando aplica. Una solicitud rechazada no es una cancelación; una solicitud abierta tampoco es un cierre fallido. La tasa de éxito debe calcularse sobre cierres, no sobre todos los cambios.

## Preparar el repositorio de EcuaRutas

Mientras no exista el repositorio, UtaFlow puede generar el identificador y sugerir la rama, pero la consulta de commits y la verificación de PR quedan pendientes. Cuando el responsable cree el repositorio:

1. Configura `GitHub__Repositorio=organizacion/repositorio` en el entorno de la API (no en el frontend) y reinicia el backend.
2. Asegura que el repo sea el de EcuaRutas y que el desarrollador tenga permiso para crear ramas y PR.
3. Crea PR hacia la rama principal y exige revisión, checks y enlace al identificador estable.
4. Confirma que el PR se fusionó antes de cerrar como exitoso.

La rama principal (`main` inicialmente) y la URL del repo se almacenan además en el catálogo `Sistema`; la integración HTTP actual usa una configuración común de GitHub y deberá pasar a resolución por proyecto antes de activar más de un repositorio distinto.

## Aplicación de base de datos

Sobre una base ya existente, no vuelvas a ejecutar el script inicial 01. Ejecuta los scripts numerados en orden y detente si SQL devuelve error:

```powershell
2..15 | ForEach-Object {
  $script = Get-ChildItem database -Filter ('{0:D2}_*.sql' -f $_) | Select-Object -First 1
  if ($script) { sqlcmd -S '.\SQLEXPRESS' -d UtaFlow -E -i $script.FullName -b -I -C; if ($LASTEXITCODE -ne 0) { throw "Falló $($script.Name)" } }
}
```

Para una base nueva, crea primero una base vacía y ejecuta el script 01 una sola vez; luego ejecuta del 02 al 15. Las migraciones 14 y 15 se aplicaron a la base local durante la entrega anterior. El flujo directo se implementa en el script 08; si la base fue actualizada en otro orden o las solicitudes siguen naciendo como `ENVIADA`, vuelve a ejecutar `database/08_UtaFlow_ModulosYFlujoDirecto.sql` después del resto de scripts. Verifica en Administración → Usuarios que las dos cuentas acordadas aparezcan como integrantes activos del comité. No basta con que el rol visible sea `COMITE`: la API exige membresía activa.

## Límites actuales

- Repositorio de EcuaRutas aún no existe; la verificación real de PR no está habilitada.
- El catálogo tiene estructura para varios proyectos y CI, pero la activación/carga de nuevos proyectos se gestiona en SQL y requiere definir administración de catálogos en una siguiente entrega.
- La decisión es interna a UtaFlow. La aplicación no crea ramas, commits, PR ni etiquetas de GitHub; registra y verifica el proceso.
