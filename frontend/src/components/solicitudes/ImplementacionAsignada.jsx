import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext.js'
import { apiAutenticada } from '../../services/authService.js'
import { solicitudesInternasService as api } from '../../services/solicitudesInternasService.js'
import { confirmarAccion, mostrarAviso } from '../../services/avisosUI.js'
import './ImplementacionGuiada.css'

function GitHubIcon() {
  return (
    <svg width="25" height="25" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58v-2.23c-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.23 1.84 1.23 1.07 1.83 2.81 1.3 3.5.99.11-.78.42-1.39.76-1.71-2.67-.3-5.47-1.34-5.47-5.93 0-1.31.47-2.38 1.23-3.22-.12-.3-.53-1.52.12-3.17 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.65 1.65.24 2.87.12 3.17.76.84 1.22 1.91 1.22 3.22 0 4.61-2.81 5.62-5.49 5.92.43.37.82 1.1.82 2.22v3.31c0 .32.22.69.83.57C20.56 21.79 24 17.3 24 12 24 5.37 18.63 0 12 0z" />
    </svg>
  )
}

function Enlace({ url, children }) {
  if (!url?.startsWith('https://github.com/')) return null
  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {children} ↗
    </a>
  )
}

function Indicador({ titulo, valor }) {
  return (
    <div className="ufdev-metrica">
      <span>{titulo}</span>
      <strong>{valor}</strong>
    </div>
  )
}

export default function ImplementacionAsignada({
  idSolicitud,
  estado,
  versionPrevista = '',
  onActualizado,
}) {
  const { usuario } = useAuth()
  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [notas, setNotas] = useState('')
  const [refresco, setRefresco] = useState(0)
  const [vista, setVista] = useState('commits')
  const [pagina, setPagina] = useState(1)

  const estaEnRevision = ['EN_REVISION', 'CERRADA'].includes(estado)

  useEffect(() => {
    let activo = true
    let reloj

    async function consultar() {
      if (!activo) return

      if (document.visibilityState === 'visible') {
        try {
          const respuesta = await apiAutenticada(
            `/api/github/trazabilidad/${idSolicitud}`
          )

          if (activo) {
            setDatos(respuesta)
            setError('')
          }
        } catch (e) {
          if (activo) {
            setDatos(null)
            setError(e.message || 'No se pudo sincronizar GitHub.')
          }
        } finally {
          if (activo) setCargando(false)
        }
      }

      if (activo && !estaEnRevision) {
        reloj = window.setTimeout(consultar, 60000)
      }
    }

    consultar()

    return () => {
      activo = false
      window.clearTimeout(reloj)
    }
  }, [idSolicitud, refresco, estaEnRevision])

  const asignacion = datos?.asignacion
  const entrega = datos?.entrega
  const issue = datos?.issues?.[0]
  const commits = datos?.commits || []
  const prs = datos?.pullRequests || []

  const soyResponsable =
    asignacion != null &&
    Number(usuario?.id) === Number(asignacion.idDesarrollador)

  const iniciada = estado !== 'APROBADA'

  const puedeIniciar =
    soyResponsable &&
    entrega?.puedeIniciar &&
    estado === 'APROBADA' &&
    !ocupado &&
    !cargando

  const puedeEntregar =
    soyResponsable &&
    entrega?.puedeEntregar &&
    estado === 'EN_IMPLEMENTACION' &&
    !ocupado &&
    !cargando &&
    notas.trim().length > 0

  const pasos = [
    {
      titulo: 'Recursos de GitHub',
      descripcion: 'Issue y rama vinculados.',
      listo: entrega?.recursosRegistrados && entrega?.issueValido,
    },
    {
      titulo: 'Inicio del desarrollo',
      descripcion: 'Inicio registrado por el responsable.',
      listo: iniciada,
    },
    {
      titulo: 'Desarrollo del cambio',
      descripcion: 'Commits asociados al ID del desarrollador.',
      listo: datos?.commitsResponsable > 0,
    },
    {
      titulo: 'Pull Request',
      descripcion: 'Solicitud de integración hacia develop.',
      listo: Boolean(entrega?.prNumero),
    },
    {
      titulo: 'Revisión técnica',
      descripcion: 'Aprobación por otro colaborador.',
      listo: entrega?.revisionAprobada,
    },
    {
      titulo: 'Integración',
      descripcion: 'Cambio integrado y entrega registrada.',
      listo: estaEnRevision,
    },
  ]

  const siguiente = pasos.findIndex(p => !p.listo)
  const completo = pasos.filter(p => p.listo).length

  const registros = vista === 'commits' ? commits : prs
  const totalPaginas = Math.max(1, Math.ceil(registros.length / 5))
  const paginaActual = Math.min(pagina, totalPaginas)

  const visibles = registros.slice(
    (paginaActual - 1) * 5,
    paginaActual * 5
  )

  function actualizar() {
    setCargando(true)
    setError('')
    setRefresco(n => n + 1)
  }

  async function guardar(terminar) {
    if (terminar ? !puedeEntregar : !puedeIniciar) return

    const confirmado = await confirmarAccion({
      titulo: terminar
        ? 'Enviar a revisión'
        : 'Iniciar implementación',
      mensaje: terminar
        ? 'UTAFLOW comprobará nuevamente GitHub y registrará las evidencias.'
        : 'Se registrará tu identidad y la fecha de inicio del desarrollo.',
      textoConfirmar: terminar
        ? 'Confirmar entrega'
        : 'Iniciar desarrollo',
    })

    if (!confirmado) return

    setOcupado(true)

    try {
      if (terminar) {
        await api.registrarImplementacion(idSolicitud, {
          versionLiberada: entrega.revisionIntegrada,
          ramaGit: entrega.rama,
          enlaceGit: entrega.urlPr,
          notas: notas.trim(),
        })
      } else {
        await api.iniciarImplementacion(idSolicitud)
      }

      try {
        await onActualizado?.()
      } catch {
        mostrarAviso({
          tipo: 'error',
          titulo: 'Operación registrada',
          mensaje: 'Actualiza la solicitud para ver el nuevo estado.',
        })
      }
    } catch (e) {
      mostrarAviso({
        tipo: 'error',
        titulo: 'No se pudo completar',
        mensaje: e.message,
      })
    } finally {
      setOcupado(false)
      actualizar()
    }
  }

  return (
    <section className="ufdev">
      <header className="ufdev-header">
        <div className="ufdev-heading">
          <div className="ufdev-logo">
            <GitHubIcon />
          </div>
          <div>
            <span className="ufdev-kicker">ETAPA 04 · IMPLEMENTACIÓN</span>
            <h3>Centro de desarrollo</h3>
            <p>Seguimiento de la implementación y evidencia técnica.</p>
          </div>
        </div>

        <button
          type="button"
          className="ufdev-button ufdev-secondary"
          disabled={cargando || ocupado}
          onClick={actualizar}
        >
          {cargando ? 'Sincronizando…' : '↻ Actualizar'}
        </button>
      </header>

      {error && (
        <div className="ufdev-warning" role="alert">
          <strong>No fue posible verificar la evidencia.</strong>
          <p>{error}</p>
          <p>La entrega permanece bloqueada. Vuelve a consultar.</p>
        </div>
      )}

      {cargando && !datos && !error && (
        <p className="ufdev-muted">Consultando GitHub…</p>
      )}

      {!cargando && datos?.asignada === false && (
        <div className="ufdev-warning">
          El comité debe asignar un desarrollador para continuar.
        </div>
      )}

      {asignacion && entrega && (
        <>
          <div className="ufdev-person">
            <img
              src={`https://avatars.githubusercontent.com/u/${asignacion.gitHubId}?v=4&s=96`}
              alt={`Avatar de ${asignacion.loginGitHub}`}
            />

            <div className="ufdev-person-info">
              <span className="ufdev-muted">DESARROLLADOR RESPONSABLE</span>
              <strong>{asignacion.desarrollador}</strong>
              <Enlace url={`https://github.com/${asignacion.loginGitHub}`}>
                @{asignacion.loginGitHub}
              </Enlace>
            </div>

            <span className="ufdev-chip">
              {soyResponsable ? 'Tu implementación' : 'Solo consulta'}
            </span>
          </div>

          <div className="ufdev-resources">
            <article>
              <span className="ufdev-kicker">REPOSITORIO</span>
              <strong>{datos.repositorio}</strong>
              <Enlace url={`https://github.com/${datos.repositorio}`}>
                Abrir repositorio
              </Enlace>
            </article>

            <article>
              <span className="ufdev-kicker">RAMA DE TRABAJO</span>
              <strong>{datos.rama}</strong>
              <small>Integración: {datos.ramaBase}</small>
              {datos.ramaDisponible && (
                <Enlace url={datos.ramaUrl}>Abrir rama</Enlace>
              )}
            </article>

            <article>
              <span className="ufdev-kicker">GITHUB ISSUE</span>
              <strong>{issue ? `#${issue.numero}` : 'Pendiente'}</strong>
              <small>
                {entrega.issueValido ? 'Vinculación verificada' : 'Sin verificar'}
              </small>
              <Enlace url={issue?.url}>Abrir Issue</Enlace>
            </article>
          </div>

          <div className="ufdev-progress">
            <div className="ufdev-section-title">
              <strong>Proceso de implementación</strong>
              <span>{completo} de {pasos.length} pasos</span>
            </div>

            <progress value={completo} max={pasos.length} />

            <ol className="ufdev-steps">
              {pasos.map((paso, i) => (
                <li
                  key={paso.titulo}
                  className={paso.listo
                    ? 'is-done'
                    : i === siguiente ? 'is-current' : ''}
                >
                  <span className="ufdev-step-number">
                    {paso.listo ? '✓' : i + 1}
                  </span>
                  <div>
                    <strong>{paso.titulo}</strong>
                    <small>{paso.descripcion}</small>
                  </div>
                  <span className="ufdev-step-status">
                    {paso.listo
                      ? 'Completado'
                      : i === siguiente
                        ? 'Siguiente'
                        : 'Pendiente'}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div className="ufdev-next">
            <span className="ufdev-kicker">SIGUIENTE ACCIÓN</span>

            <h4>
              {estaEnRevision
                ? estado === 'CERRADA'
                  ? 'Cambio cerrado'
                  : 'Revisión formal del comité'
                : !iniciada && entrega.puedeIniciar
                  ? 'Iniciar el desarrollo'
                  : entrega.motivo}
            </h4>

            {!estaEnRevision && !soyResponsable && (
              <p>Solo el desarrollador asignado puede registrar el inicio y la entrega.</p>
            )}

            {soyResponsable && estado === 'APROBADA' && (
              <button
                className="ufdev-button"
                type="button"
                disabled={!puedeIniciar}
                onClick={() => guardar(false)}
              >
                Iniciar implementación
              </button>
            )}

            {soyResponsable &&
              estado === 'EN_IMPLEMENTACION' &&
              entrega.recursosRegistrados &&
              datos.ramaDisponible &&
              !entrega.prNumero && (
                <div className="ufdev-terminal">
                  <span>Desde tu repositorio local de EcuaRutas:</span>
                  <pre>{`git fetch origin\ngit switch --track origin/${datos.rama}`}</pre>
                  <small>
                    Si la rama ya existe localmente, utiliza git switch con
                    su nombre. Desarrolla, verifica y sube tus cambios.
                  </small>
                </div>
              )}
          </div>

          <div className="ufdev-metrics">
            <Indicador
              titulo="Commits consultados"
              valor={commits.length}
            />
            <Indicador
              titulo="Commits del responsable"
              valor={datos.commitsResponsable}
            />
            <Indicador titulo="Pull Requests" valor={prs.length} />
            <Indicador
              titulo="Revisión técnica"
              valor={entrega.revisionAprobada ? 'Aprobada' : 'Pendiente'}
            />
          </div>

          <div className="ufdev-evidence">
            <div className="ufdev-section-title">
              <strong>Actividad y evidencias</strong>
              <span>GitHub</span>
            </div>

            {entrega.revisor && (
              <div className="ufdev-reviewer">
                <img
                  src={`https://avatars.githubusercontent.com/u/${entrega.revisorId}?v=4&s=64`}
                  alt=""
                />
                <div>
                  <strong>Revisión técnica aprobada</strong>
                  <Enlace url={`https://github.com/${entrega.revisor}`}>
                    @{entrega.revisor}
                  </Enlace>
                </div>
              </div>
            )}

            <div className="ufdev-tabs">
              {[
                ['commits', `Commits (${commits.length})`],
                ['prs', `Pull Requests (${prs.length})`],
              ].map(([clave, titulo]) => (
                <button
                  key={clave}
                  type="button"
                  className={vista === clave ? 'active' : ''}
                  onClick={() => {
                    setVista(clave)
                    setPagina(1)
                  }}
                >
                  {titulo}
                </button>
              ))}
            </div>

            {!visibles.length && (
              <div className="ufdev-empty">
                <strong>Todavía no hay actividad</strong>
                <p>Las evidencias aparecerán al registrar avances en GitHub.</p>
              </div>
            )}

            {visibles.map(item => (
              <div className="ufdev-event" key={item.sha || item.numero}>
                {item.autorId ? (
                  <img
                    src={`https://avatars.githubusercontent.com/u/${item.autorId}?v=4&s=64`}
                    alt=""
                  />
                ) : (
                  <div className="ufdev-event-icon">
                    <GitHubIcon />
                  </div>
                )}
                <div className="ufdev-event-content">
                  <Enlace url={item.url}>
                    {item.mensaje || item.titulo}
                  </Enlace>
                  <small>
                    {item.sha?.slice(0, 8) || `#${item.numero}`} ·{' '}
                    {item.autor ? `@${item.autor}` : 'Autor sin identificar'}
                  </small>
                </div>
                <span className={`ufdev-chip ${item.delResponsable ? 'verified' : ''}`}>
                  {item.delResponsable
                    ? 'Responsable'
                    : item.estado === 'merged'
                      ? 'Fusionado'
                      : item.estado === 'open'
                        ? 'Abierto'
                        : item.estado === 'closed'
                          ? 'Cerrado'
                          : 'Colaborador'}
                </span>
              </div>
            ))}

            {totalPaginas > 1 && (
              <div className="ufdev-pagination">
                <button
                  type="button"
                  disabled={paginaActual <= 1}
                  onClick={() => setPagina(paginaActual - 1)}
                >
                  Anterior
                </button>
                <span>{paginaActual} / {totalPaginas}</span>
                <button
                  type="button"
                  disabled={paginaActual >= totalPaginas}
                  onClick={() => setPagina(paginaActual + 1)}
                >
                  Siguiente
                </button>
              </div>
            )}
          </div>

          {soyResponsable && estado === 'EN_IMPLEMENTACION' && (
            <form
              className="ufdev-delivery"
              onSubmit={e => {
                e.preventDefault()
                guardar(true)
              }}
            >
              <div className="ufdev-section-title">
                <strong>Entrega para revisión</strong>
                <span className={`ufdev-chip ${entrega.puedeEntregar ? 'verified' : ''}`}>
                  {entrega.puedeEntregar ? 'Evidencia validada' : 'Pendiente'}
                </span>
              </div>

              <div className="ufdev-resources">
                <article>
                  <span>Versión prevista</span>
                  <strong>{versionPrevista || 'Sin definir'}</strong>
                </article>
                <article>
                  <span>Revisión integrada</span>
                  <strong>{entrega.revisionIntegrada || 'Pendiente'}</strong>
                </article>
                <article>
                  <span>Evidencia del PR</span>
                  <strong>{entrega.prNumero ? `#${entrega.prNumero}` : 'Pendiente'}</strong>
                  <Enlace url={entrega.urlPr}>Ver Pull Request</Enlace>
                </article>
              </div>

              <label>
                Pruebas realizadas y notas de implementación
                <textarea
                  value={notas}
                  onChange={e => setNotas(e.target.value)}
                  maxLength={1500}
                  rows={4}
                  placeholder="Describe los cambios realizados, las pruebas ejecutadas y sus resultados reales."
                  required
                />
              </label>

              <small className="ufdev-muted">
                {notas.length}/1500 caracteres.
                La integración en develop no equivale a una liberación en producción.
              </small>

              <button
                type="submit"
                className="ufdev-button"
                disabled={!puedeEntregar}
              >
                {ocupado ? 'Verificando…' : 'Enviar a revisión del comité'}
              </button>
            </form>
          )}

          <footer className="ufdev-footer">
            <span className="ufdev-live" />
            {estaEnRevision
              ? 'Consulta de evidencia'
              : 'Sincronización automática cada minuto'}
            {' · Última consulta: '}
            {new Date(datos.consultado).toLocaleString('es-EC')}
          </footer>
        </>
      )}
    </section>
  )
}
