import { useState } from 'react'
import './PanelLateralSolicitud.css'

const NOMBRES_VOTO = {
  APROBAR: 'Aprobar',
  RECHAZAR: 'Rechazar',
  MODIFICAR: 'Modificar',
}

const RESULTADOS = {
  APROBADA: 'Aprobada',
  RECHAZADA: 'Rechazada',
  MODIFICACION: 'Requiere modificaciones',
}

function fecha(valor) {
  if (!valor) return '—'

  const dato = new Date(valor)
  return Number.isNaN(dato.getTime())
    ? String(valor)
    : dato.toLocaleString('es-EC', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
}

function nombreEstado(estado) {
  const valor = String(estado || '').trim()
  if (/^en revisi[oó]n por comit[eé]$/i.test(valor) || valor === 'EN_COMITE') {
    return 'En comité'
  }
  return valor || 'Movimiento registrado'
}

function ordenReciente(a, b) {
  const primera = new Date(a.fecha || 0).getTime() || 0
  const segunda = new Date(b.fecha || 0).getTime() || 0
  return segunda - primera
}

export default function PanelLateralSolicitud({
  detalle,
  usuario,
  comite,
  puedeVotar,
  voto,
  onVoto,
  comentarioVoto,
  onComentarioVoto,
  onRegistrarVoto,
  ocupado,
}) {
  const [verHistorialCompleto, setVerHistorialCompleto] = useState(false)
  const [verMensajesCompletos, setVerMensajesCompletos] = useState(false)

  const votos = Array.isArray(detalle?.votos) ? detalle.votos : []
  const historial = Array.isArray(detalle?.historial) ? detalle.historial : []
  const mensajes = Array.isArray(detalle?.mensajes) ? detalle.mensajes : []

  const cantidades = {
    APROBAR: votos.filter((registro) => registro.voto === 'APROBAR').length,
    RECHAZAR: votos.filter((registro) => registro.voto === 'RECHAZAR').length,
    MODIFICAR: votos.filter((registro) => registro.voto === 'MODIFICAR').length,
  }

  const total = Number(detalle?.comite?.totalIntegrantes || 0)
  const necesarios = total > 0 ? Math.floor(total / 2) + 1 : 0

  const resultadoPorVotos =
    total > 0 && cantidades.APROBAR >= necesarios
      ? 'Mayoría para aprobar'
      : total > 0 && cantidades.RECHAZAR >= necesarios
        ? 'Mayoría para rechazar'
        : total > 0 && cantidades.MODIFICAR >= necesarios
          ? 'Mayoría para modificar'
          : 'Pendiente de mayoría'

  const decision = detalle?.decisionComite?.resultado
  const resultado = decision
    ? RESULTADOS[decision] || String(decision)
    : resultadoPorVotos

  const yaVoto = usuario?.id != null && votos.some(
    (registro) => String(registro.idUsuario) === String(usuario.id)
  )

  const historialOrdenado = [...historial].sort(ordenReciente)
  const historialVisible = verHistorialCompleto
    ? historialOrdenado
    : historialOrdenado.slice(0, 4)

  const mensajesOrdenados = [...mensajes].sort(ordenReciente)
  const mensajesVisibles = verMensajesCompletos
    ? mensajesOrdenados
    : mensajesOrdenados.slice(0, 3)

  return (
    <aside className="uf-detail-aside uf-aside-panel" aria-label="Seguimiento de la solicitud">
      {comite && (
        <section className="uf-card uf-aside-card" aria-labelledby="uf-aside-votos">
          <div className="uf-aside-heading">
            <h2 id="uf-aside-votos">Votación del comité</h2>
            <span className="uf-aside-counter">
              {votos.length}{total > 0 ? ` / ${total}` : ''} votos
            </span>
          </div>

          <div className="uf-aside-votes" aria-label="Resultado de los votos">
            <div className="uf-aside-vote-stat">
              <strong>{cantidades.APROBAR}</strong>
              <span>Aprobar</span>
            </div>
            <div className="uf-aside-vote-stat">
              <strong>{cantidades.RECHAZAR}</strong>
              <span>Rechazar</span>
            </div>
            <div className="uf-aside-vote-stat">
              <strong>{cantidades.MODIFICAR}</strong>
              <span>Modificar</span>
            </div>
          </div>

          <div className="uf-aside-result">
            <strong>{resultado}</strong>
            {total > 0 && <small>Mayoría: {necesarios} de {total}</small>}
          </div>

          {votos.length > 0 && (
            <div className="uf-aside-voter-list">
              <h3>Votos individuales</h3>
              {votos.map((registro, indice) => (
                <div className="uf-aside-voter" key={registro.idVoto ?? indice}>
                  <div className="uf-aside-voter-head">
                    <strong>{registro.integrante || 'Integrante'}</strong>
                    <span>{NOMBRES_VOTO[registro.voto] || registro.voto}</span>
                  </div>
                  {registro.comentario && (
                    <p className="uf-pre">{registro.comentario}</p>
                  )}
                </div>
              ))}
            </div>
          )}

          {puedeVotar && (
            <form className="uf-aside-vote-form" onSubmit={onRegistrarVoto}>
              <h3>{yaVoto ? 'Actualizar mi voto' : 'Registrar mi voto'}</h3>
              <label>
                Mi voto
                <select
                  className="form-select"
                  value={voto}
                  onChange={(evento) => onVoto(evento.target.value)}
                  disabled={ocupado}
                >
                  <option value="APROBAR">Aprobar</option>
                  <option value="RECHAZAR">Rechazar</option>
                  <option value="MODIFICAR">Solicitar modificación</option>
                </select>
              </label>
              <label>
                Justificación individual
                <textarea
                  className="form-control"
                  rows={3}
                  maxLength={500}
                  value={comentarioVoto}
                  onChange={(evento) => onComentarioVoto(evento.target.value)}
                  disabled={ocupado}
                />
              </label>
              <button className="btn btn-primary" type="submit" disabled={ocupado}>
                {ocupado ? 'Guardando…' : 'Guardar mi voto'}
              </button>
            </form>
          )}
        </section>
      )}

      <section className="uf-card uf-aside-card" aria-labelledby="uf-aside-historial">
        <div className="uf-aside-heading">
          <h2 id="uf-aside-historial">Historial</h2>
          <span className="uf-aside-counter">{historial.length}</span>
        </div>

        {historialVisible.length === 0 ? (
          <p className="uf-aside-empty">Sin movimientos registrados.</p>
        ) : (
          <ol className="uf-aside-timeline">
            {historialVisible.map((movimiento, indice) => (
              <li key={`${movimiento.fecha ?? ''}-${indice}`}>
                <strong>{nombreEstado(movimiento.estado)}</strong>
                <small>{fecha(movimiento.fecha)}</small>
                {movimiento.actor && (
                  <small>{movimiento.actor}</small>
                )}
                {movimiento.comentario && (
                  <p className="uf-pre">{movimiento.comentario}</p>
                )}
              </li>
            ))}
          </ol>
        )}

        {historial.length > 4 && (
          <button
            type="button"
            className="uf-aside-more"
            aria-expanded={verHistorialCompleto}
            onClick={() => setVerHistorialCompleto((actual) => !actual)}
          >
            {verHistorialCompleto ? 'Ver menos' : 'Ver todo el historial'}
          </button>
        )}
      </section>

      <section className="uf-card uf-aside-card" aria-labelledby="uf-aside-observaciones">
        <div className="uf-aside-heading">
          <h2 id="uf-aside-observaciones">Observaciones</h2>
          <span className="uf-aside-counter">{mensajes.length}</span>
        </div>

        {mensajesVisibles.length === 0 ? (
          <p className="uf-aside-empty">Sin observaciones.</p>
        ) : (
          <div className="uf-aside-messages">
            {mensajesVisibles.map((mensaje, indice) => (
              <article key={mensaje.idMensaje ?? indice} className="uf-aside-message">
                <div className="uf-aside-message-head">
                  <strong>{mensaje.emisor || 'Usuario'}</strong>
                  <small>{fecha(mensaje.fecha)}</small>
                </div>
                <p className="uf-pre">{mensaje.mensaje}</p>
              </article>
            ))}
          </div>
        )}

        {mensajes.length > 3 && (
          <button
            type="button"
            className="uf-aside-more"
            aria-expanded={verMensajesCompletos}
            onClick={() => setVerMensajesCompletos((actual) => !actual)}
          >
            {verMensajesCompletos ? 'Ver menos' : 'Ver todas las observaciones'}
          </button>
        )}
      </section>
    </aside>
  )
}
