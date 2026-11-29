import { useEffect, useState } from 'react'
import { apiAutenticada } from '../../services/authService.js'

function GitHubIcon() {
  return (
    <svg
      width="25"
      height="25"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58v-2.23c-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.23 1.84 1.23 1.07 1.83 2.81 1.3 3.5.99.11-.78.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.23-3.22-.12-.3-.53-1.52.12-3.17 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.65 1.65.24 2.87.12 3.17.76.84 1.22 1.91 1.22 3.22 0 4.61-2.81 5.62-5.49 5.92.43.37.81 1.1.81 2.22v3.31c0 .32.22.69.83.57C20.56 21.79 24 17.3 24 12 24 5.37 18.63 0 12 0z" />
    </svg>
  )
}

function Enlace({ url, children }) {
  if (!url?.startsWith('https://github.com/')) {
    return <span>{children}</span>
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
    </a>
  )
}

export default function GitHubTrazabilidadPanel({
  idSolicitud,
}) {
  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [vista, setVista] = useState('issues')
  const [pagina, setPagina] = useState(1)

  useEffect(() => {
    let activo = true

    apiAutenticada(
      `/api/github/trazabilidad/${idSolicitud}`
    )
      .then((resultado) => {
        if (activo) setDatos(resultado)
      })
      .catch((e) => {
        if (activo) {
          setDatos(null)
          setError(e.message || 'No se pudo consultar GitHub.')
        }
      })
      .finally(() => {
        if (activo) setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [idSolicitud, revision])

  const asignacion = datos?.asignacion
  const issues = datos?.issues || []
  const prs = datos?.pullRequests || []
  const commits = datos?.commits || []

  const registros = vista === 'issues'
    ? issues
    : vista === 'prs'
      ? prs
      : commits

  const tamano = 6
  const totalPaginas = Math.max(
    1,
    Math.ceil(registros.length / tamano)
  )

  const paginaActual = Math.min(pagina, totalPaginas)

  const visibles = registros.slice(
    (paginaActual - 1) * tamano,
    paginaActual * tamano
  )

  function actualizar() {
    setError('')
    setCargando(true)
    setPagina(1)
    setRevision((anterior) => anterior + 1)
  }

  return (
    <section className="ua-box mt-3">
      <div className="ua-heading">
        <div className="d-flex align-items-center gap-3">
          <GitHubIcon />

          <div>
            <h3 className="h5 mb-1">
              Evidencia de implementación
            </h3>

            <small className="text-muted">
              Trazabilidad del cambio en GitHub
            </small>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-outline-primary btn-sm"
          disabled={cargando}
          onClick={actualizar}
        >
          {cargando ? 'Consultando…' : 'Actualizar evidencia'}
        </button>
      </div>

      {error && (
        <div className="alert alert-warning mt-3">
          {error}
        </div>
      )}

      {cargando && (
        <p className="small text-muted mt-3">
          Consultando la actividad de esta solicitud...
        </p>
      )}

      {!cargando && datos?.asignada === false && (
        <div className="alert alert-light mt-3">
          Esta solicitud todavía no tiene un desarrollador
          asignado.
        </div>
      )}

      {!cargando && datos?.asignada && (
        <>
          <div className="d-flex flex-wrap align-items-center gap-3 border rounded p-3 mt-3">
            <div className="flex-grow-1">
              <small className="text-muted d-block">
                Desarrollador asignado
              </small>

              <strong>
                {asignacion?.desarrollador}
              </strong>

              <div>
                <Enlace
                  url={`https://github.com/${asignacion?.loginGitHub}`}
                >
                  @{asignacion?.loginGitHub}
                </Enlace>
              </div>
            </div>

            <div>
              <small className="text-muted d-block">
                Identificador
              </small>

              <strong>{datos.codigo}</strong>
            </div>
          </div>

          <div className="border rounded p-3 mt-3">
            <div className="d-flex flex-wrap justify-content-between gap-2">
              <strong>Rama de implementación</strong>

              <span
                className={`badge ${
                  datos.ramaDisponible
                    ? 'bg-success'
                    : 'bg-warning text-dark'
                }`}
              >
                {datos.ramaDisponible
                  ? 'Disponible'
                  : 'No encontrada'}
              </span>
            </div>

            <div className="mt-2">
              {datos.ramaDisponible ? (
                <Enlace url={datos.ramaUrl}>
                  <code>{datos.rama}</code>
                </Enlace>
              ) : (
                <code>{datos.rama}</code>
              )}
            </div>

            <small className="text-muted">
              Base: {datos.ramaBase} · {datos.origenRama}
            </small>
          </div>

          <div className="row g-3 mt-1">
            {[
              ['Issues relacionados', issues.length],
              ['Pull Requests', prs.length],
              ['Commits encontrados', commits.length],
              ['Commits del responsable', datos.commitsResponsable],
            ].map(([titulo, cantidad]) => (
              <div
                className="col-6 col-lg-3"
                key={titulo}
              >
                <div className="border rounded p-3 h-100">
                  <strong className="h3 text-primary">
                    {cantidad}
                  </strong>

                  <small className="text-muted d-block">
                    {titulo}
                  </small>
                </div>
              </div>
            ))}
          </div>

          <div className="ua-tabs mt-4">
            {[
              ['issues', `Issues (${issues.length})`],
              ['prs', `Pull Requests (${prs.length})`],
              ['commits', `Commits (${commits.length})`],
            ].map(([clave, nombre]) => (
              <button
                type="button"
                key={clave}
                className={`ua-tab ${
                  vista === clave ? 'active' : ''
                }`}
                onClick={() => {
                  setVista(clave)
                  setPagina(1)
                }}
              >
                {nombre}
              </button>
            ))}
          </div>

          {!visibles.length && (
            <p className="text-muted small mt-3">
              No se encontró evidencia de este tipo.
            </p>
          )}

          {visibles.map((elemento) => (
            <div
              key={elemento.sha || elemento.numero}
              className="border rounded p-3 mt-2"
            >
              <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
                <small className="text-muted">
                  {elemento.sha
                    ? elemento.sha.slice(0, 8)
                    : `#${elemento.numero}`}
                </small>

                {elemento.estado && (
                  <span className="badge bg-secondary">
                    {elemento.estado}
                  </span>
                )}

                {elemento.delResponsable && (
                  <span className="badge bg-success">
                    Commit del responsable
                  </span>
                )}

                {vista === 'issues' && (
                  <span
                    className={`badge ${
                      elemento.responsableCoincide
                        ? 'bg-success'
                        : 'bg-secondary'
                    }`}
                  >
                    {elemento.responsableCoincide
                      ? 'Responsable coincide'
                      : 'Responsable no confirmado'}
                  </span>
                )}
              </div>

              <Enlace url={elemento.url}>
                {elemento.titulo || elemento.mensaje}
              </Enlace>

              <small className="text-muted d-block mt-1">
                {elemento.autor
                  ? `@${elemento.autor}`
                  : vista === 'commits'
                    ? 'Autor GitHub no identificado'
                    : ''}
                {elemento.fecha
                  ? ` · ${new Date(elemento.fecha).toLocaleString('es-EC')}`
                  : ''}
              </small>
            </div>
          ))}

          {registros.length > 0 && (
            <div className="d-flex justify-content-between align-items-center mt-3">
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                disabled={paginaActual <= 1}
                onClick={() => setPagina(paginaActual - 1)}
              >
                Anterior
              </button>

              <small>
                {paginaActual} / {totalPaginas}
              </small>

              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                disabled={paginaActual >= totalPaginas}
                onClick={() => setPagina(paginaActual + 1)}
              >
                Siguiente
              </button>
            </div>
          )}

          <p className="small text-muted mt-3 mb-1">
            {datos.aviso}
          </p>

          <small className="text-muted">
            Última consulta: {
              new Date(datos.consultado).toLocaleString('es-EC')
            }
          </small>
        </>
      )}
    </section>
  )
}
