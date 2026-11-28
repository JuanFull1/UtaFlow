import { useEffect, useMemo, useState } from 'react'
import { solicitudesInternasService as api } from '../../services/solicitudesInternasService.js'
import './AuditoriaCambios.css'

const FILTROS_VACIOS = {
  desde: '',
  hasta: '',
  tipo: '',
  urgencia: '',
  desarrolladorId: '',
  persona: '',
  impacto: '',
  estado: '',
  resultado: '',
}

const fecha = (valor) => valor
  ? new Date(valor).toLocaleDateString('es-EC')
  : '—'

function Barras({ titulo, grupos, color = 'azul' }) {
  const maximo = Math.max(1, ...grupos.map((g) => Number(g.cantidad) || 0))

  return (
    <section className="uf-audit-chart">
      <h3>{titulo}</h3>
      {grupos.length === 0 && <p className="text-muted">Sin datos para mostrar.</p>}
      {grupos.map((grupo) => (
        <div className="uf-audit-bar-row" key={grupo.clave}>
          <span title={grupo.clave}>{grupo.clave}</span>
          <div className="uf-audit-track">
            <div className={`uf-audit-bar ${color}`} style={{ width: `${(grupo.cantidad / maximo) * 100}%` }} />
          </div>
          <b>{grupo.cantidad}</b>
        </div>
      ))}
    </section>
  )
}

export default function AuditoriaCambios() {
  const [filtros, setFiltros] = useState(FILTROS_VACIOS)
  const [resultado, setResultado] = useState(null)
  const [desarrolladores, setDesarrolladores] = useState([])
  const [urgencias, setUrgencias] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [pestana, setPestana] = useState('cambios')
  const [eventos, setEventos] = useState([])

  async function cargar(filtrosActuales = filtros) {
    setCargando(true)
    setError('')
    try {
      const datos = await api.auditoriaCambios(filtrosActuales)
      setResultado(datos)
    } catch (e) {
      setError(e.message)
    } finally {
      setCargando(false)
    }
  }

  async function cargarEventos() {
    setCargando(true); setError('')
    try { const datos = await api.auditoriaEventos({ desde: filtros.desde, hasta: filtros.hasta, tipo: filtros.tipo, usuario: filtros.persona, accion: filtros.accion, codigo: filtros.codigo }); setEventos(datos.eventos || []) }
    catch (e) { setError(e.message) } finally { setCargando(false) }
  }

  useEffect(() => {
    let activo = true
    Promise.all([api.auditoriaCambios(), api.desarrolladores()])
      .then(([datos, personas]) => {
        if (!activo) return
        setResultado(datos)
        setDesarrolladores(personas)
        setUrgencias(['Baja', 'Media', 'Alta'])
      })
      .catch((e) => {
        if (activo) setError(e.message)
      })
      .finally(() => {
        if (activo) setCargando(false)
      })
    return () => { activo = false }
  }, [])

  const filas = resultado?.cambios || []
  const resumen = resultado?.resumen || {}
  const total = Number(resumen.total) || 0
  const cancelados = Number(resumen.cancelados) || 0
  const rechazados = Number(resumen.rechazados) || 0
  const exitosos = Number(resumen.exitososCerrados) || 0
  const otros = Math.max(0, total - cancelados - rechazados - exitosos)
  const pastel = useMemo(() => {
    const gradosCancelados = total ? cancelados / total * 360 : 0
    const gradosRechazados = total ? rechazados / total * 360 : 0
    const gradosExitosos = total ? exitosos / total * 360 : 0
    return `conic-gradient(#dc3545 0deg ${gradosCancelados}deg, #f59e0b ${gradosCancelados}deg ${gradosCancelados + gradosRechazados}deg, #198754 ${gradosCancelados + gradosRechazados}deg ${gradosCancelados + gradosRechazados + gradosExitosos}deg, #64748b ${gradosCancelados + gradosRechazados + gradosExitosos}deg 360deg)`
  }, [cancelados, rechazados, exitosos, total])

  function cambiar(evento) {
    setFiltros((actuales) => ({
      ...actuales,
      [evento.target.name]: evento.target.value,
    }))
  }

  function aplicar(evento) {
    evento.preventDefault()
    cargar(filtros)
  }

  function limpiar() {
    setFiltros(FILTROS_VACIOS)
    cargar(FILTROS_VACIOS)
  }

  return (
    <div className="uf-audit-page">
      <section className="uf-card">
        <div className="nav nav-tabs mb-3">
          <button type="button" className={`nav-link ${pestana === 'cambios' ? 'active' : ''}`} onClick={() => setPestana('cambios')}>Por cambio</button>
          <button type="button" className={`nav-link ${pestana === 'eventos' ? 'active' : ''}`} onClick={() => { setPestana('eventos'); cargarEventos() }}>Bitácora de eventos</button>
        </div>
        <h2>Auditoría de cambios</h2>
        <p className="text-muted">Filtra el historial y revisa los resultados del proceso.</p>
        <form className="uf-audit-filters" onSubmit={aplicar}>
          <label>Desde<input className="form-control" type="date" name="desde" value={filtros.desde} onChange={cambiar} /></label>
          <label>Hasta<input className="form-control" type="date" name="hasta" value={filtros.hasta} onChange={cambiar} /></label>
          <label>Tipo<select className="form-select" name="tipo" value={filtros.tipo} onChange={cambiar}>
            <option value="">Todos</option><option value="EST">Estándar</option><option value="NOR">Normal</option><option value="EME">Emergencia</option>
          </select></label>
          <label>Urgencia<select className="form-select" name="urgencia" value={filtros.urgencia} onChange={cambiar}>
            <option value="">Todas</option>
            {urgencias.map((item) => <option key={item} value={item}>{item}</option>)}
          </select></label>
          <label>Impacto<select className="form-select" name="impacto" value={filtros.impacto} onChange={cambiar}>
            <option value="">Todos</option><option value="Bajo">Bajo</option><option value="Medio">Medio</option><option value="Alto">Alto</option>
          </select></label>
          <label>Estado<select className="form-select" name="estado" value={filtros.estado} onChange={cambiar}>
            <option value="">Todos</option><option value="EN_COMITE">En comité</option><option value="APROBADA">Aprobada</option><option value="ASIGNADA">Asignada</option><option value="EN_IMPLEMENTACION">En implementación</option><option value="EN_REVISION">En revisión</option><option value="CERRADA">Cerrada</option><option value="RECHAZADA">Rechazada</option><option value="CANCELADA">Cancelada</option>
          </select></label>
          <label>Resultado<select className="form-select" name="resultado" value={filtros.resultado} onChange={cambiar}>
            <option value="">Todos</option><option value="EXITOSO">Cierre exitoso</option><option value="FALLIDO">Cierre fallido</option><option value="INCOMPLETO">Cierre incompleto</option><option value="RECHAZADA">Rechazado</option><option value="CANCELADA">Cancelado</option>
          </select></label>
          <label>Solicitante o desarrollador<input className="form-control" name="persona" value={filtros.persona} onChange={cambiar} placeholder="Nombre" /></label>
          <label>Desarrollador<select className="form-select" name="desarrolladorId" value={filtros.desarrolladorId} onChange={cambiar}>
            <option value="">Todos</option>
            {desarrolladores.map((persona) => <option key={persona.id} value={persona.id}>{persona.nombre}</option>)}
          </select></label>
          <div className="uf-audit-filter-actions">
            <button className="btn btn-primary" type="submit" disabled={cargando}>Aplicar filtros</button>
            <button className="btn btn-outline-secondary" type="button" onClick={limpiar} disabled={cargando}>Limpiar</button>
          </div>
        </form>
      </section>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {cargando && <p>Cargando auditoría…</p>}

      {pestana === 'eventos' && !cargando && <section className="uf-card uf-audit-table-wrap">
        <h3>Bitácora de eventos ({eventos.length})</h3>
        <div className="table-responsive"><table className="table table-hover align-middle">
          <thead><tr><th>Fecha</th><th>Usuario</th><th>Rol</th><th>Cambio</th><th>Acción</th><th>Detalle</th></tr></thead>
          <tbody>{eventos.map((evento) => <tr key={evento.IdEvento}><td>{fecha(evento.Fecha)}</td><td>{evento.Usuario}</td><td>{evento.Rol}</td><td>{evento.CodigoCambio || '—'}</td><td>{evento.Accion}</td><td>{evento.Detalle}</td></tr>)}</tbody>
        </table></div>
      </section>}

      {pestana === 'cambios' && !cargando && resultado && (
        <>
          <section className="uf-audit-kpis">
            <article><span>Cambios</span><b>{total}</b></article>
            <article><span>Cancelados</span><b>{cancelados}</b></article>
            <article><span>Rechazados</span><b>{rechazados}</b></article>
            <article><span>Cierres exitosos</span><b>{exitosos}</b></article>
          </section>

          <section className="uf-audit-grid">
            <Barras titulo="Cambios por tipo" grupos={resumen.porTipo || []} />
            <Barras titulo="Cambios por urgencia" grupos={resumen.porUrgencia || []} color="verde" />
            <Barras titulo="Cambios por desarrollador" grupos={(resumen.porDesarrollador || []).slice(0, 6)} color="violeta" />
            <section className="uf-audit-chart uf-audit-pie-card">
              <h3>Resultado de cambios</h3>
              <div className="uf-audit-pie" role="img" aria-label={`${cancelados} cancelados, ${rechazados} rechazados, ${exitosos} exitosos y ${otros} otros`} style={{ background: pastel }} />
              <div className="uf-audit-legend"><span><i className="rechazado" />Cancelados: {cancelados}</span><span><i className="otro" />Rechazados: {rechazados}</span><span><i className="exitoso" />Exitosos: {exitosos}</span><span><i className="otro" />Otros: {otros}</span></div>
            </section>
          </section>

          <section className="uf-card uf-audit-table-wrap">
            <h3>Detalle ({filas.length})</h3>
            <div className="table-responsive">
              <table className="table table-hover align-middle">
                <thead><tr><th>Código</th><th>Asunto</th><th>Tipo</th><th>Urgencia</th><th>Estado</th><th>Desarrollador</th><th>Enviada</th></tr></thead>
                <tbody>{filas.map((fila) => (
                  <tr key={fila.IdSolicitud}>
                    <td>{fila.CodigoCambio}</td><td>{fila.Asunto}</td><td>{fila.TipoCambio}</td><td>{fila.Urgencia}</td><td>{fila.Estado}</td><td>{fila.Desarrollador || '—'}</td><td>{fecha(fila.FechaEnvio)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            {filas.length === 0 && <p className="text-muted">No hay cambios para estos filtros.</p>}
          </section>
        </>
      )}
    </div>
  )
}
