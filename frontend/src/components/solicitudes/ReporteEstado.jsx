import { MatrizCambiosAuditoria, RedGitHubAuditoria, ParticipacionEquipo } from './AuditoriaComplementos.jsx'
import GitHubPreparacionPanel from './GitHubPreparacionPanel.jsx'
import GitHubTrazabilidadPanel from './GitHubTrazabilidadPanel.jsx'
import { useEffect, useState } from 'react'
import { apiAutenticada } from '../../services/authService.js'
import GitHubRepositorioPanel from './GitHubRepositorioPanel.jsx'
import { Barras, Donut, Paginador } from './AuditoriaUI.jsx'

import './AuditoriaModulo.css'

const URGENCIAS = {
  1: 'Baja',
  2: 'Media',
  3: 'Alta',
  4: 'Crítica',
}

const FILTROS = {
  busqueda: '',
  modulo: '',
  sistema: '',
  tipoCambio: '',
  estadoCodigo: '',
  prioridad: '',
  urgencia: '',
  impacto: '',
  responsable: '',
  implementador: '',
  revisor: '',
  resultadoCierre: '',
  fechaCampo: 'fechaEnvio',
  desde: '',
  hasta: '',
}

const CAMPOS = [
  ['modulo', 'Módulo'],
  ['sistema', 'Sistema'],
  ['tipoCambio', 'Tipo de cambio'],
  ['estadoCodigo', 'Estado'],
  ['prioridad', 'Prioridad'],
  ['urgencia', 'Urgencia'],
  ['impacto', 'Impacto'],
  ['responsable', 'Asignado a'],
  ['implementador', 'Implementado por'],
  ['revisor', 'Revisado por'],
  ['resultadoCierre', 'Resultado de cierre'],
]

const AUDITORIA = [
  ['audCambioRealizado', 'Cambio realizado correctamente'],
  ['audRevisionTecnica', 'Revisión técnica realizada'],
  ['audProcesoSeguido', 'Proceso y estándares cumplidos'],
  ['audCambioRegistrado', 'Cambio registrado'],
  ['audRelacionadosActualizados', 'Elementos relacionados actualizados'],
]

const mostrar = (v) => v ?? '—'

const fecha = (v) =>
  v ? new Date(v).toLocaleString('es-EC') : '—'

function dia(v) {
  if (!v) return ''

  if (
    typeof v === 'string' &&
    /^\d{4}-\d{2}-\d{2}/.test(v) &&
    !/(Z|[+-]\d{2}:\d{2})$/i.test(v)
  ) {
    return v.slice(0, 10)
  }

  const d = new Date(v)

  if (Number.isNaN(d.getTime())) return ''

  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d)

  const obtener = (tipo) =>
    partes.find((p) => p.type === tipo)?.value

  return [
    obtener('year'),
    obtener('month'),
    obtener('day'),
  ].join('-')
}

function periodoSemana() {
  const hasta = dia(new Date())
  const lunes = new Date(`${hasta}T00:00:00Z`)

  lunes.setUTCDate(
    lunes.getUTCDate() -
    ((lunes.getUTCDay() + 6) % 7)
  )

  return {
    desde: lunes.toISOString().slice(0, 10),
    hasta,
  }
}

function normalizarTipo(valor) {
  const codigo = String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim()

  return {
    NORMAL: 'Normal',
    ESTANDAR: 'Estándar',
    EMERGENCIA: 'Emergencia',
  }[codigo] || valor
}

function clave(fila, campo) {
  if (campo === 'implementador') {
    return String(
      fila.fechaImplementacion
        ? fila.idImplementador ?? 'SIN_REGISTRO'
        : 'SIN_REGISTRO'
    )
  }

  if (campo === 'revisor') {
    return String(
      fila.fechaRevision
        ? fila.idRevisor ?? 'SIN_REGISTRO'
        : 'SIN_REGISTRO'
    )
  }

  if (campo === 'resultadoCierre' && cancelada(fila)) {
    return 'CANCELADO'
  }
  if (campo === 'responsable') {
    return String(fila.idDesarrollador ?? 'SIN_ASIGNAR')
  }

  if (campo === 'impacto') {
    return String(fila.idImpacto ?? 'SIN_REGISTRO')
  }

  return String(fila[campo] ?? 'SIN_REGISTRO')
}

function etiqueta(fila, campo) {
  if (campo === 'implementador') {
    return fila.fechaImplementacion
      ? fila.implementador || 'Sin identificar'
      : 'Sin implementar'
  }

  if (campo === 'revisor') {
    return fila.fechaRevision
      ? fila.revisor || 'Sin identificar'
      : 'Sin revisar'
  }

  if (campo === 'resultadoCierre') {
    if (cancelada(fila)) return 'Cancelado'

    return {
      EXITOSO: 'Exitoso',
      FALLIDO: 'Fallido',
      INCOMPLETO: 'Incompleto',
    }[fila.resultadoCierre] ||
      fila.resultadoCierre ||
      'Sin finalizar'
  }
  if (campo === 'responsable') {
    return fila.responsable || 'Sin asignar'
  }

  if (campo === 'impacto') {
    return fila.impacto ||
      (fila.idImpacto
        ? `Nivel ${fila.idImpacto}`
        : 'Sin registrar')
  }

  if (campo === 'urgencia') {
    return fila.urgencia
      ? URGENCIAS[fila.urgencia] || `Nivel ${fila.urgencia}`
      : 'Sin registrar'
  }

  if (campo === 'estadoCodigo') {
    return fila.estado || fila.estadoCodigo || 'Sin registrar'
  }

  return fila[campo] || 'Sin registrar'
}

function agrupar(filas, campo) {
  const grupos = new Map()

  filas.forEach((fila) => {
    const valor = clave(fila, campo)

    const anterior = grupos.get(valor)

    grupos.set(valor, {
      valor,
      label: etiqueta(fila, campo),
      cantidad: (anterior?.cantidad || 0) + 1,
    })
  })

  return [...grupos.values()].sort(
    (a, b) => b.cantidad - a.cantidad
  )
}

function cancelada(fila) {
  return ['CANCELADA', 'CANCELADO'].includes(
    fila.estadoCodigo
  ) || ['CANCELADA', 'CANCELADO'].includes(
    fila.resultadoCierre
  )
}

function celdaCsv(v) {
  let texto = String(v ?? '')

  if (/^\s*[=+\-@]|^[\t\r]/.test(texto)) {
    texto = `'${texto}`
  }

  return `"${texto.replaceAll('"', '""')}"`
}

function DetalleAuditoria({ fila }) {
  return (
    <section className="ua-box mt-3">
      <h3>
        {fila.identificador} · {fila.asunto}
      </h3>

      <div className="ua-detail">
        <div>
          <h4 className="h6">Responsabilidades</h4>

          {[
            ['Asignado por', fila.asignadoPor],
            ['Responsable', fila.responsable],
            ['Cuenta GitHub', fila.loginGitHub],
            ['Implementación registrada por', fila.implementador],
            ['Revisor', fila.revisor],
            ['Cerrado por', fila.cerradoPor],
            ['Cancelado por', fila.canceladoPor],
            ['Última actuación', fila.ultimoActor],
          ].map(([nombre, valor]) => (
            <div className="mb-2" key={nombre}>
              <small className="text-muted d-block">
                {nombre}
              </small>
              <strong>{mostrar(valor)}</strong>
            </div>
          ))}
        </div>

        <div>
          <h4 className="h6">Trazabilidad del proceso</h4>

          <div className="ua-timeline">
            {[
              ['Envío', fila.fechaEnvio],
              ['Asignación', fila.fechaAsignacion],
              ['Implementación', fila.fechaImplementacion],
              ['Revisión postimplementación', fila.fechaRevision],
              ['Cierre', fila.fechaCierre],
              ...(cancelada(fila)
                ? [['Cancelación', fila.fechaCancelacion]]
                : []),
            ].map(([nombre, valor]) => (
              <div key={nombre}>
                <strong className="small">{nombre}</strong>

                <small className="text-muted d-block">
                  {valor ? fecha(valor) : 'Pendiente o sin registro'}
                </small>
              </div>
            ))}
          </div>
        </div>
      </div>

      <hr />

      <h4 className="h6">
        Verificación de auditoría
      </h4>

      {AUDITORIA.map(([campo, texto]) => (
        <div
          className="d-flex justify-content-between gap-3 mb-2 small"
          key={campo}
        >
          <span>{texto}</span>

          <span className={`badge ${
            fila[campo] === true
              ? 'bg-success'
              : fila[campo] === false
                ? 'bg-danger'
                : 'bg-secondary'
          }`}>
            {fila[campo] === true
              ? 'Cumple'
              : fila[campo] === false
                ? 'No cumple'
                : 'Sin revisar'}
          </span>
        </div>
      ))}

            {cancelada(fila) && (
        <div className="alert alert-warning mt-3">
          <strong>Motivo de cancelación</strong>
          <p className="mb-0">
            {fila.motivoCancelacion || 'Sin motivo registrado'}
          </p>
        </div>
      )}

      {!cancelada(fila) && fila.comentarioCierre && (
        <div className="ua-box mt-3">
          <strong>Comentario de cierre</strong>
          <p className="mb-0">{fila.comentarioCierre}</p>
        </div>
      )}

      {fila.observacionesRevision && (
        <p className="small mt-3">
          {fila.observacionesRevision}
        </p>
      )}

      <div className="mt-3 small">
        Versión: {mostrar(fila.versionLiberada)}
        {' · '}
        Rama: {mostrar(fila.ramaGit)}
      </div>

      {fila.componentesAfectados && (
        <p className="small text-muted mt-2">
          Componentes afectados: {fila.componentesAfectados}
        </p>
      )}

      {fila.enlaceGit?.startsWith('https://github.com/') && (
        <a
          href={fila.enlaceGit}
          target="_blank"
          rel="noopener noreferrer"
        >
          Ver evidencia registrada en GitHub
        </a>
      )}
    </section>
  )
}

export default function ReporteEstado() {
  const [filas, setFilas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [vista, setVista] = useState('dashboard')
  const [filtros, setFiltros] = useState(FILTROS)
  const [pagina, setPagina] = useState(1)
  const [detalleId, setDetalleId] = useState(null)
  const [integrantes, setIntegrantes] = useState([])
  const [errorEquipo, setErrorEquipo] = useState(false)

  useEffect(() => {
    let activo = true

    apiAutenticada('/api/auditoria/integrantes')
      .then((datos) => {
        if (activo) {
          setIntegrantes(datos || [])
          setErrorEquipo(false)
        }
      })
      .catch(() => {
        if (activo) setErrorEquipo(true)
      })

    return () => {
      activo = false
    }
  }, [revision])

  useEffect(() => {
    let activo = true

    apiAutenticada('/api/auditoria/cambios')
      .then((datos) => {
        if (activo) {
          setFilas((datos || []).map((f) => ({
            ...f,
            tipoCambio: normalizarTipo(f.tipoCambio),
            fechaFinalizacion: cancelada(f)
              ? f.fechaCancelacion
              : f.fechaCierre,
          })))
        }
      })
      .catch((e) => {
        if (activo) setError(e.message)
      })
      .finally(() => {
        if (activo) setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [revision])

  function cambiar(campo, valor) {
    setFiltros((anterior) => ({
      ...anterior,
      [campo]: String(valor ?? ''),
    }))

    setPagina(1)
    setDetalleId(null)
  }

  function verCambios(campo, valor) {
    cambiar(campo, valor)
    setVista('cambios')
  }

  function limpiar() {
    setFiltros(FILTROS)
    setPagina(1)
    setDetalleId(null)
  }

  function actualizar() {
    setError('')
    setCargando(true)
    setRevision((r) => r + 1)
  }

  function semanaActual(resultado = '') {
    setFiltros({
      ...FILTROS,
      ...periodoSemana(),
      fechaCampo: 'fechaFinalizacion',
      resultadoCierre: resultado,
    })

    setPagina(1)
    setDetalleId(null)
    setVista('cambios')
  }

  const q = filtros.busqueda.trim().toLowerCase()

  const visibles = filas.filter((fila) => {
    const coincideBusqueda =
      !q ||
      [
        fila.identificador,
        fila.asunto,
        fila.modulo,
        fila.responsable,
        fila.loginGitHub,
        fila.ultimoActor,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)

    const coincideCampos = CAMPOS.every(
      ([campo]) =>
        !filtros[campo] ||
        clave(fila, campo) === filtros[campo]
    )

    const fechaComparada = dia(fila[filtros.fechaCampo])

    const coincideFechas =
      (!filtros.desde ||
        (fechaComparada && fechaComparada >= filtros.desde)) &&
      (!filtros.hasta ||
        (fechaComparada && fechaComparada <= filtros.hasta))

    return (
      coincideBusqueda &&
      coincideCampos &&
      coincideFechas
    )
  })

  const totalAsignadas = visibles.filter(
    (f) => f.idDesarrollador
  ).length

  const totalExitosas = visibles.filter(
    (f) => f.resultadoCierre === 'EXITOSO'
  ).length

  const totalCanceladas = visibles.filter(cancelada).length

  const totalRechazadas = visibles.filter(
    (f) => f.estadoCodigo === 'RECHAZADA'
  ).length

  const totalEnCurso = visibles.filter(
    (f) =>
      !['CERRADA', 'RECHAZADA'].includes(f.estadoCodigo) &&
      !cancelada(f)
  ).length

  const tamano = 8

  const actual = Math.min(
    pagina,
    Math.max(1, Math.ceil(visibles.length / tamano))
  )

  const paginaFilas = visibles.slice(
    (actual - 1) * tamano,
    actual * tamano
  )

  const detalle = visibles.find(
    (f) => f.idSolicitud === detalleId
  )

  function descargar() {
    const columnas = [
      ['identificador', 'Identificador'],
      ['asunto', 'Asunto'],
      ['sistema', 'Sistema'],
      ['modulo', 'Modulo'],
      ['tipoCambio', 'Tipo'],
      ['prioridad', 'Prioridad'],
      ['urgencia', 'Urgencia'],
      ['impacto', 'Impacto'],
      ['estadoCodigo', 'Estado'],
      ['responsable', 'Responsable'],
      ['loginGitHub', 'GitHub'],
      ['asignadoPor', 'Asignado por'],
      ['implementador', 'Implementador'],
      ['cerradoPor', 'Cerrado por'],
      ['revisor', 'Revisor'],
      ['fechaEnvio', 'Envio'],
      ['fechaAsignacion', 'Asignacion'],
      ['fechaImplementacion', 'Implementacion'],
      ['fechaRevision', 'Revision'],
      ['fechaCierre', 'Cierre'],
      ['resultadoCierre', 'Resultado'],
      ['ultimoActor', 'Ultimo actor'],
      ['ultimoMovimiento', 'Ultimo movimiento'],
      ['componentesAfectados', 'Componentes'],
      ['versionLiberada', 'Version'],
      ['ramaGit', 'Rama'],
      ['enlaceGit', 'Evidencia'],
      ['observacionesRevision', 'Observaciones'],
      ['comentarioCierre', 'Comentario de cierre'],
      ['fechaCancelacion', 'Fecha de cancelación'],
      ['canceladoPor', 'Cancelado por'],
      ['motivoCancelacion', 'Motivo de cancelación'],
      ...AUDITORIA,
    ]

    const cabecera = columnas.map(([, nombre]) =>
      celdaCsv(nombre)
    ).join(',')

    const contenido = visibles.map((fila) =>
      columnas.map(([campo]) => {
        const valor = ['urgencia', 'impacto', 'resultadoCierre'].includes(campo)
          ? etiqueta(fila, campo)
          : fila[campo]

        return celdaCsv(valor)
      }).join(',')
    )

    const archivo = new Blob(
      ['\uFEFF', [cabecera, ...contenido].join('\r\n')],
      { type: 'text/csv;charset=utf-8' }
    )

    const url = URL.createObjectURL(archivo)
    const enlace = document.createElement('a')

    enlace.href = url
    enlace.download = 'auditoria-utaflow.csv'
    enlace.click()

    URL.revokeObjectURL(url)
  }

  return (
    <section className="uf-card ua-shell">
      <div className="ua-heading">
        <div>
          <h2 className="h4">
            Auditoría y control de configuración
          </h2>


        </div>

        {!['github', 'red'].includes(vista) && (
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            disabled={cargando}
            onClick={actualizar}
          >
            Actualizar auditoría
          </button>
        )}
      </div>

      <div className="ua-tabs">
        {[
          ['dashboard', 'Dashboard'],
          ['cambios', 'Registro de cambios'],
          ['equipo', 'Participación'],
          ['red', 'Red de ramas'],
          ['github', 'GitHub'],
        ].map(([id, nombre]) => (
          <button
            type="button"
            key={id}
            className={`ua-tab ${vista === id ? 'active' : ''}`}
            onClick={() => setVista(id)}
          >
            {nombre}
          </button>
        ))}
      </div>

      {/* GitHub permanece montado para cargar automaticamente. */}
      <div hidden={vista !== 'github'}>
        <GitHubRepositorioPanel solicitudes={filas} />
      </div>

      {vista === 'red' && (
        <RedGitHubAuditoria filas={filas} />
      )}

      {!['github', 'red'].includes(vista) && (
        <>
          {['dashboard', 'cambios'].includes(vista) && (
            <div className="ua-compact-toolbar">

              <div className="ua-toolbar-main">
                <div className="ua-toolbar-count">
                  <strong>{visibles.length}</strong>
                  <span>
                    {visibles.length === 1
                      ? 'solicitud'
                      : 'solicitudes'}
                  </span>
                </div>

                <div className="ua-toolbar-actions">

                  {vista === 'dashboard' && (
                    <>
                      <button
                        type="button"
                        className="ua-action"
                        onClick={() => semanaActual()}
                      >
                        Finalizados esta semana
                      </button>

                      <details className="ua-filter-dropdown">
                        <summary className="ua-action">
                          Filtros
                        </summary>

                        <div className="ua-filter-popover">
                          <div className="ua-compact-fields">

                            {CAMPOS.map(([campo, nombre]) => (
                              <label
                                className="ua-filter"
                                key={campo}
                              >
                                <span>{nombre}</span>

                                <select
                                  className="form-select"
                                  value={filtros[campo]}
                                  onChange={(e) =>
                                    cambiar(campo, e.target.value)
                                  }
                                >
                                  <option value="">Todos</option>

                                  {agrupar(filas, campo).map((item) => (
                                    <option
                                      key={item.valor}
                                      value={item.valor}
                                    >
                                      {item.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            ))}

                            <label className="ua-filter">
                              <span>Fecha de</span>

                              <select
                                className="form-select"
                                value={filtros.fechaCampo}
                                onChange={(e) =>
                                  cambiar('fechaCampo', e.target.value)
                                }
                              >
                                <option value="fechaEnvio">Envío</option>
                                <option value="fechaAsignacion">Asignación</option>
                                <option value="fechaImplementacion">Implementación</option>
                                <option value="fechaRevision">Revisión</option>
                                <option value="fechaCierre">Cierre</option>
                                <option value="fechaCancelacion">Cancelación</option>
                                <option value="fechaFinalizacion">Finalización</option>
                                <option value="ultimoMovimiento">Último movimiento</option>
                              </select>
                            </label>

                            <label className="ua-filter">
                              <span>Desde</span>
                              <input
                                type="date"
                                className="form-control"
                                value={filtros.desde}
                                onChange={(e) =>
                                  cambiar('desde', e.target.value)
                                }
                              />
                            </label>

                            <label className="ua-filter">
                              <span>Hasta</span>
                              <input
                                type="date"
                                className="form-control"
                                value={filtros.hasta}
                                onChange={(e) =>
                                  cambiar('hasta', e.target.value)
                                }
                              />
                            </label>
                          </div>

                          <button
                            type="button"
                            className="ua-action mt-3"
                            onClick={(e) => {
                              e.currentTarget
                                .closest('details')
                                ?.removeAttribute('open')
                            }}
                          >
                            Listo
                          </button>
                        </div>
                      </details>
                    </>
                  )}

                  {vista === 'cambios' && (
                    <button
                      type="button"
                      className="ua-action ua-action-primary"
                      disabled={
                        !visibles.length ||
                        cargando ||
                        Boolean(error)
                      }
                      onClick={descargar}
                    >
                      Exportar CSV
                    </button>
                  )}

                </div>
              </div>

              {(
                CAMPOS.some(([campo]) => filtros[campo]) ||
                filtros.desde ||
                filtros.hasta
              ) && (
                <div className="ua-active-filters">

                  {CAMPOS
                    .filter(([campo]) => filtros[campo])
                    .map(([campo, nombre]) => {
                      const item = agrupar(filas, campo).find(
                        (x) => x.valor === filtros[campo]
                      )

                      return (
                        <button
                          type="button"
                          className="ua-filter-chip"
                          key={campo}
                          onClick={() => cambiar(campo, '')}
                          aria-label={`Quitar filtro ${nombre}`}
                        >
                          {nombre}: {item?.label || filtros[campo]}
                          <span aria-hidden="true">×</span>
                        </button>
                      )
                    })}

                  {(filtros.desde || filtros.hasta) && (
                    <button
                      type="button"
                      className="ua-filter-chip"
                      onClick={() => {
                        cambiar('desde', '')
                        cambiar('hasta', '')
                      }}
                    >
                      {{
                        fechaEnvio: 'Envío',
                        fechaAsignacion: 'Asignación',
                        fechaImplementacion: 'Implementación',
                        fechaRevision: 'Revisión',
                        fechaCierre: 'Cierre',
                        fechaCancelacion: 'Cancelación',
                        fechaFinalizacion: 'Finalización',
                        ultimoMovimiento: 'Último movimiento',
                      }[filtros.fechaCampo]}:
                      {' '}
                      {filtros.desde || 'Inicio'}
                      {' – '}
                      {filtros.hasta || 'Hoy'}
                      <span aria-hidden="true">×</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="ua-clear"
                    onClick={limpiar}
                  >
                    Restablecer
                  </button>
                </div>
              )}
            </div>
          )}

          {cargando && (
            <p className="text-muted">
              Cargando datos de auditoría...
            </p>
          )}

          {error && (
            <div className="alert alert-danger">{error}</div>
          )}

          {!cargando && !error && vista === 'equipo' && (
            <ParticipacionEquipo filas={filas} />
          )}

          {!cargando && !error && vista === 'dashboard' && (
            <>
              <div className="ua-kpis">
                {[
                  ['Solicitudes', visibles.length, ''],
                  ['Asignadas', totalAsignadas, 'text-primary'],
                  ['Exitosas', totalExitosas, 'text-success'],
                  ['En curso', totalEnCurso, 'text-warning'],
                  ['Canceladas', totalCanceladas, 'text-danger'],
                  ['Rechazadas', totalRechazadas, 'text-secondary'],
                ].map(([nombre, total, clase]) => (
                  <div className="ua-kpi" key={nombre}>
                    <small>{nombre}</small>
                    <strong className={clase}>{total}</strong>
                  </div>
                ))}
              </div>

              {errorEquipo && (
                <div className="alert alert-warning">
                  No se pudo consultar el equipo completo.
                </div>
              )}

              <MatrizCambiosAuditoria
                filas={visibles}
                integrantes={integrantes}
                filasSemana={filas}
                semana={periodoSemana()}
                onSemana={semanaActual}
                onPick={(id, tipo, campo) => {
                  setFiltros((actual) => ({
                    ...actual,
                    responsable: '',
                    implementador: '',
                    [campo]: id,
                    tipoCambio: tipo,
                  }))
                  setPagina(1)
                  setDetalleId(null)
                  setVista('cambios')
                }}
              />

              <div className="ua-chart-grid">
                <Donut
                  titulo="Cambios por tipo"
                  datos={agrupar(visibles, 'tipoCambio')}
                  onPick={(valor) =>
                    verCambios('tipoCambio', valor)
                  }
                />

                <Barras
                  titulo="Cambios asignados por integrante"
                  datos={agrupar(visibles.filter((f) => f.idDesarrollador != null), 'responsable')}
                  onPick={(valor) =>
                    verCambios('responsable', valor)
                  }
                />

                <Barras
                  titulo="Cambios por urgencia"
                  datos={agrupar(visibles, 'urgencia')}
                  onPick={(valor) =>
                    verCambios('urgencia', valor)
                  }
                />

                <Donut
                  titulo="Distribución por impacto"
                  datos={agrupar(visibles, 'impacto')}
                  onPick={(valor) =>
                    verCambios('impacto', valor)
                  }
                />

                <Barras
                  titulo="Estado del proceso"
                  datos={agrupar(visibles, 'estadoCodigo')}
                  onPick={(valor) =>
                    verCambios('estadoCodigo', valor)
                  }
                />

                <Donut
                  titulo="Resultados de cierre"
                  datos={agrupar(visibles.filter((f) => f.fechaCierre || cancelada(f)), 'resultadoCierre')}
                  onPick={(valor) =>
                    verCambios('resultadoCierre', valor)
                  }
                />
              </div>



              <button
                type="button"
                className="btn btn-outline-primary btn-sm"
                onClick={() => setVista('cambios')}
              >
                Ver registro de cambios
              </button>
            </>
          )}

          {!cargando && !error && vista === 'cambios' && (
            <>
              <div className="table-responsive">
                <table className="table table-hover ua-table">
                  <thead>
                    <tr>
                      <th>Cambio</th>
                      <th>Tipo</th>
                      <th>Urgencia</th>
                      <th>Responsable</th>
                      <th>Estado</th>
                      <th>Resultado</th>
                      <th>Detalle</th>
                    </tr>
                  </thead>

                  <tbody>
                    {paginaFilas.map((fila) => (
                      <tr key={fila.idSolicitud}>
                        <td>
                          <strong>{fila.identificador}</strong>

                          <small className="d-block text-muted">
                            {fila.asunto}
                          </small>
                        </td>

                        <td>{fila.tipoCambio}</td>

                        <td>{etiqueta(fila, 'urgencia')}</td>

                        <td>
                          {fila.responsable || 'Sin asignar'}

                          {fila.loginGitHub && (
                            <small className="d-block text-muted">
                              @{fila.loginGitHub}
                            </small>
                          )}
                        </td>

                        <td>
                          <span className="badge bg-secondary">
                            {fila.estado}
                          </span>
                        </td>

                        <td>
                          {etiqueta(fila, 'resultadoCierre')}
                        </td>

                        <td>
                          <button
                            type="button"
                            className="btn btn-outline-primary btn-sm"
                            onClick={() =>
                              setDetalleId(fila.idSolicitud)
                            }
                          >
                            Ver
                          </button>
                        </td>
                      </tr>
                    ))}

                    {!paginaFilas.length && (
                      <tr>
                        <td colSpan={7}>
                          No se encontraron cambios.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <Paginador
                total={visibles.length}
                pagina={actual}
                tamano={tamano}
                onChange={setPagina}
              />

              {detalle && (
                <>
                  <DetalleAuditoria fila={detalle} />
                  <GitHubPreparacionPanel
                    key={`recursos-${detalle.idSolicitud}`}
                    idSolicitud={detalle.idSolicitud}
                    soloLectura
                  />

                  <GitHubTrazabilidadPanel
                    key={detalle.idSolicitud}
                    idSolicitud={detalle.idSolicitud}
                  />
                </>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}


