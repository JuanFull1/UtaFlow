# UtaFlow

Sistema de gestión de solicitudes y control de cambios para proyectos de software. El flujo actual está preparado para EcuaRutas y permite agregar otros proyectos configurados en el catálogo.

## Puesta en marcha

Requisitos: SQL Server con la base `UtaFlow`, .NET SDK 10 y Node.js compatible con el frontend.

1. Configura `ConnectionStrings__UtaFlow`, `Jwt__SigningKey` (Base64, al menos 32 bytes) y `Cors__FrontendOrigin` como variables de entorno o en `appsettings.Development.json` local, ignorado por Git.
2. Comprueba SQL y levanta la API:

   ```powershell
   dotnet run --project backend/tools/UtaFlow.AuthTool -- check-db
   dotnet run --project backend/UtaFlow.Api --launch-profile https
   ```

3. En otra terminal instala dependencias y levanta el frontend:

   ```powershell
   cd frontend
   npm install
   # En frontend/.env.local: VITE_API_BASE_URL=https://localhost:7003
   npm run dev
   ```

La API local usa `https://localhost:7003` y el frontend `http://localhost:5173`. Configura `VITE_API_BASE_URL` en `frontend/.env.local` de acuerdo con la dirección de la API. Detalles de credenciales y seguridad local: [autenticación backend](docs/autenticacion-backend.md).

## Gestión diaria

Consulta [la guía de gestión de cambios](docs/gestion-de-cambios.md) para roles, etapas, criterios de decisión, auditoría, elementos de configuración, códigos, ramas, commits, PR y liberaciones. El orden completo de migraciones está en esa guía.

## Estado de integración GitHub

EcuaRutas todavía no tiene repositorio GitHub. UtaFlow no consulta por error el repositorio del propio sistema. Las ramas se generan dentro de UtaFlow con el identificador del cambio; la consulta y verificación de PR queda pendiente hasta configurar el repositorio del proyecto mediante `GitHub__Repositorio=organizacion/repositorio` y reiniciar la API.
