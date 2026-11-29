import RevisionCierreComite from './RevisionCierreComite.jsx'
import GitHubPreparacionPanel from './GitHubPreparacionPanel.jsx'
import './ImplementacionUtaFlow.css'

import { useEffect, useState } from 'react'
import { apiAutenticada } from '../../services/authService.js'
import { solicitudesInternasService as api } from '../../services/solicitudesInternasService.js'
import {
  confirmarAccion,
  mostrarAviso,
} from '../../services/avisosUI.js'

import GitHubAsignacionComite from './GitHubAsignacionComite.jsx'
import ImplementacionAsignada from './ImplementacionAsignada.jsx'

const REVISIONES = [
  [
    'cambioRealizado',
    'AudCambioRealizado',
    'El cambio corresponde a lo aprobado',
  ],
  [
    'revisionTecnica',
    'AudRevisionTecnica',
    'Se realizaron las pruebas y la revisión técnica',
  ],
  [
    'procesoSeguido',
    'AudProcesoSeguido',
    'Se respetó el proceso acordado',
  ],
  [
    'cambioRegistrado',
    'AudCambioRegistrado',
    'Quedaron registrados autor, fecha y versión',
  ],
  [
    'relacionadosActualizados',
    'AudRelacionadosActualizados',
    'Se actualizaron los documentos relacionados',
  ],
]

const REVISION_INICIAL = {
  cambioRealizado: false,
  revisionTecnica: false,
  procesoSeguido: false,
  cambioRegistrado: false,
  relacionadosActualizados: false,
  observaciones: '',
}

function leer(ciclo, nombre) {
  return (
    ciclo?.[nombre] ??
    ciclo?.[
      nombre[0].toLowerCase() + nombre.slice(1)
    ] ??
    null
  )
}

function fecha(valor) {
  if (!valor) return '—'

  const dato = new Date(valor)

  return Number.isNaN(dato.getTime())
    ? '—'
    : dato.toLocaleString('es-EC')
}

function Dato({ titulo, valor }) {
  if (
    valor === null ||
    valor === undefined ||
    valor === ''
  ) {
    return null
  }

  return (
    <div className="mb-3">
      <small className="d-block text-muted mb-1">
        {titulo}
      </small>

      <strong className="uf-pre">
        {String(valor)}
      </strong>
    </div>
  )
}

function ResumenImplementacion({ ciclo }) {
  if (!leer(ciclo, 'FechaImplementacion')) {
    return null
  }

  const enlace = leer(ciclo, 'EnlaceGit')

  return (
    <div className="border rounded-3 p-3 mb-3">
      <h3 className="h6 mb-3">
        Implementación registrada
      </h3>

      <div className="row">
        <div className="col-md-6">
          <Dato
            titulo="Versión liberada"
            valor={leer(ciclo, 'VersionLiberada')}
          />
        </div>

        <div className="col-md-6">
          <Dato
            titulo="Implementado por"
            valor={leer(ciclo, 'Implementador')}
          />
        </div>

        <div className="col-md-6">
          <Dato
            titulo="Fecha"
            valor={fecha(
              leer(ciclo, 'FechaImplementacion')
            )}
          />
        </div>

        <div className="col-md-6">
          <Dato
            titulo="Rama Git"
            valor={leer(ciclo, 'RamaGit')}
          />
        </div>
      </div>

      {/^https:\/\/github\.com\//i.test(enlace || '') && (
        <a
          href={enlace}
          target="_blank"
          rel="noopener noreferrer"
        >
          Ver evidencia en GitHub
        </a>
      )}

      <Dato
        titulo="Notas"
        valor={leer(ciclo, 'NotasImplementacion')}
      />
    </div>
  )
}

function ResumenRevision({ ciclo }) {
  if (!leer(ciclo, 'FechaRevision')) {
    return null
  }

  return (
    <div className="border rounded-3 p-3 mb-3">
      <h3 className="h6">
        Revisión registrada
      </h3>

      <p className="text-muted small mb-3">
        {fecha(leer(ciclo, 'FechaRevision'))}
        {' · '}
        {leer(ciclo, 'Revisor') || 'Comité'}
      </p>

      <div className="d-grid gap-2">
        {REVISIONES.map(([, columna, texto]) => (
          <div
            key={columna}
            className="d-flex justify-content-between gap-3"
          >
            <span>{texto}</span>

            <strong>
              {leer(ciclo, columna) ? 'Sí' : 'No'}
            </strong>
          </div>
        ))}
      </div>

      <Dato
        titulo="Observaciones"
        valor={leer(ciclo, 'ObservacionesRevision')}
      />
    </div>
  )
}

function EtapasFinalesComiteImplementacion({
  solicitud,
  etapa,
  ocupado = false,
  onActualizado,
}) {
  const id = solicitud.id
  const estado = solicitud.estadoCodigo

  const [ciclo, setCiclo] = useState(null)

  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const [revision, setRevision] = useState({
    ...REVISION_INICIAL,
  })

  const [cierre, setCierre] = useState({
    resultado: '',
    comentario: '',
  })

  const [integracion, setIntegracion] = useState(
    'consultando'
  )

  const [actualizacionAsignacion, setActualizacionAsignacion] = useState(0)
  const [revisionActividad, setRevisionActividad] = useState(0)
  const [filtroActividad, setFiltroActividad] = useState('todos')
  const [github, setGithub] = useState(null)
  const [consultandoGitHub, setConsultandoGitHub] = useState(false)

  // ===============================================
  // CARGAR EL CICLO DEL CAMBIO
  // ===============================================

  useEffect(() => {
    let activo = true

    api.ciclo(id)
      .then((resultado) => {
        if (!activo) return

        const guardado = resultado || null

        setCiclo(guardado)

        setRevision({
          ...REVISION_INICIAL,

          ...Object.fromEntries(
            REVISIONES.map(([campo, columna]) => [
              campo,
              Boolean(leer(guardado, columna)),
            ])
          ),

          observaciones:
            leer(guardado, 'ObservacionesRevision') || '',
        })
      })
      .catch((e) => {
        if (activo) {
          setError(
            e.message ||
            'No se pudo consultar el ciclo.'
          )
        }
      })
      .finally(() => {
        if (activo) setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [id, estado])

  // ===============================================
  // COMPROBAR DISPONIBILIDAD DE LA ASIGNACION
  // ===============================================

  useEffect(() => {
    const estados = [
      'APROBADA',
      'EN_IMPLEMENTACION',
      'EN_REVISION',
      'CERRADA',
    ]

    if (
      etapa !== 'IMPLEMENTACIÓN' ||
      !estados.includes(estado)
    ) {
      return
    }

    let activo = true

    apiAutenticada(
      `/api/github/asignaciones/${id}`
    )
      .then(() => {
        if (activo) {
          setIntegracion('disponible')
        }
      })
      .catch(() => {
        if (activo) {
          setIntegracion('no_disponible')
        }
      })

    return () => {
      activo = false
    }
  }, [etapa, id, estado])

  const revisado = Boolean(
    leer(ciclo, 'FechaRevision')
  )

  const cerrado = estado === 'CERRADA'

  const puedeRevisar =
    estado === 'EN_REVISION' &&
    !revisado &&
    !ocupado &&
    !guardando

  const puedeCerrar =
    estado === 'EN_REVISION' &&
    revisado &&
    !ocupado &&
    !guardando

  // ===============================================
  // REGISTRAR REVISION
  // ===============================================

  async function guardarRevision(evento) {
    evento.preventDefault()

    if (!puedeRevisar) return

    setGuardando(true)
    setError('')

    try {
      await api.registrarRevision(id, {
        ...revision,
        observaciones:
          revision.observaciones.trim() || null,
      })

      try {
        setCiclo(await api.ciclo(id))
        await onActualizado?.()
      } catch {
        setError(
          'La revisión se guardó, pero no se pudo actualizar la pantalla.'
        )
      }
    } catch (e) {
      mostrarAviso({
        tipo: 'error',
        titulo: 'No se guardó la revisión',
        mensaje: e.message,
      })
    } finally {
      setGuardando(false)
    }
  }

  // ===============================================
  // CERRAR CAMBIO
  // ===============================================

  async function guardarCierre(evento) {
    evento.preventDefault()

    if (!puedeCerrar || !cierre.resultado) return

    if (
      cierre.resultado !== 'EXITOSO' &&
      !cierre.comentario.trim()
    ) {
      return
    }

    const confirmado = await confirmarAccion({
      titulo: 'Cerrar cambio',
      mensaje:
        'El cierre dejará registrado el resultado final de esta solicitud.',
      textoConfirmar: 'Confirmar cierre',
    })

    if (!confirmado) return

    setGuardando(true)
    setError('')

    try {
      await api.cerrarCambio(id, {
        resultado: cierre.resultado,
        comentario:
          cierre.comentario.trim() || null,
      })

      try {
        setCiclo(await api.ciclo(id))
        await onActualizado?.()
      } catch {
        setError(
          'El cambio se cerró, pero no se pudo actualizar la pantalla.'
        )
      }
    } catch (e) {
      mostrarAviso({
        tipo: 'error',
        titulo: 'No se pudo cerrar',
        mensaje: e.message,
      })
    } finally {
      setGuardando(false)
    }
  }

  // ===============================================
  // CONSULTAR ACTIVIDAD DE GITHUB
  // ===============================================

  useEffect(() => {
    if (
      etapa !== 'IMPLEMENTACIÓN' ||
      ![
        'APROBADA',
        'EN_IMPLEMENTACION',
        'EN_REVISION',
        'CERRADA',
      ].includes(estado)
    ) {
      return
    }

    let activo = true

    api.actividadGitHub(id)
      .then((resultado) => {
        if (activo) setGithub(resultado)
      })
      .catch((e) => {
        if (activo) {
          setGithub({
            actividad: [],
            aviso: e.message || 'No se pudo consultar GitHub.',
          })
        }
      })
      .finally(() => {
        if (activo) setConsultandoGitHub(false)
      })

    return () => {
      activo = false
    }
  }, [id, estado, etapa, revisionActividad, actualizacionAsignacion])

  function consultarGitHub() {
    setConsultandoGitHub(true)
    setRevisionActividad((n) => n + 1)
  }

  const actividad = github?.actividad || []

  const commits = actividad.filter(
    (item) => item.tipo?.toLowerCase() === 'commit'
  )

  const pullRequests = actividad.filter(
    (item) => item.tipo?.toLowerCase() === 'pull request'
  )

  const actividadVisible =
    filtroActividad === 'commits'
      ? commits
      : filtroActividad === 'pulls'
        ? pullRequests
        : actividad

  const numeroEtapa =
    etapa === 'IMPLEMENTACIÓN'
      ? '04'
      : etapa === 'REVISIÓN'
        ? '05'
        : '06'

  const habilitado = [
    'APROBADA',
    'EN_IMPLEMENTACION',
    'EN_REVISION',
    'CERRADA',
  ].includes(estado)

  // ===============================================
  // INTERFAZ
  // ===============================================

  return (
    <section className={
      etapa === 'IMPLEMENTACIÓN'
        ? 'uf-card ufi-stage'
        : 'uf-card'
    }>
      <span className="uf-kicker">
        ETAPA {numeroEtapa}
      </span>

      <h2>
        {etapa === 'IMPLEMENTACIÓN'
          ? 'Implementación'
          : etapa === 'REVISIÓN'
            ? 'Revisión'
            : 'Cierre'}
      </h2>

      {error && (
        <p className="alert alert-warning" role="status">
          {error}
        </p>
      )}

      {cargando && (
        <p className="text-muted">
          Cargando información…
        </p>
      )}

      {/* =========================================
          ETAPA 04 - IMPLEMENTACION
      ========================================= */}

      {!cargando && etapa === 'IMPLEMENTACIÓN' && (
        <>
          {!habilitado ? (
            <p className="text-muted">
              La implementación se habilita después
              de la aprobación.
            </p>
          ) : (
            <>
              {integracion === 'consultando' && (
                <p className="text-muted">
                  Consultando asignación…
                </p>
              )}

              {integracion === 'disponible' && (
                <GitHubAsignacionComite
                  idSolicitud={id}
                  estado={estado}
                  onAsignado={() => {
                    setActualizacionAsignacion((n) => n + 1)
                  }}
                />
              )}

              {integracion === 'no_disponible' && (
                <p className="uf-hint">
                  La asignación de desarrolladores
                  todavía no está disponible
                  en esta API.
                </p>
              )}

              <GitHubPreparacionPanel
                key={`recursos-${id}-${estado}-${actualizacionAsignacion}`}
                idSolicitud={id}
                mostrarResponsable={false}
                onPreparado={consultarGitHub}
              />

              <div className="ufi-panel ufi-ejecucion">
                <span className="ufi-kicker">
                  03 · EJECUCIÓN DEL CAMBIO
                </span>

                <ImplementacionAsignada
                  key={`${id}-${estado}-${actualizacionAsignacion}`}
                  idSolicitud={id}
                  estado={estado}
                  onActualizado={onActualizado}
                />
              </div>

              {estado === 'APROBADA' && (
                <p className="uf-hint mt-3">
                  Pendiente de inicio por el
                  desarrollador asignado.
                </p>
              )}

              {estado === 'EN_IMPLEMENTACION' && (
                <p className="uf-hint mt-3">
                  El cambio se encuentra en implementación.
                </p>
              )}

              <ResumenImplementacion ciclo={ciclo} />

              <section className="ufi-panel ufi-actividad">
                <div className="ufi-heading">
                  <div>
                    <span className="ufi-kicker">
                      04 · ACTIVIDAD Y EVIDENCIAS
                    </span>

                    <h3>Actividad de GitHub</h3>

                    <p>
                      Registros encontrados mediante el
                      identificador del cambio.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="ufi-btn ufi-btn-secondary"
                    disabled={consultandoGitHub}
                    onClick={consultarGitHub}
                  >
                    {consultandoGitHub
                      ? 'Actualizando…'
                      : 'Actualizar'}
                  </button>
                </div>

                <div className="ufi-grid">
                  <article className="ufi-metric">
                    <span>Commits consultados</span>
                    <strong>
                      {github && !consultandoGitHub
                        ? commits.length
                        : '—'}
                    </strong>
                  </article>

                  <article className="ufi-metric">
                    <span>Pull requests consultados</span>
                    <strong>
                      {github && !consultandoGitHub
                        ? pullRequests.length
                        : '—'}
                    </strong>
                  </article>
                </div>

                {github?.aviso && (
                  <p className="ufi-notice ufi-warning">
                    {github.aviso}
                  </p>
                )}

                <div className="ufi-filters">
                  {[
                    ['todos', 'Todos'],
                    ['commits', 'Commits'],
                    ['pulls', 'Pull requests'],
                  ].map(([codigo, nombre]) => (
                    <button
                      type="button"
                      key={codigo}
                      className={
                        filtroActividad === codigo
                          ? 'ufi-filter active'
                          : 'ufi-filter'
                      }
                      onClick={() => setFiltroActividad(codigo)}
                    >
                      {nombre}
                    </button>
                  ))}
                </div>

                {(!github || consultandoGitHub) && (
                  <div className="ufi-empty">
                    Consultando actividad…
                  </div>
                )}

                {github &&
                  !consultandoGitHub &&
                  !actividadVisible.length && (
                    <div className="ufi-empty">
                      <strong>Sin actividad encontrada</strong>
                      <p>
                        Los registros aparecerán cuando se
                        encuentren evidencias del cambio en GitHub.
                      </p>
                    </div>
                  )}

                {!consultandoGitHub &&
                  actividadVisible.map((item, indice) => (
                    <article
                      className="ufi-activity-item"
                      key={`${item.url}-${indice}`}
                    >
                      <div>
                        <span className="ufi-badge">
                          {item.tipo}
                        </span>

                        <strong>{item.titulo}</strong>

                        <small>
                          {item.autor || 'Autor no identificado'}
                          {' · '}
                          {fecha(item.fecha)}
                        </small>
                      </div>

                      {/^https:\/\/github\.com\//i.test(
                        item.url || ''
                      ) && (
                        <a
                          className="ufi-link"
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Ver evidencia
                        </a>
                      )}
                    </article>
                  ))}

                <small className="ufi-footnote">
                  Los indicadores representan resultados
                  consultados, no totales históricos.
                  La trazabilidad completa se encuentra en
                  el reporte de auditoría.
                </small>
              </section>
            </>
          )}
        </>
      )}

      {/* =========================================
          ETAPA 05 - REVISION
      ========================================= */}

      {!cargando && etapa === 'REVISIÓN' && (
        <>
          <ResumenImplementacion ciclo={ciclo} />

          {revisado && (
            <ResumenRevision ciclo={ciclo} />
          )}

          {puedeRevisar && (
            <form
              onSubmit={guardarRevision}
              className="d-grid gap-3"
            >
              <h3 className="h6">
                Verificación posterior a la implementación
              </h3>

              {REVISIONES.map(([campo, , texto]) => (
                <label
                  key={campo}
                  className="d-flex align-items-start gap-2"
                >
                  <input
                    type="checkbox"
                    checked={revision[campo]}
                    onChange={(evento) =>
                      setRevision((anterior) => ({
                        ...anterior,
                        [campo]: evento.target.checked,
                      }))
                    }
                  />

                  <span>{texto}</span>
                </label>
              ))}

              <label className="d-grid gap-2">
                <span className="fw-semibold">
                  Observaciones
                </span>

                <textarea
                  className="form-control"
                  rows={3}
                  maxLength={2000}
                  value={revision.observaciones}
                  onChange={(evento) =>
                    setRevision((anterior) => ({
                      ...anterior,
                      observaciones:
                        evento.target.value,
                    }))
                  }
                />
              </label>

              <div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={guardando || ocupado}
                >
                  {guardando
                    ? 'Guardando…'
                    : 'Guardar revisión'}
                </button>
              </div>
            </form>
          )}

          {!revisado && estado !== 'EN_REVISION' && (
            <p className="text-muted">
              Disponible al finalizar la implementación.
            </p>
          )}

          {revisado && !cerrado && (
            <p className="text-muted small">
              Revisión registrada. Continúa
              en la pestaña CIERRE.
            </p>
          )}
        </>
      )}

      {/* =========================================
          ETAPA 06 - CIERRE
      ========================================= */}

      {!cargando && etapa === 'CIERRE' && (
        <>
          {cerrado ? (
            <>
              <ResumenRevision ciclo={ciclo} />

              <h3 className="h6">
                Resultado final
              </h3>

              <Dato
                titulo="Resultado"
                valor={leer(ciclo, 'ResultadoCierre')}
              />

              <Dato
                titulo="Fecha"
                valor={fecha(
                  leer(ciclo, 'FechaCierre')
                )}
              />

              <Dato
                titulo="Responsable"
                valor={leer(ciclo, 'CerradoPor')}
              />

              <Dato
                titulo="Comentario"
                valor={leer(ciclo, 'ComentarioCierre')}
              />
            </>
          ) : !puedeCerrar ? (
            <p className="text-muted">
              El cierre se habilita después
              de registrar la revisión.
            </p>
          ) : (
            <form
              className="d-grid gap-3"
              onSubmit={guardarCierre}
            >
              <ResumenRevision ciclo={ciclo} />

              <fieldset>
                <legend className="h6">
                  Resultado del cambio
                </legend>

                {[
                  ['EXITOSO', 'Exitoso'],
                  ['FALLIDO', 'Fallido'],
                  ['INCOMPLETO', 'Incompleto'],
                ].map(([codigo, nombre]) => (
                  <label
                    className="d-flex align-items-center gap-2 mb-2"
                    key={codigo}
                  >
                    <input
                      type="radio"
                      name="resultado"
                      value={codigo}
                      checked={
                        cierre.resultado === codigo
                      }
                      onChange={(evento) =>
                        setCierre((anterior) => ({
                          ...anterior,
                          resultado: evento.target.value,
                        }))
                      }
                      required
                    />

                    <span>{nombre}</span>
                  </label>
                ))}
              </fieldset>

              <label className="d-grid gap-2">
                <span className="fw-semibold">
                  Comentario{' '}
                  {cierre.resultado !== 'EXITOSO'
                    ? '*'
                    : '(opcional)'}
                </span>

                <textarea
                  className="form-control"
                  rows={3}
                  maxLength={1000}
                  required={
                    cierre.resultado !== 'EXITOSO'
                  }
                  value={cierre.comentario}
                  onChange={(evento) =>
                    setCierre((anterior) => ({
                      ...anterior,
                      comentario: evento.target.value,
                    }))
                  }
                />
              </label>

              <div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={
                    !cierre.resultado ||
                    guardando ||
                    ocupado
                  }
                >
                  Cerrar cambio
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  )
}



export default function EtapasFinalesComite(props) {
  if (['REVISIÓN', 'CIERRE'].includes(props.etapa)) {
    return (
      <RevisionCierreComite
        key={`${props.solicitud.id}-${props.solicitud.estadoCodigo}-${props.etapa}`}
        {...props}
      />
    )
  }

  return <EtapasFinalesComiteImplementacion {...props} />
}

