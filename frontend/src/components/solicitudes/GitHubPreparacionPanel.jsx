import { useEffect, useState } from 'react'
import { apiAutenticada } from '../../services/authService.js'
import './ImplementacionUtaFlow.css'

function Icono({ tipo }) {
  if (tipo === 'github') {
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

  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {tipo === 'rama' ? (
        <>
          <circle cx="6" cy="5" r="2.5"/>
          <circle cx="18" cy="5" r="2.5"/>
          <circle cx="6" cy="19" r="2.5"/>
          <path d="M6 7.5v9M18 7.5v2a5 5 0 0 1-5 5H6"/>
        </>
      ) : (
        <>
          <circle cx="12" cy="12" r="9"/>
          <circle cx="12" cy="12" r="2"/>
        </>
      )}
    </svg>
  )
}

function Estado({ listo, children }) {
  return (
    <span
      className={`ufi-badge ${
        listo ? 'ufi-success' : 'ufi-pending'
      }`}
    >
      {children}
    </span>
  )
}

export default function GitHubPreparacionPanel({
  idSolicitud,
  soloLectura = false,
  mostrarResponsable = true,
  onPreparado,
}) {
  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [revision, setRevision] = useState(0)
  const [titulo, setTitulo] = useState('')
  const [numero, setNumero] = useState('')
  const [confirmado, setConfirmado] = useState(false)
  const [aviso, setAviso] = useState(null)
  const [errorConsulta, setErrorConsulta] = useState('')

  const ruta = `/api/github/preparacion/${idSolicitud}`

  useEffect(() => {
    let activo = true

    apiAutenticada(ruta)
      .then((resultado) => {
        if (activo) {
          setDatos(resultado)
          setErrorConsulta('')
        }
      })
      .catch((e) => {
        if (activo) {
          setDatos(null)
          setErrorConsulta(
            e.message || 'No se pudieron consultar los recursos.'
          )
        }
      })
      .finally(() => {
        if (activo) setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [ruta, revision])

  function actualizar() {
    setCargando(true)
    setRevision((n) => n + 1)
  }

  async function preparar(evento) {
    evento.preventDefault()

    if (
      !confirmado ||
      ocupado ||
      soloLectura ||
      !datos?.permitido ||
      errorConsulta
    ) {
      return
    }

    setOcupado(true)
    setAviso(null)

    try {
      const resultado = await apiAutenticada(ruta, {
        method: 'POST',
        body: {
          confirmado: true,
          tituloPublico: titulo.trim() || null,
          numeroIssueExistente: numero
            ? Number(numero)
            : null,
        },
      })

      setAviso(resultado)
      setConfirmado(false)

      if (resultado?.exito) {
        onPreparado?.()
      }
    } catch (e) {
      setAviso({
        exito: false,
        mensaje: e.message || 'No se pudo completar la operación.',
      })
    } finally {
      setOcupado(false)
      actualizar()
    }
  }

  const asignacion = datos?.asignacion
  const recurso = datos?.recurso
  const repo = recurso?.repositorio || asignacion?.repositorio

  const completo = Boolean(
    recurso?.ramaRegistrada &&
    recurso?.issueVerificado &&
    datos?.coincide
  )

  const rama = recurso?.rama || (
    asignacion?.codigoCambio
      ? `feature/${asignacion.codigoCambio.toLowerCase()}`
      : ''
  )

  return (
    <section className="ufi-panel ufi-github">

      <div className="ufi-heading">
        <div className="ufi-heading-main">
          <div className="ufi-icon ufi-icon-github">
            <Icono tipo="github"/>
          </div>

          <div>
            <span className="ufi-kicker">
              02 · CONTROL DE CONFIGURACIÓN
            </span>

            <h3>Recursos de GitHub</h3>

            <p>Issue y rama vinculados al cambio.</p>
          </div>
        </div>

        <button
          type="button"
          className="ufi-btn ufi-btn-secondary"
          disabled={cargando || ocupado}
          onClick={actualizar}
        >
          Actualizar
        </button>
      </div>

      {cargando && (
        <div className="ufi-empty">
          Consultando recursos registrados…
        </div>
      )}

      {errorConsulta && !cargando && (
        <div className="ufi-notice ufi-warning" role="alert">
          {errorConsulta}
        </div>
      )}

      {aviso && (
        <div
          role="status"
          className={`ufi-notice ${
            aviso.exito ? 'ufi-success' : 'ufi-warning'
          }`}
        >
          {aviso.mensaje}
        </div>
      )}

      {!cargando && !errorConsulta && !asignacion && (
        <div className="ufi-empty">
          <strong>Esperando asignación</strong>

          <p>
            Asigna primero un desarrollador
            con una identidad GitHub verificada.
          </p>
        </div>
      )}

      {!cargando && !errorConsulta && asignacion && (
        <>
          <div className="ufi-repo">
            <div>
              <strong>{repo}</strong>
              <small>
                Integración: {recurso?.ramaBase || 'develop'}
              </small>
            </div>

            <a
              className="ufi-link"
              href={`https://github.com/${repo}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Ver repositorio ↗
            </a>
          </div>

          {mostrarResponsable && (
            <div className="ufi-person">
              <strong>{asignacion.desarrollador}</strong>
              <small>@{asignacion.loginGitHub}</small>

              <small>
                GitHub ID: {asignacion.gitHubId}
              </small>

              <small>
                Asignado por {asignacion.asignadoPor}
              </small>
            </div>
          )}

          <div className="ufi-grid">
            <article className="ufi-resource">
              <div className="ufi-resource-heading">
                <div className="ufi-icon">
                  <Icono tipo="rama"/>
                </div>

                <Estado listo={recurso?.ramaRegistrada}>
                  {recurso?.ramaRegistrada
                    ? 'Registrada'
                    : 'Por crear'}
                </Estado>
              </div>

              <h4>Rama de trabajo</h4>

              <code>{rama}</code>

              <small>
                Desde {recurso?.ramaBase || 'develop'}
              </small>

              {recurso?.ramaRegistrada && (
                <a
                  className="ufi-link"
                  href={`https://github.com/${repo}/tree/${encodeURIComponent(recurso.rama)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Abrir rama ↗
                </a>
              )}
            </article>

            <article className="ufi-resource">
              <div className="ufi-resource-heading">
                <div className="ufi-icon">
                  <Icono tipo="issue"/>
                </div>

                <Estado listo={recurso?.issueVerificado}>
                  {recurso?.issueVerificado
                    ? 'Verificado'
                    : recurso?.numeroIssue
                      ? 'Por verificar'
                      : 'Por crear'}
                </Estado>
              </div>

              <h4>GitHub Issue</h4>

              <strong>
                {recurso?.numeroIssue
                  ? `#${recurso.numeroIssue}`
                  : 'Pendiente de vincular'}
              </strong>

              <small>
                Responsable: @{asignacion.loginGitHub}
              </small>

              {recurso?.numeroIssue && (
                <a
                  className="ufi-link"
                  href={`https://github.com/${repo}/issues/${recurso.numeroIssue}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Abrir Issue ↗
                </a>
              )}
            </article>
          </div>

          {!datos.coincide && (
            <div className="ufi-notice ufi-warning">
              Los recursos registrados no coinciden
              con la asignación actual.
            </div>
          )}

          {completo && (
            <div className="ufi-notice ufi-success">
              Issue y rama vinculados correctamente.
            </div>
          )}

          {!soloLectura && datos.permitido && !completo && (
            <form className="ufi-form" onSubmit={preparar}>

              <div>
                <h4>Preparar implementación</h4>
                <p>
                  UTAFLOW registrará los recursos
                  necesarios en el repositorio.
                </p>
              </div>

              <label>
                <span>Título público del Issue</span>

                <input
                  value={titulo}
                  maxLength={120}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ej.: Implementar filtros de viajes"
                  disabled={ocupado || Boolean(recurso?.numeroIssue)}
                />
              </label>

              <div className="ufi-title-preview">
                <small>Vista previa del título</small>

                <strong>
                  [{asignacion.codigoCambio}] {
                    titulo.trim() || 'Implementar cambio aprobado'
                  }
                </strong>
              </div>

              <details className="ufi-details">
                <summary>
                  Vincular un Issue existente
                </summary>

                <label>
                  <span>Número del Issue</span>

                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={numero}
                    placeholder="Ej.: 58"
                    onChange={(e) => setNumero(e.target.value)}
                    disabled={
                      ocupado ||
                      Boolean(recurso?.numeroIssue)
                    }
                  />

                  <small>
                    Déjalo vacío si deseas que UTAFLOW
                    busque o cree el Issue correspondiente.
                  </small>
                </label>
              </details>

              <label className="ufi-confirm">
                <input
                  type="checkbox"
                  checked={confirmado}
                  disabled={ocupado}
                  onChange={(e) => setConfirmado(e.target.checked)}
                />

                <span>
                  Autorizo la preparación de los recursos
                  en GitHub y confirmo que el título
                  no contiene información privada.
                </span>
              </label>

              <button
                type="submit"
                className="ufi-btn ufi-btn-primary"
                disabled={!confirmado || ocupado}
              >
                {ocupado
                  ? 'Preparando recursos…'
                  : 'Preparar implementación en GitHub'}
              </button>
            </form>
          )}

          {!soloLectura && !datos.permitido && !completo && (
            <p className="ufi-footnote">
              La preparación requiere una solicitud
              aprobada y una asignación válida.
            </p>
          )}

          {recurso?.fechaRegistro && (
            <small className="ufi-footnote">
              Registro inicial: {
                new Date(recurso.fechaRegistro)
                  .toLocaleString('es-EC')
              }
            </small>
          )}
        </>
      )}
    </section>
  )
}
