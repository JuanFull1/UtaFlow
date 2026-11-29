import { useEffect, useState } from 'react'
import { apiAutenticada } from '../../services/authService.js'
import './ImplementacionUtaFlow.css'
import './MisImplementacionesGitHub.css'

const ESTADOS = {
  APROBADA: 'Pendiente de inicio',
  EN_IMPLEMENTACION: 'En desarrollo',
  EN_REVISION: 'En revisión',
  CERRADA: 'Cerrada',
  RECHAZADA: 'Rechazada',
}

function fecha(valor) {
  if (!valor) return '—'

  const dato = new Date(valor)

  return Number.isNaN(dato.getTime())
    ? '—'
    : dato.toLocaleString('es-EC')
}

function GitHubIcon() {
  return (
    <svg
      width="25"
      height="25"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58v-2.23c-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.23 1.84 1.23 1.07 1.83 2.81 1.3 3.5.99.11-.78.42-1.38.76-1.72-2.67-.3-5.47-1.34-5.47-5.93 0-1.31.47-2.38 1.22-3.22-.12-.3-.53-1.53.12-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.65 1.65.24 2.88.12 3.18.75.84 1.22 1.91 1.22 3.22 0 4.6-2.81 5.63-5.49 5.93.43.37.81 1.1.81 2.22v3.31c0 .32.21.69.83.58C20.56 21.8 24 17.3 24 12 24 5.37 18.63 0 12 0z"/>
    </svg>
  )
}

function Estado({ estado }) {
  return (
    <span
      className={`ufi-badge ${
        estado === 'CERRADA'
          ? 'ufi-success'
          : estado === 'APROBADA'
            ? 'ufi-pending'
            : ''
      }`}
    >
      {ESTADOS[estado] || estado}
    </span>
  )
}

function Tarjeta({ item, onAbrir }) {
  const preparado =
    item.ramaRegistrada &&
    item.issueVerificado

  const repo = `https://github.com/${item.repositorio}`

  return (
    <article className="ufi-panel ufmi-task">

      <div className="ufi-heading">
        <span className="ufi-badge">
          {item.codigoCambio}
        </span>

        <Estado estado={item.estado}/>
      </div>

      <h3>{item.asunto}</h3>

      <div className="ufmi-assignment">
        <span>
          Asignado por <strong>{item.asignadoPor}</strong>
        </span>

        <small>{fecha(item.fechaAsignacion)}</small>
      </div>

      <div className="ufi-repo">
        <div>
          <strong>{item.repositorio}</strong>
          <small>@{item.loginGitHub}</small>
        </div>

        <a
          className="ufi-link"
          href={repo}
          target="_blank"
          rel="noopener noreferrer"
        >
          Repositorio ↗
        </a>
      </div>

      <div className="ufi-grid">
        <div className="ufi-resource">
          <div className="ufi-resource-heading">
            <strong>GitHub Issue</strong>

            <span className={`ufi-badge ${
              item.issueVerificado
                ? 'ufi-success'
                : 'ufi-pending'
            }`}>
              {item.issueVerificado
                ? 'Verificado'
                : 'Pendiente'}
            </span>
          </div>

          {item.numeroIssue ? (
            <a
              className="ufi-link"
              href={`${repo}/issues/${item.numeroIssue}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Issue #{item.numeroIssue} ↗
            </a>
          ) : (
            <small>Esperando preparación del comité</small>
          )}
        </div>

        <div className="ufi-resource">
          <div className="ufi-resource-heading">
            <strong>Rama de trabajo</strong>

            <span className={`ufi-badge ${
              item.ramaRegistrada
                ? 'ufi-success'
                : 'ufi-pending'
            }`}>
              {item.ramaRegistrada
                ? 'Registrada'
                : 'Pendiente'}
            </span>
          </div>

          {item.ramaRegistrada && item.rama ? (
            <a
              className="ufi-link"
              href={`${repo}/tree/${encodeURIComponent(item.rama)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {item.rama} ↗
            </a>
          ) : (
            <small>Esperando preparación del comité</small>
          )}
        </div>
      </div>

      {!preparado && (
        <div className="ufi-notice ufi-warning">
          Los recursos GitHub de esta asignación
          todavía no están completamente preparados.
        </div>
      )}

      <button
        type="button"
        className="ufi-btn ufi-btn-primary"
        onClick={() => onAbrir(item.idSolicitud)}
      >
        Abrir implementación
      </button>
    </article>
  )
}

export default function MisImplementacionesGitHub({
  onAbrir,
}) {
  const [items, setItems] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [filtro, setFiltro] = useState('todas')
  const [busqueda, setBusqueda] = useState('')

  useEffect(() => {
    let activo = true

    apiAutenticada('/api/github/mis-implementaciones')
      .then((resultado) => {
        if (activo) {
          setItems(resultado?.asignaciones || [])
          setError('')
        }
      })
      .catch((e) => {
        if (activo) {
          setError(
            e.message ||
            'No se pudieron consultar tus asignaciones.'
          )
        }
      })
      .finally(() => {
        if (activo) setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [revision])

  const pendientes = items.filter(
    (item) => item.estado === 'APROBADA'
  ).length

  const desarrollo = items.filter(
    (item) => item.estado === 'EN_IMPLEMENTACION'
  ).length

  const cerradas = items.filter(
    (item) => item.estado === 'CERRADA'
  ).length

  const revisionPendiente = items.filter(
    (item) => item.estado === 'EN_REVISION'
  ).length

  const visibles = items.filter((item) => {
    const cumpleEstado =
      filtro === 'todas' ||
      item.estado === filtro

    const texto = [
      item.asunto,
      item.codigoCambio,
      item.repositorio,
      item.loginGitHub,
      item.rama,
    ].join(' ').toLowerCase()

    return cumpleEstado &&
      texto.includes(busqueda.trim().toLowerCase())
  })

  return (
    <div className="ufmi-dashboard">

      <section className="ufi-panel">
        <div className="ufi-heading">
          <div className="ufi-heading-main">
            <div className="ufi-icon ufi-icon-github">
              <GitHubIcon/>
            </div>

            <div>
              <span className="ufi-kicker">
                ESPACIO PERSONAL DE DESARROLLO
              </span>

              <h3>Mis cambios asignados</h3>

              <p>
                Gestiona las implementaciones de las que
                eres responsable.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="ufi-btn ufi-btn-secondary"
            disabled={cargando}
            onClick={() => {
              setCargando(true)
              setRevision((n) => n + 1)
            }}
          >
            Actualizar asignaciones
          </button>
        </div>

        <div className="ufmi-metrics">
          {[
            ['Por iniciar', pendientes],
            ['En desarrollo', desarrollo],
            ['En revisión', revisionPendiente],
            ['Cerradas', cerradas],
          ].map(([titulo, cantidad]) => (
            <article
              key={titulo}
              className="ufi-metric"
            >
              <span>{titulo}</span>

              <strong>
                {cargando || error ? '—' : cantidad}
              </strong>
            </article>
          ))}
        </div>

        {!cargando && !error && pendientes > 0 && (
          <div className="ufi-notice ufi-pending">
            Tienes {pendientes} {
              pendientes === 1
                ? 'implementación pendiente de iniciar.'
                : 'implementaciones pendientes de iniciar.'
            }
          </div>
        )}
      </section>

      <section className="ufi-panel">
        <div className="ufi-heading">
          <div>
            <h3>Asignaciones de desarrollo</h3>

            <p>
              Solo aparecen los cambios asignados
              a tu usuario de UTAFLOW.
            </p>
          </div>

          <span className="ufi-badge">
            {cargando || error
              ? '—'
              : `${visibles.length} resultados`}
          </span>
        </div>

        <div className="ufmi-toolbar">
          <label>
            <span>Buscar</span>

            <input
              value={busqueda}
              placeholder="Título o identificador del cambio"
              onChange={(e) =>
                setBusqueda(e.target.value)
              }
            />
          </label>

          <label>
            <span>Estado</span>

            <select
              value={filtro}
              onChange={(e) =>
                setFiltro(e.target.value)
              }
            >
              <option value="todas">
                Todos los estados
              </option>

              {Object.entries(ESTADOS).map(
                ([codigo, nombre]) => (
                  <option key={codigo} value={codigo}>
                    {nombre}
                  </option>
                )
              )}
            </select>
          </label>
        </div>

        {error && (
          <div className="ufi-notice ufi-warning" role="alert">
            {error}
          </div>
        )}

        {cargando && (
          <div className="ufi-empty" role="status">
            Consultando asignaciones…
          </div>
        )}

        {!cargando && !error && !visibles.length && (
          <div className="ufi-empty">
            <strong>
              No existen asignaciones para mostrar
            </strong>

            <p>
              Cuando el comité te asigne una
              implementación, aparecerá aquí.
            </p>
          </div>
        )}

        {!cargando && !error && (
          <div className="ufmi-list">
            {visibles.map((item) => (
              <Tarjeta
                key={item.idSolicitud}
                item={item}
                onAbrir={onAbrir}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
