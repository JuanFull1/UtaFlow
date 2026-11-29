import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext.js'
import { solicitudesInternasService as api } from '../../services/solicitudesInternasService.js'
import { confirmarAccion, mostrarAviso } from '../../services/avisosUI.js'
import './ImplementacionGuiada.css'
import './RevisionCierreComite.css'

const CRITERIOS = [
  {
    campo: 'cambioRealizado',
    columna: 'AudCambioRealizado',
    titulo: 'Cumplimiento del cambio',
    detalle: 'El resultado corresponde a la solicitud aprobada.',
  },
  {
    campo: 'revisionTecnica',
    columna: 'AudRevisionTecnica',
    titulo: 'Pruebas y revisión técnica',
    detalle: 'Se verificaron las pruebas y el funcionamiento.',
  },
  {
    campo: 'procesoSeguido',
    columna: 'AudProcesoSeguido',
    titulo: 'Proceso de control de cambios',
    detalle: 'Se respetaron las etapas y decisiones del comité.',
  },
  {
    campo: 'cambioRegistrado',
    columna: 'AudCambioRegistrado',
    titulo: 'Registro y trazabilidad',
    detalle: 'Se registraron autor, fecha, versión y evidencias.',
  },
  {
    campo: 'relacionadosActualizados',
    columna: 'AudRelacionadosActualizados',
    titulo: 'Documentación relacionada',
    detalle: 'La documentación corresponde al cambio realizado.',
  },
]

const RESULTADOS = [
  {
    codigo: 'EXITOSO',
    titulo: 'Exitoso',
    detalle: 'Todos los criterios de revisión se cumplen.',
    clase: 'exitoso',
    icono: '✓',
  },
  {
    codigo: 'INCOMPLETO',
    titulo: 'Incompleto',
    detalle: 'Existen actividades o requisitos pendientes.',
    clase: 'incompleto',
    icono: '!',
  },
  {
    codigo: 'FALLIDO',
    titulo: 'Fallido',
    detalle: 'El resultado del cambio no fue satisfactorio.',
    clase: 'fallido',
    icono: '×',
  },
]

function leer(ciclo, propiedad) {
  return ciclo?.[propiedad] ??
    ciclo?.[propiedad[0].toLowerCase() + propiedad.slice(1)] ??
    null
}

function fecha(valor) {
  if (!valor) return 'Pendiente'

  const dato = new Date(valor)

  return Number.isNaN(dato.getTime())
    ? 'Pendiente'
    : dato.toLocaleString('es-EC')
}

function EnlaceGitHub({ url }) {
  if (!/^https:\/\/github\.com\//i.test(url || '')) {
    return null
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="ufrev-link"
    >
      <svg
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58v-2.23c-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.23 1.84 1.23 1.07 1.83 2.81 1.3 3.5.99.11-.78.42-1.39.76-1.71-2.67-.3-5.47-1.34-5.47-5.93 0-1.31.47-2.38 1.23-3.22-.12-.3-.53-1.52.12-3.17 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.65 1.65.24 2.87.12 3.17.76.84 1.22 1.91 1.22 3.22 0 4.61-2.81 5.62-5.49 5.92.43.37.82 1.1.82 2.22v3.31c0 .32.22.69.83.57C20.56 21.79 24 17.3 24 12 24 5.37 18.63 0 12 0z"/>
      </svg>
      Ver evidencia en GitHub ↗
    </a>
  )
}

function Dato({ titulo, valor }) {
  return (
    <article>
      <span>{titulo}</span>
      <strong>{valor || 'Pendiente'}</strong>
    </article>
  )
}

function Evidencia({ ciclo }) {
  if (!leer(ciclo, 'FechaImplementacion')) return null

  return (
    <section className="ufrev-section">
      <div className="ufdev-section-title">
        <strong>Implementación registrada</strong>
        <span className="ufdev-chip verified">Entregada</span>
      </div>

      <div className="ufdev-resources">
        <Dato
          titulo="Desarrollador"
          valor={leer(ciclo, 'Implementador')}
        />
        <Dato
          titulo="Revisión integrada"
          valor={leer(ciclo, 'VersionLiberada')}
        />
        <Dato
          titulo="Fecha de entrega"
          valor={fecha(leer(ciclo, 'FechaImplementacion'))}
        />
      </div>

      <div className="ufdev-resources">
        <Dato
          titulo="Rama de trabajo"
          valor={leer(ciclo, 'RamaGit')}
        />

        <article>
          <span>Evidencia técnica</span>
          <EnlaceGitHub url={leer(ciclo, 'EnlaceGit')} />
        </article>
      </div>

      {leer(ciclo, 'NotasImplementacion') && (
        <details className="ufrev-details">
          <summary>Pruebas y notas de implementación</summary>
          <p>{leer(ciclo, 'NotasImplementacion')}</p>
        </details>
      )}
    </section>
  )
}

function Indicadores({ valores }) {
  const conformes = valores.filter(v => v === true).length
  const noConformes = valores.filter(v => v === false).length
  const pendientes = valores.length - conformes - noConformes

  return (
    <>
      <div className="ufrev-metrics">
        <article className="conforme">
          <span>Conformes</span>
          <strong>{conformes}</strong>
        </article>
        <article className="no-conforme">
          <span>No conformes</span>
          <strong>{noConformes}</strong>
        </article>
        <article>
          <span>Pendientes</span>
          <strong>{pendientes}</strong>
        </article>
      </div>

      <div
        className="ufrev-bar"
        role="img"
        aria-label={`${conformes} conformes, ${noConformes} no conformes y ${pendientes} pendientes`}
      >
        <div style={{ width: `${conformes / valores.length * 100}%` }} />
        <div style={{ width: `${noConformes / valores.length * 100}%` }} />
      </div>
    </>
  )
}

function ResumenRevision({ ciclo }) {
  if (!leer(ciclo, 'FechaRevision')) return null

  const valores = CRITERIOS.map(item =>
    leer(ciclo, item.columna)
  )

  return (
    <section className="ufrev-section">
      <div className="ufdev-section-title">
        <strong>Revisión registrada</strong>
        <span className="ufdev-chip verified">Completada</span>
      </div>

      <div className="ufdev-resources">
        <Dato
          titulo="Revisado por"
          valor={leer(ciclo, 'Revisor')}
        />
        <Dato
          titulo="Fecha de revisión"
          valor={fecha(leer(ciclo, 'FechaRevision'))}
        />
      </div>

      <Indicadores valores={valores} />

      <div className="ufrev-checklist">
        {CRITERIOS.map((item, indice) => (
          <div
            key={item.campo}
            className="ufrev-check"
          >
            <div className="ufrev-check-info">
              <small>0{indice + 1}</small>
              <strong>{item.titulo}</strong>
              <span>{item.detalle}</span>
            </div>

            <span className={`ufrev-status ${
              valores[indice] === true
                ? 'ok'
                : valores[indice] === false
                  ? 'bad'
                  : 'pending'
            }`}>
              {valores[indice] === true
                ? '✓ Conforme'
                : valores[indice] === false
                  ? 'No conforme'
                  : 'Pendiente'}
            </span>
          </div>
        ))}
      </div>

      {leer(ciclo, 'ObservacionesRevision') && (
        <div className="ufrev-notes">
          <strong>Observaciones</strong>
          <p>{leer(ciclo, 'ObservacionesRevision')}</p>
        </div>
      )}
    </section>
  )
}

export default function RevisionCierreComite({
  solicitud,
  etapa,
  ocupado = false,
  onActualizado,
}) {
  const { usuario } = useAuth()

  const id = solicitud.id
  const estado = solicitud.estadoCodigo
  const esRevision = etapa === 'REVISIÓN'

  const [ciclo, setCiclo] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [refresco, setRefresco] = useState(0)

  const [revision, setRevision] = useState(() =>
    Object.fromEntries(
      CRITERIOS.map(item => [item.campo, null])
    )
  )

  const [observaciones, setObservaciones] = useState('')
  const [resultado, setResultado] = useState('')
  const [comentario, setComentario] = useState('')

  useEffect(() => {
    let activo = true

    api.ciclo(id)
      .then(respuesta => {
        if (activo) {
          setCiclo(respuesta || null)
          setError('')
        }
      })
      .catch(e => {
        if (activo) {
          setCiclo(null)
          setError(e.message || 'No se pudo cargar el ciclo.')
        }
      })
      .finally(() => {
        if (activo) setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [id, refresco])

  const implementadorId = Number(
    leer(ciclo, 'IdImplementador')
  )

  const usuarioId = Number(usuario?.id)

  const identidadValida =
    Number.isInteger(usuarioId) &&
    usuarioId > 0 &&
    Number.isInteger(implementadorId) &&
    implementadorId > 0

  const esAutor =
    identidadValida &&
    usuarioId === implementadorId

  const implementado = Boolean(
    leer(ciclo, 'FechaImplementacion')
  )

  const revisado = Boolean(
    leer(ciclo, 'FechaRevision')
  )

  const cerrado = estado === 'CERRADA'

  const valores = CRITERIOS.map(item =>
    revision[item.campo]
  )

  const respondidos = valores.every(v => v !== null)
  const hayIncumplimiento = valores.includes(false)

  const todoConforme = CRITERIOS.every(item =>
    leer(ciclo, item.columna) === true
  )

  const disponible =
    !cargando &&
    !error &&
    identidadValida &&
    !esAutor &&
    !guardando &&
    !ocupado

  const puedeRevisar =
    disponible &&
    implementado &&
    estado === 'EN_REVISION' &&
    !revisado

  const puedeCerrar =
    disponible &&
    estado === 'EN_REVISION' &&
    revisado

  const revisionValida =
    respondidos &&
    (!hayIncumplimiento || Boolean(observaciones.trim()))

  const cierreValido =
    Boolean(resultado) &&
    (resultado !== 'EXITOSO' || todoConforme) &&
    (resultado === 'EXITOSO' || Boolean(comentario.trim()))

  function actualizar() {
    setCargando(true)
    setError('')
    setRefresco(n => n + 1)
  }

  async function actualizarGuardado() {
    try {
      setCiclo(await api.ciclo(id))
      await onActualizado?.()
    } catch {
      setError('Operación registrada. Actualiza la solicitud.')
    }
  }

  async function guardarRevision(e) {
    e.preventDefault()

    if (!puedeRevisar || !revisionValida) return

    const confirmado = await confirmarAccion({
      titulo: 'Registrar revisión',
      mensaje: 'Se guardarán los resultados de la auditoría.',
      textoConfirmar: 'Guardar revisión',
    })

    if (!confirmado) return

    setGuardando(true)

    try {
      await api.registrarRevision(id, {
        ...revision,
        observaciones: observaciones.trim() || null,
      })

      await actualizarGuardado()
    } catch (err) {
      mostrarAviso({
        tipo: 'error',
        titulo: 'No se pudo registrar',
        mensaje: err.message,
      })
    } finally {
      setGuardando(false)
    }
  }

  async function guardarCierre(e) {
    e.preventDefault()

    if (!puedeCerrar || !cierreValido) return

    const confirmado = await confirmarAccion({
      titulo: 'Confirmar cierre',
      mensaje: `Resultado final: ${resultado}.`,
      textoConfirmar: 'Cerrar cambio',
    })

    if (!confirmado) return

    setGuardando(true)

    try {
      await api.cerrarCambio(id, {
        resultado,
        comentario: comentario.trim() || null,
      })

      await actualizarGuardado()
    } catch (err) {
      mostrarAviso({
        tipo: 'error',
        titulo: 'No se pudo cerrar',
        mensaje: err.message,
      })
    } finally {
      setGuardando(false)
    }
  }

  const cierreRegistrado = RESULTADOS.find(item =>
    item.codigo === leer(ciclo, 'ResultadoCierre')
  )

  return (
    <section className="ufdev ufrev">
      <header className="ufdev-header">
        <div className="ufdev-heading">
          <div className="ufdev-logo" aria-hidden="true">
            {esRevision ? '✓' : '✦'}
          </div>

          <div>
            <span className="ufdev-kicker">
              ETAPA {esRevision ? '05' : '06'}
              {' · CONTROL DE CONFIGURACIÓN'}
            </span>

            <h3>
              {esRevision
                ? 'Revisión postimplementación'
                : 'Cierre del cambio'}
            </h3>

            <p>{solicitud.asunto || solicitud.titulo}</p>
          </div>
        </div>

        <button
          type="button"
          className="ufdev-button ufdev-secondary"
          disabled={cargando || guardando}
          onClick={actualizar}
        >
          {cargando ? 'Consultando…' : '↻ Actualizar'}
        </button>
      </header>

      {error && (
        <div className="ufdev-warning" role="alert">
          {error}
        </div>
      )}

      {cargando && (
        <p>Cargando información…</p>
      )}

      {!cargando && !error && (
        <>
          {!implementado && (
            <div className="ufdev-warning">
              Pendiente de entrega de la implementación.
            </div>
          )}

          {implementado && (
            <Evidencia ciclo={ciclo} />
          )}

          {implementado &&
            !cerrado &&
            esAutor && (
              <div className="ufrev-notice">
                <strong>Consulta de evidencias</strong>
                <p>Otro integrante del comité debe revisar y cerrar este cambio.</p>
              </div>
            )}

          {implementado &&
            !cerrado &&
            !identidadValida && (
              <div className="ufdev-warning">
                No se pudo verificar la identidad del responsable.
              </div>
            )}

          {revisado && (
            <ResumenRevision ciclo={ciclo} />
          )}

          {esRevision && puedeRevisar && (
            <form
              className="ufrev-section"
              onSubmit={guardarRevision}
            >
              <div className="ufdev-section-title">
                <strong>Lista de verificación</strong>
                <span>{valores.filter(v => v !== null).length}/5</span>
              </div>

              <Indicadores valores={valores} />

              <div className="ufrev-checklist">
                {CRITERIOS.map((item, indice) => (
                  <div
                    className="ufrev-check"
                    key={item.campo}
                  >
                    <div className="ufrev-check-info">
                      <small>0{indice + 1}</small>
                      <strong>{item.titulo}</strong>
                      <span>{item.detalle}</span>
                    </div>

                    <div
                      className="ufrev-options"
                      role="group"
                      aria-label={item.titulo}
                    >
                      <button
                        type="button"
                        aria-pressed={revision[item.campo] === true}
                        className={revision[item.campo] === true ? 'yes active' : 'yes'}
                        onClick={() => setRevision(prev => ({
                          ...prev,
                          [item.campo]: true,
                        }))}
                      >
                        Sí
                      </button>

                      <button
                        type="button"
                        aria-pressed={revision[item.campo] === false}
                        className={revision[item.campo] === false ? 'no active' : 'no'}
                        onClick={() => setRevision(prev => ({
                          ...prev,
                          [item.campo]: false,
                        }))}
                      >
                        No
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <label className="ufrev-label">
                Observaciones {hayIncumplimiento ? '*' : ''}
                <textarea
                  value={observaciones}
                  maxLength={2000}
                  required={hayIncumplimiento}
                  rows={4}
                  placeholder="Resultados de pruebas y hallazgos."
                  onChange={e => setObservaciones(e.target.value)}
                />
              </label>

              {hayIncumplimiento && (
                <div className="ufdev-warning">
                  Registra las no conformidades encontradas.
                </div>
              )}

              <button
                className="ufdev-button"
                type="submit"
                disabled={!revisionValida || guardando}
              >
                {guardando ? 'Guardando…' : 'Registrar revisión'}
              </button>
            </form>
          )}

          {esRevision && revisado && !cerrado && (
            <div className="ufrev-notice">
              <strong>Revisión completada</strong>
              <p>Continúa en la etapa 06 · Cierre.</p>
            </div>
          )}

          {!esRevision && !revisado && !cerrado && implementado && (
            <div className="ufdev-warning">
              Registra primero la revisión postimplementación.
            </div>
          )}

          {!esRevision && puedeCerrar && (
            <form
              className="ufrev-section"
              onSubmit={guardarCierre}
            >
              <div className="ufdev-section-title">
                <strong>Resultado final</strong>
              </div>

              {!todoConforme && (
                <div className="ufdev-warning">
                  El cambio contiene criterios no conformes.
                </div>
              )}

              <div className="ufrev-results">
                {RESULTADOS.map(item => (
                  <button
                    type="button"
                    key={item.codigo}
                    className={`ufrev-result ${item.clase} ${
                      resultado === item.codigo ? 'selected' : ''
                    }`}
                    aria-pressed={resultado === item.codigo}
                    disabled={
                      item.codigo === 'EXITOSO' &&
                      !todoConforme
                    }
                    onClick={() => setResultado(item.codigo)}
                  >
                    <span className="ufrev-result-icon">
                      {item.icono}
                    </span>
                    <strong>{item.titulo}</strong>
                    <small>{item.detalle}</small>
                  </button>
                ))}
              </div>

              <label className="ufrev-label">
                Comentario de cierre {
                  resultado && resultado !== 'EXITOSO' ? '*' : ''
                }
                <textarea
                  value={comentario}
                  maxLength={1000}
                  required={Boolean(resultado && resultado !== 'EXITOSO')}
                  rows={4}
                  placeholder="Resultado, cumplimiento y observaciones finales."
                  onChange={e => setComentario(e.target.value)}
                />
              </label>

              <button
                className="ufdev-button"
                type="submit"
                disabled={!cierreValido || guardando}
              >
                {guardando ? 'Registrando…' : 'Cerrar cambio'}
              </button>
            </form>
          )}

          {cerrado && (
            <section className={`ufrev-closed ${
              cierreRegistrado?.clase || ''
            }`}>
              <div className="ufrev-closed-heading">
                <span className="ufrev-result-icon">
                  {cierreRegistrado?.icono || '✓'}
                </span>

                <div>
                  <span className="ufdev-kicker">
                    CAMBIO CERRADO
                  </span>

                  <h4>{cierreRegistrado?.titulo || 'Cerrado'}</h4>
                </div>
              </div>

              <div className="ufdev-resources">
                <Dato
                  titulo="Cerrado por"
                  valor={leer(ciclo, 'CerradoPor')}
                />

                <Dato
                  titulo="Fecha de cierre"
                  valor={fecha(leer(ciclo, 'FechaCierre'))}
                />

                <Dato
                  titulo="Resultado"
                  valor={leer(ciclo, 'ResultadoCierre')}
                />
              </div>

              {leer(ciclo, 'ComentarioCierre') && (
                <div className="ufrev-notes">
                  <strong>Comentario final</strong>
                  <p>{leer(ciclo, 'ComentarioCierre')}</p>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </section>
  )
}
