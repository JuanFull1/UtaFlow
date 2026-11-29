import { useMemo, useState } from 'react'
import './TableroEtapas.css'
import './TableroEtapasRenovado.css'

// Clasificación exclusivamente por estado real. El origen de la solicitud
// (PUBLICO/EXPERTO/COMITE) no representa una revisión técnica previa.
const GRUPOS = [
  { id: 'comite', titulo: 'Pendientes de gestión del comité', descripcion: 'Solicitudes recibidas que requieren planificación, evaluación o decisión.', estados: ['ENVIADA', 'EN_COMITE'], clase: 'comite' },
  { id: 'correcciones', titulo: 'Aclaraciones y correcciones', descripcion: 'Solicitudes que requieren información adicional o modificaciones.', estados: ['MODIFICACION', 'PENDIENTE_CLIENTE', 'PENDIENTE_EXPERTO'], clase: 'correcciones' },
  { id: 'aprobadas', titulo: 'Aprobadas · pendientes de inicio', descripcion: 'La decisión está formalizada; corresponde organizar o iniciar la ejecución.', estados: ['APROBADA'], clase: 'aprobadas' },
  { id: 'implementacion', titulo: 'Implementación en curso', descripcion: 'Cambios cuyo desarrollo ya se inició.', estados: ['EN_IMPLEMENTACION'], clase: 'implementacion' },
  { id: 'revision', titulo: 'Pendientes de revisión y cierre', descripcion: 'Cambios implementados que esperan verificación o cierre del comité.', estados: ['EN_REVISION'], clase: 'revision' },
  { id: 'cerradas', titulo: 'Cerradas', descripcion: 'Cambios con el ciclo finalizado.', estados: ['CERRADA'], clase: 'cerradas' },
  { id: 'rechazadas', titulo: 'Rechazadas', descripcion: 'Propuestas que no fueron aprobadas.', estados: ['RECHAZADA'], clase: 'rechazadas' },
]

const NOMBRES_ESTADO = {
  ENVIADA: 'Recibida',
  EN_COMITE: 'En comité',
  MODIFICACION: 'Requiere modificación',
  PENDIENTE_CLIENTE: 'Pendiente de aclaración',
  PENDIENTE_EXPERTO: 'Pendiente de corrección (registro anterior)',
  APROBADA: 'Aprobada',
  EN_IMPLEMENTACION: 'En implementación',
  EN_REVISION: 'En revisión',
  CERRADA: 'Cerrada',
  RECHAZADA: 'Rechazada',
}

const NECESITAN_GESTION_COMITE = new Set(['ENVIADA', 'EN_COMITE', 'EN_REVISION'])

function ordenar(a, b) {
  const prioridad = (s) => s.tipoCambio === 'EMERGENCIA' ? 1 : 0
  const fecha = (s) => {
    const tiempo = Date.parse(s.fechaEnvio || '')
    return Number.isFinite(tiempo) ? tiempo : 0
  }
  return prioridad(b) - prioridad(a) || fecha(b) - fecha(a) || Number(b.id || 0) - Number(a.id || 0)
}

function cuenta(solicitudes, estados) {
  return solicitudes.filter((s) => estados.includes(s.estadoCodigo)).length
}

export default function TableroEtapas({
  solicitudes = [],
  experto = false,
  onAbrir,
  onNueva,
  onVerLista,
}) {
  const [busqueda, setBusqueda] = useState('')
  const [grupoActivo, setGrupoActivo] = useState('todos')
  const [soloPendientesComite, setSoloPendientesComite] = useState(false)

  const indicadores = useMemo(() => ({
    total: solicitudes.length,
    gestion: cuenta(solicitudes, ['ENVIADA', 'EN_COMITE', 'EN_REVISION']),
    ejecucion: cuenta(solicitudes, ['APROBADA', 'EN_IMPLEMENTACION']),
    finalizadas: cuenta(solicitudes, ['CERRADA', 'RECHAZADA']),
  }), [solicitudes])

  const visibles = useMemo(() => {
    const texto = busqueda.trim().toLocaleLowerCase('es')
    return solicitudes.filter((s) => {
      if (soloPendientesComite && !NECESITAN_GESTION_COMITE.has(s.estadoCodigo)) return false
      if (grupoActivo !== 'todos') {
        const grupo = GRUPOS.find((g) => g.id === grupoActivo)
        if (!grupo?.estados.includes(s.estadoCodigo)) return false
      }
      if (!texto) return true
      return [s.identificador, s.codigo, s.asunto, s.solicitante, s.sistema, s.prioridad, s.estadoCodigo]
        .some((valor) => String(valor ?? '').toLocaleLowerCase('es').includes(texto))
    }).sort(ordenar)
  }, [solicitudes, busqueda, grupoActivo, soloPendientesComite])

  const gruposVisibles = GRUPOS
    .filter((g) => grupoActivo === 'todos' || grupoActivo === g.id)
    .map((g) => ({ ...g, elementos: visibles.filter((s) => g.estados.includes(s.estadoCodigo)) }))
  const sinClasificar = visibles.filter((s) => !GRUPOS.some((g) => g.estados.includes(s.estadoCodigo)))

  function limpiarFiltros() {
    setBusqueda('')
    setGrupoActivo('todos')
    setSoloPendientesComite(false)
  }

  return (
    <div className="uf-board-v2">
      <section className="ufb2-summary" aria-label="Indicadores del tablero">
        <div className="ufb2-metric"><span>Total de solicitudes</span><strong>{indicadores.total}</strong><small>Todos los estados</small></div>
        <div className="ufb2-metric"><span>Pendientes del comité</span><strong>{indicadores.gestion}</strong><small>Recepción, decisión o revisión</small></div>
        <div className="ufb2-metric"><span>En ciclo de ejecución</span><strong>{indicadores.ejecucion}</strong><small>Aprobadas o en implementación</small></div>
        <div className="ufb2-metric"><span>Finalizadas</span><strong>{indicadores.finalizadas}</strong><small>Cerradas o rechazadas</small></div>
      </section>

      <section className="ufb2-board" aria-label="Seguimiento de solicitudes">
        <header className="ufb2-header">
          <div>
            <span className="ufb2-eyebrow">SEGUIMIENTO DEL CICLO DE CAMBIOS</span>
            <h2>Solicitudes por estado</h2>
            <p>{experto
              ? 'Consulta el avance de las propuestas y sus implementaciones asignadas.'
              : 'Consulta, planifica, decide y da seguimiento a las solicitudes recibidas.'}</p>
          </div>
          <div className="ufb2-header-actions">
            {onVerLista && <button type="button" className="btn btn-outline-secondary" onClick={onVerLista}>Ver bandeja</button>}
            {onNueva && <button type="button" className="btn btn-primary" onClick={onNueva}>Nueva solicitud</button>}
          </div>
        </header>

        <div className="ufb2-toolbar">
          <label className="ufb2-search">
            <span>Buscar solicitud</span>
            <input className="form-control" type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Código, asunto, sistema o solicitante" />
          </label>
          <label className="ufb2-stage-select">
            <span>Estado del proceso</span>
            <select className="form-select" value={grupoActivo} onChange={(e) => setGrupoActivo(e.target.value)}>
              <option value="todos">Todos los estados</option>
              {GRUPOS.map((g) => <option key={g.id} value={g.id}>{g.titulo}</option>)}
            </select>
          </label>
          {!experto && <label className="ufb2-check"><input type="checkbox" checked={soloPendientesComite} onChange={(e) => setSoloPendientesComite(e.target.checked)} /> Pendientes de gestión del comité</label>}
          <button type="button" className="ufb2-clear" onClick={limpiarFiltros}>Limpiar filtros</button>
        </div>

        <div className="ufb2-results" aria-live="polite">{visibles.length} de {solicitudes.length} solicitudes</div>
        <div className="ufb2-grid">
          {gruposVisibles.map((grupo) => (
            <section key={grupo.id} className={`ufb2-group ufb2-group--${grupo.clase}`} aria-label={grupo.titulo}>
              <header className="ufb2-group-header">
                <div><h3>{grupo.titulo}</h3><p>{grupo.descripcion}</p></div>
                <strong className="ufb2-count">{grupo.elementos.length}</strong>
              </header>
              <div className="ufb2-items">
                {grupo.elementos.map((s) => (
                  <button key={s.id} type="button" className="ufb2-item" onClick={() => onAbrir?.(s.id)}>
                    <span className="ufb2-item-top"><strong>{s.identificador || s.codigo || `Solicitud ${s.id}`}</strong><span>{s.origen === 'PUBLICO' ? 'Público' : s.origen === 'EXPERTO' ? 'Experto' : s.origen === 'COMITE' ? 'Comité' : s.origen || 'Interno'}</span></span>
                    <span className="ufb2-item-title">{s.asunto || 'Sin asunto'}</span>
                    {s.tipoCambio === 'EMERGENCIA' && <span className="ufb2-emergency">Cambio de emergencia</span>}
                    <span className="ufb2-item-info"><span>{s.sistema || 'Sistema por clasificar'}</span><span>{s.prioridad || 'Sin prioridad'}</span></span>
                    <span className="ufb2-item-footer"><span className="ufb2-person">{s.solicitante || 'Solicitante no indicado'}</span><span className="ufb2-status">{NOMBRES_ESTADO[s.estadoCodigo] || s.estado || s.estadoCodigo || 'Sin estado'}</span></span>
                  </button>
                ))}
                {grupo.elementos.length === 0 && <p className="ufb2-empty">No hay solicitudes en este estado.</p>}
              </div>
            </section>
          ))}
          {sinClasificar.length > 0 && (
            <section className="ufb2-group" aria-label="Otros estados">
              <header className="ufb2-group-header"><div><h3>Otros estados</h3><p>Solicitudes con estados no incluidos en el ciclo actual.</p></div><strong className="ufb2-count">{sinClasificar.length}</strong></header>
              <div className="ufb2-items">{sinClasificar.map((s) => <button key={s.id} type="button" className="ufb2-item" onClick={() => onAbrir?.(s.id)}><strong>{s.identificador || s.codigo || `Solicitud ${s.id}`}</strong><span className="ufb2-item-title">{s.asunto}</span><span className="ufb2-status">{s.estado || s.estadoCodigo || 'Sin estado'}</span></button>)}</div>
            </section>
          )}
        </div>
        <p className="ufb2-footnote">Selecciona una solicitud para consultar sus datos, planificación, aprobación, implementación, revisión y cierre. Las acciones disponibles dependen de tu rol y del estado.</p>
      </section>
    </div>
  )
}
