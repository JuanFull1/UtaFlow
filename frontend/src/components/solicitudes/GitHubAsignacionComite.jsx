
import { useEffect, useState } from 'react'
import { apiAutenticada } from '../../services/authService.js'
import { mostrarAviso, confirmarAccion } from '../../services/avisosUI.js'
import { AvatarGitHub } from './AuditoriaUI.jsx'
import './AuditoriaModulo.css'

const BASE = '/api/github/asignaciones'

function cuentaVinculada(usuario, cuentas) {
  return cuentas.find(
    (cuenta) =>
      usuario.gitHubId != null &&
      String(cuenta.id) === String(usuario.gitHubId)
  ) || null
}

export default function GitHubAsignacionComite({
  idSolicitud,
  estado,
  onAsignado,
}) {
  const [opciones, setOpciones] = useState(null)
  const [asignacion, setAsignacion] = useState(null)
  const [idDesarrollador, setIdDesarrollador] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [cargando, setCargando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [errorRegistro, setErrorRegistro] = useState('')
  const [errorOpciones, setErrorOpciones] = useState('')
  const [recarga, setRecarga] = useState(0)

  // Ambas listas se consultan inmediatamente.
  useEffect(() => {
    let activo = true

    Promise.allSettled([
      apiAutenticada(`${BASE}/${idSolicitud}`),
      apiAutenticada(`${BASE}/opciones`),
    ]).then(([registro, catalogo]) => {
      if (!activo) return

      if (registro.status === 'fulfilled') {
        setAsignacion(registro.value?.asignacion || null)
        setErrorRegistro('')
      } else if (registro.reason?.status === 404) {
        setAsignacion(null)
        setErrorRegistro('')
      } else {
        setErrorRegistro(
          `No se pudo verificar la asignación existente (HTTP ${
            registro.reason?.status || 'desconocido'
          }).`
        )
      }

      if (catalogo.status === 'fulfilled') {
        setOpciones(catalogo.value)
        setErrorOpciones('')
      } else {
        setErrorOpciones(
          'No se pudo cargar el listado de colaboradores.'
        )
      }

      setCargando(false)
    })

    return () => {
      activo = false
    }
  }, [idSolicitud, recarga])

  const cuentas = opciones?.cuentas || []
  const desarrolladores = opciones?.desarrolladores || []

  const personas = desarrolladores.filter((usuario) => {
    const cuenta = cuentaVinculada(usuario, cuentas)
    const termino = busqueda.trim().toLowerCase()

    return `${usuario.nombre} ${usuario.rol} ${cuenta?.login || ''}`
      .toLowerCase()
      .includes(termino)
  })

  const seleccionado = desarrolladores.find(
    (usuario) => String(usuario.id) === idDesarrollador
  )

  const cuentaSeleccionada = seleccionado
    ? cuentaVinculada(seleccionado, cuentas)
    : null

  const cuentaAsignada = cuentas.find(
    (cuenta) =>
      String(cuenta.id) === String(asignacion?.gitHubId)
  )

  const permiteAsignar = Boolean(
    estado === 'APROBADA' &&
    !asignacion &&
    !errorRegistro &&
    !errorOpciones &&
    cuentaSeleccionada &&
    !ocupado
  )

  async function asignar(evento) {
    evento.preventDefault()

    if (!permiteAsignar) {
      mostrarAviso({
        tipo: 'error',
        titulo: 'No se puede asignar',
        mensaje:
          'Verifica la asignación actual y el vínculo GitHub del desarrollador.',
      })
      return
    }

    const confirmar = await confirmarAccion({
      titulo: 'Asignar desarrollador',
      mensaje:
        `${seleccionado.nombre} (@${cuentaSeleccionada.login}) ` +
        'será responsable de este cambio.',
      textoConfirmar: 'Confirmar asignación',
    })

    if (!confirmar) return

    setOcupado(true)

    try {
      const respuesta = await apiAutenticada(
        `${BASE}/${idSolicitud}`,
        {
          method: 'POST',
          body: {
            idDesarrollador: Number(idDesarrollador),
            loginGitHub: cuentaSeleccionada.login,
          },
        }
      )

      setAsignacion(respuesta?.asignacion || null)
      onAsignado?.()

      mostrarAviso({
        titulo: 'Asignación registrada',
        mensaje:
          respuesta?.mensaje ||
          'El desarrollador quedó asignado al cambio.',
      })
    } catch (error) {
      mostrarAviso({
        tipo: 'error',
        titulo: 'No se pudo asignar',
        mensaje: error.message || 'No se pudo registrar la asignación.',
      })
    } finally {
      setOcupado(false)
    }
  }

  return (
    <section className="uf-asignacion">
      <div className="uf-asignacion-encabezado">
        <div>
          <span className="uf-etiqueta-etapa">
            RESPONSABLE DEL CAMBIO
          </span>

          <h3>Desarrollo y asignación</h3>

          <p>
            Colaboradores de UtaFlow y sus cuentas GitHub verificadas.
          </p>
        </div>

        <span className="uf-asignacion-estado">
          {asignacion ? 'Asignado' : 'Sin asignar'}
        </span>
      </div>

      {cargando && (
        <p role="status">Cargando colaboradores…</p>
      )}

      {errorRegistro && (
        <div className="uf-asignacion-aviso" role="alert">
          {errorRegistro} No se realizará una asignación
          hasta poder consultarla.

          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            onClick={() => {
              setCargando(true)
              setRecarga((n) => n + 1)
            }}
          >
            Reintentar
          </button>
        </div>
      )}

      {errorOpciones && (
        <p className="uf-asignacion-aviso" role="alert">
          {errorOpciones}
        </p>
      )}

      {!cargando && asignacion && (
        <div className="uf-asignacion-hecha">
          <AvatarGitHub
            src={cuentaAsignada?.avatarUrl}
            nombre={asignacion.loginGitHub}
            size={56}
          />

          <div>
            <strong>{asignacion.desarrollador}</strong>
            <span>@{asignacion.loginGitHub}</span>
            <small>
              {asignacion.codigoCambio} · {asignacion.repositorio}
            </small>
            <small>
              Asignado por {asignacion.asignadoPor || 'Comité'}
            </small>
          </div>
        </div>
      )}

      {!cargando && !asignacion && opciones && (
        <>
          <label className="uf-asignacion-buscar">
            <span>Buscar integrante</span>

            <input
              className="form-control"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Nombre o usuario GitHub"
            />
          </label>

          <div className="uf-asignacion-personas">
            {personas.map((usuario) => {
              const cuenta = cuentaVinculada(usuario, cuentas)
              const activo =
                idDesarrollador === String(usuario.id)

              return (
                <button
                  type="button"
                  key={usuario.id}
                  className={
                    'uf-asignacion-persona ' +
                    (activo ? 'activo' : '')
                  }
                  aria-pressed={activo}
                  disabled={
                    ocupado || estado !== 'APROBADA'
                  }
                  onClick={() =>
                    setIdDesarrollador(String(usuario.id))
                  }
                >
                  <AvatarGitHub
                    src={cuenta?.avatarUrl}
                    nombre={usuario.nombre}
                    size={45}
                  />

                  <span className="uf-asignacion-persona-info">
                    <strong>{usuario.nombre}</strong>

                    <small>
                      {usuario.rol} ·{' '}
                      {cuenta
                        ? `@${cuenta.login}`
                        : 'GitHub sin vincular'}
                    </small>
                  </span>

                  <span className="uf-asignacion-marca">
                    {activo ? '✓' : ''}
                  </span>
                </button>
              )
            })}
          </div>

          {!personas.length && (
            <p className="text-muted">
              No hay integrantes para esta búsqueda.
            </p>
          )}

          <div className="uf-asignacion-cuentas">
            <h4>Colaboradores del repositorio</h4>

            <p>
              Se cargan automáticamente. Estar en esta lista
              no significa que la cuenta esté vinculada
              a un usuario de UtaFlow.
            </p>

            <div className="uf-asignacion-usuarios">
              {cuentas.map((cuenta) => (
                <div
                  className="uf-asignacion-usuario"
                  key={cuenta.id}
                >
                  <AvatarGitHub
                    src={cuenta.avatarUrl}
                    nombre={cuenta.login}
                    size={33}
                  />

                  <span>@{cuenta.login}</span>
                </div>
              ))}

              {!cuentas.length && (
                <small>No hay colaboradores disponibles.</small>
              )}
            </div>
          </div>

          {seleccionado && !cuentaSeleccionada && (
            <p className="uf-asignacion-aviso" role="status">
              Este integrante aún no tiene una cuenta GitHub
              verificada en UtaFlow. Debe vincular su cuenta
              antes de ser asignado.
            </p>
          )}

          {estado === 'APROBADA' && (
            <form
              onSubmit={asignar}
              className="uf-asignacion-acciones"
            >
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!permiteAsignar}
              >
                {ocupado
                  ? 'Asignando…'
                  : 'Confirmar asignación'}
              </button>
            </form>
          )}
        </>
      )}
    </section>
  )
}


