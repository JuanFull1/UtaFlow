import { useState } from 'react'
import { Link, useLocation } from 'react-router'

import {
  consultarSolicitud,
  responderSolicitud,
} from '../../services/solicitudesPublicasService.js'

import './Publico.css'
import './SeguimientoPublico.css'

const ETAPAS = [
  'Envío',
  'Planificación',
  'Aprobación',
  'Implementación',
  'Revisión',
  'Cierre',
]

const ETIQUETAS_ESTADO = {
  ENVIADA: 'Solicitud enviada',
  EN_COMITE: 'En comité',
  APROBADA: 'Aprobada',
  EN_IMPLEMENTACION: 'En implementación',
  EN_REVISION: 'En revisión',
  CERRADA: 'Cerrada',
  RECHAZADA: 'Rechazada',
  MODIFICACION: 'Requiere modificación',
  PENDIENTE_CLIENTE: 'Información pendiente',
  PENDIENTE_EXPERTO: 'En revisión técnica',
}

function fechaLegible(valor, incluirHora = true) {
  if (!valor) return 'No disponible'

  const fecha = new Date(valor)

  if (Number.isNaN(fecha.getTime())) return 'No disponible'

  return new Intl.DateTimeFormat('es-EC', incluirHora
    ? { dateStyle: 'medium', timeStyle: 'short' }
    : { dateStyle: 'medium' }
  ).format(fecha)
}

function ordenarPorFecha(elementos) {
  if (!Array.isArray(elementos)) return []

  return [...elementos].sort((a, b) => {
    const fechaA = Date.parse(a?.fecha || '')
    const fechaB = Date.parse(b?.fecha || '')

    if (!Number.isFinite(fechaA) || !Number.isFinite(fechaB)) {
      return 0
    }

    return fechaA - fechaB
  })
}

function obtenerEstado(codigo, estadoAlternativo) {
  const clave = String(codigo || '').toUpperCase()
  return ETIQUETAS_ESTADO[clave] || estadoAlternativo || 'Estado actualizado'
}

function obtenerClaseEstado(codigo) {
  const clave = String(codigo || '').toUpperCase()

  if (['CERRADA', 'APROBADA'].includes(clave)) return 'success'
  if (clave === 'RECHAZADA') return 'danger'
  if (['MODIFICACION', 'PENDIENTE_CLIENTE'].includes(clave)) return 'warning'
  if (['EN_COMITE', 'EN_IMPLEMENTACION', 'EN_REVISION', 'PENDIENTE_EXPERTO'].includes(clave)) return 'info'

  return 'neutral'
}

function obtenerProgreso(codigo) {
  switch (String(codigo || '').toUpperCase()) {
    case 'ENVIADA':
      return {
        completadas: [],
        activas: [0],
        rechazadas: [],
        titulo: 'Envío',
        descripcion: 'La solicitud fue registrada y está pendiente de revisión.',
      }

    case 'EN_COMITE':
      return {
        completadas: [0],
        activas: [1, 2],
        rechazadas: [],
        titulo: 'Planificación y aprobación',
        descripcion: 'La solicitud se encuentra en el proceso del comité.',
      }

    case 'APROBADA':
      return {
        completadas: [0, 1, 2],
        activas: [3],
        rechazadas: [],
        titulo: 'Implementación',
        descripcion: 'El cambio fue aprobado y continúa hacia implementación.',
      }

    case 'EN_IMPLEMENTACION':
      return {
        completadas: [0, 1, 2],
        activas: [3],
        rechazadas: [],
        titulo: 'Implementación',
        descripcion: 'El cambio se encuentra en implementación.',
      }

    case 'EN_REVISION':
      return {
        completadas: [0, 1, 2, 3],
        activas: [4],
        rechazadas: [],
        titulo: 'Revisión',
        descripcion: 'La implementación está en revisión.',
      }

    case 'CERRADA':
      return {
        completadas: [0, 1, 2, 3, 4, 5],
        activas: [],
        rechazadas: [],
        titulo: 'Proceso finalizado',
        descripcion: 'La solicitud completó el proceso.',
      }

    case 'RECHAZADA':
      return {
        completadas: [0, 1],
        activas: [],
        rechazadas: [2],
        titulo: 'Decisión del comité',
        descripcion: 'La solicitud fue rechazada y el proceso finalizó.',
      }

    case 'MODIFICACION':
    case 'PENDIENTE_CLIENTE':
      return {
        completadas: [0],
        activas: [1, 2],
        rechazadas: [],
        titulo: 'Información pendiente',
        descripcion: 'Se necesita información o ajustes para continuar.',
      }

    case 'PENDIENTE_EXPERTO':
      return {
        completadas: [0],
        activas: [1],
        rechazadas: [],
        titulo: 'Revisión técnica',
        descripcion: 'La solicitud está pendiente de revisión técnica.',
      }

    default:
      return null
  }
}

function etiquetaEmisor(emisor) {
  const clave = String(emisor || '').toUpperCase()

  if (clave === 'PUBLICO') return 'Solicitante'
  if (clave === 'COMITE') return 'Comité'
  if (clave === 'EXPERTO') return 'Equipo técnico'
  if (clave === 'SISTEMA') return 'UtaFlow'

  return 'Actualización'
}

function DatoResumen({ titulo, valor }) {
  if (!valor) return null

  return (
    <div className="tracking-summary-item">
      <span>{titulo}</span>
      <strong>{valor}</strong>
    </div>
  )
}

export default function SeguimientoPublico() {
  const location = useLocation()

  const [codigo, setCodigo] = useState(location.state?.codigo || '')
  const [solicitud, setSolicitud] = useState(null)
  const [respuesta, setRespuesta] = useState('')
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [cargando, setCargando] = useState(false)
  const [enviando, setEnviando] = useState(false)

  async function consultar(evento) {
    evento?.preventDefault()

    const codigoConsulta = codigo.trim().toUpperCase()

    if (cargando) return

    if (!codigoConsulta) {
      setError('Ingresa el código de seguimiento.')
      setSolicitud(null)
      return
    }

    setError('')
    setAviso('')
    setSolicitud(null)
    setCargando(true)

    try {
      const resultado = await consultarSolicitud(codigoConsulta)
      setSolicitud(resultado)
    } catch (e) {
      setError(e.message || 'No fue posible consultar la solicitud.')
    } finally {
      setCargando(false)
    }
  }

  async function responder(evento) {
    evento.preventDefault()

    const codigoConsulta = codigo.trim().toUpperCase()
    const mensaje = respuesta.trim()

    if (enviando || mensaje.length < 2) return

    setError('')
    setAviso('')
    setEnviando(true)

    try {
      await responderSolicitud(codigoConsulta, mensaje)
      setRespuesta('')
      setAviso('Tu respuesta se envió correctamente.')

      try {
        const actualizada = await consultarSolicitud(codigoConsulta)
        setSolicitud(actualizada)
      } catch {
        setAviso('Tu respuesta se envió correctamente. Actualiza la consulta para ver los cambios.')
      }
    } catch (e) {
      setError(e.message || 'No fue posible enviar la respuesta.')
    } finally {
      setEnviando(false)
    }
  }

  const historial = ordenarPorFecha(solicitud?.historial)
  const mensajes = ordenarPorFecha(solicitud?.mensajes)
  const progreso = solicitud
    ? obtenerProgreso(solicitud.estadoCodigo)
    : null
  const ultimaActualizacion = historial.length
    ? historial[historial.length - 1].fecha
    : solicitud?.fechaEnvio
  const estadoTexto = solicitud
    ? obtenerEstado(solicitud.estadoCodigo, solicitud.estado)
    : ''

  return (
    <main className="utaflow-publico public-tracking">
      <div className="public-container tracking-container">
        <header className="public-header">
          <Link to="/login" className="public-brand">
            UF <span>UtaFlow</span>
          </Link>

          <nav aria-label="Navegación pública">
            <Link to="/solicitud">Nueva solicitud</Link>
            <Link to="/login">Iniciar sesión</Link>
          </nav>
        </header>

        <section className="tracking-heading">
          <span className="public-eyebrow">SEGUIMIENTO DE CAMBIOS</span>
          <h1>Consulta tu solicitud</h1>
          <p>Ingresa el código privado que recibiste al registrar tu solicitud.</p>
        </section>

        <form className="tracking-search-card" onSubmit={consultar}>
          <div className="tracking-search-copy">
            <span className="tracking-search-icon" aria-hidden="true" />
            <div>
              <h2>Buscar solicitud</h2>
              <p>Utiliza tu código de seguimiento.</p>
            </div>
          </div>

          <div className="tracking-search-row">
            <label className="tracking-search-field" htmlFor="codigo-seguimiento">
              <span>Código de seguimiento</span>
              <input
                id="codigo-seguimiento"
                className="form-control"
                required
                maxLength={60}
                autoComplete="off"
                spellCheck={false}
                placeholder="Ingresa tu código"
                value={codigo}
                onChange={(evento) => {
                  setCodigo(evento.target.value)
                  setSolicitud(null)
                  setError('')
                  setAviso('')
                }}
              />
            </label>

            <button
              className="btn btn-primary tracking-search-button"
              type="submit"
              disabled={cargando || !codigo.trim()}
            >
              {cargando ? 'Consultando…' : 'Consultar'}
            </button>
          </div>
        </form>

        {error && (
          <div role="alert" className="tracking-alert tracking-alert-error">
            {error}
          </div>
        )}

        {aviso && (
          <div role="status" className="tracking-alert tracking-alert-success">
            {aviso}
          </div>
        )}

        {solicitud && (
          <section className="tracking-result" aria-live="polite">
            <header className="tracking-result-header tracking-card">
              <div className="tracking-result-title">
                <span className="public-eyebrow">SOLICITUD EN SEGUIMIENTO</span>
                <h2>{solicitud.asunto || 'Solicitud registrada'}</h2>
                <span className="tracking-code">{solicitud.identificador || codigo.trim().toUpperCase()}</span>
              </div>

              <span className={`tracking-status tracking-status-${obtenerClaseEstado(solicitud.estadoCodigo)}`}>
                {estadoTexto}
              </span>
            </header>

            <section className="tracking-card tracking-progress-card">
              <div className="tracking-section-heading">
                <div>
                  <span className="tracking-kicker">ESTADO DEL PROCESO</span>
                  <h3>Seguimiento del cambio</h3>
                </div>
                {ultimaActualizacion && (
                  <div className="tracking-updated">
                    <span>Última actualización</span>
                    <strong>{fechaLegible(ultimaActualizacion)}</strong>
                  </div>
                )}
              </div>

              <ol className="tracking-steps" aria-label="Etapas del proceso">
                {ETAPAS.map((etapa, indice) => {
                  let clase = 'tracking-step-pending'

                  if (progreso?.completadas.includes(indice)) {
                    clase = 'tracking-step-done'
                  } else if (progreso?.activas.includes(indice)) {
                    clase = 'tracking-step-current'
                  } else if (progreso?.rechazadas.includes(indice)) {
                    clase = 'tracking-step-rejected'
                  }

                  return (
                    <li className={`tracking-step ${clase}`} key={etapa}>
                      <span className="tracking-step-marker">
                        {clase === 'tracking-step-done' ? '✓' : indice + 1}
                      </span>
                      <span className="tracking-step-label">{etapa}</span>
                    </li>
                  )
                })}
              </ol>

              {progreso ? (
                <div className="tracking-progress-note">
                  <strong>{progreso.titulo}</strong>
                  <span>{progreso.descripcion}</span>
                </div>
              ) : (
                <div className="tracking-progress-note">
                  <strong>{estadoTexto}</strong>
                  <span>Consulta el historial para ver los movimientos registrados.</span>
                </div>
              )}
            </section>

            <div className="tracking-summary-grid">
              <DatoResumen titulo="Sistema" valor={solicitud.sistema} />
              <DatoResumen titulo="Prioridad" valor={solicitud.prioridad} />
              <DatoResumen titulo="Fecha de envío" valor={fechaLegible(solicitud.fechaEnvio)} />
            </div>

            {solicitud.descripcion && (
              <section className="tracking-card tracking-description-card">
                <div className="tracking-section-heading">
                  <div>
                    <span className="tracking-kicker">DETALLE</span>
                    <h3>Descripción de la solicitud</h3>
                  </div>
                </div>
                <p className="tracking-preserve">{solicitud.descripcion}</p>
              </section>
            )}

            <div className="tracking-columns">
              <section className="tracking-card tracking-history-card">
                <div className="tracking-section-heading">
                  <div>
                    <span className="tracking-kicker">MOVIMIENTOS</span>
                    <h3>Historial</h3>
                  </div>
                  <span className="tracking-count">{historial.length}</span>
                </div>

                {historial.length ? (
                  <ol className="tracking-timeline">
                    {historial.map((movimiento, indice) => (
                      <li className="tracking-timeline-item" key={`${movimiento.fecha || 'movimiento'}-${indice}`}>
                        <span className="tracking-timeline-dot" aria-hidden="true" />
                        <div className="tracking-timeline-content">
                          <strong>{obtenerEstado(movimiento.estadoCodigo, movimiento.estado)}</strong>
                          <time dateTime={movimiento.fecha || undefined}>
                            {fechaLegible(movimiento.fecha)}
                          </time>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="tracking-empty">Todavía no hay movimientos registrados.</p>
                )}
              </section>

              <section className="tracking-card tracking-messages-card">
                <div className="tracking-section-heading">
                  <div>
                    <span className="tracking-kicker">COMUNICACIÓN</span>
                    <h3>Observaciones</h3>
                  </div>
                  <span className="tracking-count">{mensajes.length}</span>
                </div>

                {mensajes.length ? (
                  <div className="tracking-messages">
                    {mensajes.map((mensaje, indice) => (
                      <article className="tracking-message" key={mensaje.idMensaje || `${mensaje.fecha || 'mensaje'}-${indice}`}>
                        <div className="tracking-message-heading">
                          <strong>{etiquetaEmisor(mensaje.emisor)}</strong>
                          <time dateTime={mensaje.fecha || undefined}>
                            {fechaLegible(mensaje.fecha)}
                          </time>
                        </div>
                        <p className="tracking-preserve">{mensaje.mensaje}</p>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="tracking-empty">No hay observaciones registradas.</p>
                )}
              </section>
            </div>

            {solicitud.estadoCodigo === 'PENDIENTE_CLIENTE' && (
              <form className="tracking-card tracking-response-card" onSubmit={responder}>
                <div className="tracking-section-heading">
                  <div>
                    <span className="tracking-kicker">ACCIÓN REQUERIDA</span>
                    <h3>Enviar información adicional</h3>
                  </div>
                  <span className="tracking-status tracking-status-warning">Pendiente</span>
                </div>

                <label htmlFor="respuesta-seguimiento">
                  Tu respuesta
                  <textarea
                    id="respuesta-seguimiento"
                    className="form-control"
                    rows={4}
                    required
                    minLength={2}
                    maxLength={2000}
                    value={respuesta}
                    onChange={(evento) => setRespuesta(evento.target.value)}
                    placeholder="Escribe la información solicitada…"
                  />
                </label>

                <div className="tracking-response-footer">
                  <span>{respuesta.length}/2000</span>
                  <button
                    className="btn btn-primary"
                    disabled={enviando || respuesta.trim().length < 2}
                    type="submit"
                  >
                    {enviando ? 'Enviando…' : 'Enviar respuesta'}
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        <footer className="tracking-footer">
          <Link to="/solicitud">Registrar otra solicitud</Link>
          <span>·</span>
          <Link to="/login">UtaFlow</Link>
        </footer>
      </div>
    </main>
  )
}
