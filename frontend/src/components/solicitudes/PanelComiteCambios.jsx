import { useEffect, useState } from 'react'
import { solicitudesInternasService as api } from '../../services/solicitudesInternasService.js'

function datosIniciales(solicitud) {
  return {
    asunto: solicitud.asunto || '',
    descripcion: solicitud.descripcion || '',
    razon: solicitud.razon || '',
    idSistema: String(solicitud.idSistema || ''),
    idModuloSistema: String(solicitud.idModuloSistema || ''),
    moduloAfectado: solicitud.moduloAfectado || '',
    idTipoCambio: String(solicitud.idTipoCambio || ''),
    idPrioridad: String(solicitud.idPrioridad || ''),
    idImpacto: String(solicitud.idImpactoSolicitado || ''),
    urgencia: String(solicitud.urgencia || ''),
    fechaLimite: solicitud.fechaLimite?.slice?.(0, 10) || '',
    empresaArea: solicitud.empresaArea || '',
    afectacionActual: solicitud.afectacionActual || '',
    estadoDeseado: solicitud.estadoDeseado || '',
    consecuenciaNoHacer: solicitud.consecuenciaNoHacer || '',
    riesgosIniciales: solicitud.riesgosIniciales || '',
    usuariosAfectados: solicitud.usuariosAfectados || '',
    dependenciasPrevias: solicitud.dependenciasPrevias || '',
    costoEstimadoSolicitado: solicitud.costoEstimadoSolicitado ?? '',
  }
}

export default function PanelComiteCambios({
  solicitud,
  catalogos,
  ocupado,
  ejecutar,
}) {
  const [desarrolladores, setDesarrolladores] = useState([])
  const [idDesarrollador, setIdDesarrollador] = useState('')
  const [datos, setDatos] = useState(() => datosIniciales(solicitud))
  const [error, setError] = useState('')

  useEffect(() => {
    if (solicitud.estadoCodigo !== 'APROBADA') return undefined

    let activo = true
    api.desarrolladores()
      .then((lista) => {
        if (activo) setDesarrolladores(lista)
      })
      .catch((e) => {
        if (activo) setError(e.message)
      })

    return () => { activo = false }
  }, [solicitud.estadoCodigo])

  const editable = [
    'ENVIADA', 'EN_COMITE', 'MODIFICACION', 'APROBADA',
  ].includes(solicitud.estadoCodigo)

  function cambiar(evento) {
    setDatos((actuales) => ({
      ...actuales,
      [evento.target.name]: evento.target.value,
    }))
  }

  async function asignar(evento) {
    evento.preventDefault()
    setError('')
    await ejecutar(
      () => api.asignar(solicitud.id, Number(idDesarrollador)),
      'Desarrollador asignado y rama generada.'
    )
  }

  async function guardar(evento) {
    evento.preventDefault()
    setError('')
    await ejecutar(
      () => api.editarComite(solicitud.id, {
        ...datos,
        idSistema: Number(datos.idSistema),
        idModuloSistema: datos.idModuloSistema ? Number(datos.idModuloSistema) : null,
        idTipoCambio: Number(datos.idTipoCambio),
        idPrioridad: Number(datos.idPrioridad),
        idImpacto: datos.idImpacto ? Number(datos.idImpacto) : null,
        urgencia: datos.urgencia ? Number(datos.urgencia) : null,
        fechaLimite: datos.fechaLimite || null,
        costoEstimadoSolicitado: datos.costoEstimadoSolicitado === '' ? null : Number(datos.costoEstimadoSolicitado),
      }),
      'Solicitud corregida por el comité.'
    )
  }

  return (
    <section className="uf-card">
      <h2>Gestión del comité</h2>

      {solicitud.estadoCodigo === 'APROBADA' && (
        <form className="uf-form" onSubmit={asignar}>
          <h3>Asignar desarrollador</h3>
          <p className="text-muted">
            La rama se genera al asignar el cambio aprobado.
          </p>
          <label>
            Desarrollador activo *
            <select
              className="form-select"
              value={idDesarrollador}
              onChange={(e) => setIdDesarrollador(e.target.value)}
              required
              disabled={ocupado}
            >
              <option value="">Selecciona un experto</option>
              {desarrolladores.map((persona) => (
                <option key={persona.id} value={persona.id}>
                  {persona.nombre}
                </option>
              ))}
            </select>
          </label>
          {error && <p className="text-danger" role="alert">{error}</p>}
          <button
            className="btn btn-primary"
            type="submit"
            disabled={ocupado || !idDesarrollador}
          >
            Asignar y generar rama
          </button>
        </form>
      )}

      {editable && (
        <form className="uf-form mt-4" onSubmit={guardar}>
          <h3>Revisar y completar la solicitud</h3>
          <p className="text-muted">Corrige los datos de origen y confirma la clasificación antes de votar. Cada edición queda registrada en la bitácora.</p>
          <label>
            Asunto *
            <input
              className="form-control"
              name="asunto"
              value={datos.asunto}
              onChange={cambiar}
              minLength={5}
              maxLength={200}
              required
            />
          </label>
          <label>Descripción del cambio *
            <textarea className="form-control" name="descripcion" value={datos.descripcion} onChange={cambiar} minLength={10} maxLength={4000} rows={4} required />
          </label>
          <label>Motivo informado
            <textarea className="form-control" name="razon" value={datos.razon} onChange={cambiar} maxLength={500} rows={2} />
          </label>
          <div className="uf-form-grid">
            <label>
              Sistema *
              <select className="form-select" name="idSistema" value={datos.idSistema} onChange={(e) => setDatos((actuales) => ({ ...actuales, idSistema: e.target.value, idModuloSistema: '', moduloAfectado: '' }))} required>
                <option value="">Selecciona el proyecto</option>
                {(catalogos.sistemas || []).map((item) => (
                  <option key={item.id} value={item.id}>{item.nombre}</option>
                ))}
              </select>
            </label>
            <label>
              Tipo de cambio *
              <select className="form-select" name="idTipoCambio" value={datos.idTipoCambio} onChange={cambiar} required>
                <option value="">Selecciona el tipo</option>
                {(catalogos.tiposCambio || []).map((item) => (
                  <option key={item.id} value={item.id}>{item.nombre}</option>
                ))}
              </select>
            </label>
            <label>
              Prioridad de atención *
              <select className="form-select" name="idPrioridad" value={datos.idPrioridad} onChange={cambiar} required>
                <option value="">Selecciona la prioridad</option>
                {(catalogos.prioridades || []).map((item) => (
                  <option key={item.id} value={item.id}>{item.nombre}</option>
                ))}
              </select>
            </label>
            <label>Impacto
              <select className="form-select" name="idImpacto" value={datos.idImpacto} onChange={cambiar}>
                <option value="">Sin evaluar</option><option value="1">Bajo</option><option value="2">Medio</option><option value="3">Alto</option>
              </select>
            </label>
            <label>Urgencia
              <select className="form-select" name="urgencia" value={datos.urgencia} onChange={cambiar}>
                <option value="">Sin evaluar</option><option value="1">Baja</option><option value="2">Media</option><option value="3">Alta</option>
              </select>
            </label>
            <label>Fecha requerida<input className="form-control" type="date" name="fechaLimite" value={datos.fechaLimite} onChange={cambiar} /></label>
          </div>
          <label>
            Elemento de configuración
            <select className="form-select" name="idModuloSistema" value={datos.idModuloSistema} onChange={(e) => {
              const elegido = (catalogos.modulos || []).find((item) => String(item.IdModulo ?? item.id) === e.target.value)
              setDatos((actuales) => ({ ...actuales, idModuloSistema: e.target.value, moduloAfectado: elegido?.Nombre ?? elegido?.nombre ?? '' }))
            }}>
              <option value="">Sin elemento específico</option>
              {(catalogos.modulos || []).filter((item) => String(item.IdSistema ?? item.idSistema) === datos.idSistema).map((item) => <option key={item.IdModulo ?? item.id} value={item.IdModulo ?? item.id}>{item.Nombre ?? item.nombre}</option>)}
            </select>
          </label>
          <label>Módulo o área afectada<input className="form-control" name="moduloAfectado" value={datos.moduloAfectado} onChange={cambiar} maxLength={150} /></label>
          <label>Área solicitante<input className="form-control" name="empresaArea" value={datos.empresaArea} onChange={cambiar} maxLength={150} /></label>
          <label>Afectación actual<textarea className="form-control" name="afectacionActual" value={datos.afectacionActual} onChange={cambiar} maxLength={1000} rows={2} /></label>
          <label>Resultado esperado<textarea className="form-control" name="estadoDeseado" value={datos.estadoDeseado} onChange={cambiar} maxLength={2000} rows={2} /></label>
          <label>Consecuencia de no realizar el cambio<textarea className="form-control" name="consecuenciaNoHacer" value={datos.consecuenciaNoHacer} onChange={cambiar} maxLength={1000} rows={2} /></label>
          <div className="uf-form-grid">
            <label>Riesgos informados<input className="form-control" name="riesgosIniciales" value={datos.riesgosIniciales} onChange={cambiar} maxLength={1000} /></label>
            <label>Usuarios afectados<input className="form-control" name="usuariosAfectados" value={datos.usuariosAfectados} onChange={cambiar} maxLength={300} /></label>
            <label>Dependencias previas<input className="form-control" name="dependenciasPrevias" value={datos.dependenciasPrevias} onChange={cambiar} maxLength={1000} /></label>
            <label>Costo estimado<input className="form-control" type="number" min="0" step="0.01" name="costoEstimadoSolicitado" value={datos.costoEstimadoSolicitado} onChange={cambiar} /></label>
          </div>
          <button className="btn btn-outline-primary" type="submit" disabled={ocupado}>
            Guardar correcciones
          </button>
        </form>
      )}
    </section>
  )
}
