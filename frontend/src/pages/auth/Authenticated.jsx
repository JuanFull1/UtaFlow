import GitHubVinculoPerfil from '../../components/github/GitHubVinculoPerfil.jsx'
import { useAuth } from '../../context/AuthContext.js'

import AuthenticatedComite from './AuthenticatedComite.jsx'
import PanelExperto from './PanelExperto.jsx'
import AvisosGlobales from '../../components/common/AvisosGlobales.jsx'

export default function Authenticated() {
  const { usuario } = useAuth()

  let contenido

  if (!usuario) {
    contenido = (
      <main className="container py-5">
        <p>Debes iniciar sesión.</p>
      </main>
    )
  } else if (usuario.rol === 'COMITE') {
    contenido = <AuthenticatedComite />
  } else if (usuario.rol === 'EXPERTO') {
    contenido = <PanelExperto />
  } else {
    contenido = (
      <main className="container py-5">
        <div className="alert alert-danger">
          Este usuario no tiene permiso para
          acceder al panel de solicitudes.
        </div>
      </main>
    )
  }

  return (
    <>
      {contenido}

      {usuario &&
        ['COMITE', 'EXPERTO'].includes(usuario.rol) && (
          <GitHubVinculoPerfil key={usuario.id} />
        )}
      <AvisosGlobales />
    </>
  )
}
