
import { mostrarAviso } from '../../services/avisosUI.js'

const NOMBRES = {
  APROBAR: 'Aprobar',
  RECHAZAR: 'Rechazar',
  MODIFICAR: 'Solicitar modificaciones',
  APROBADA: 'Aprobada',
  RECHAZADA: 'Rechazada',
  MODIFICACION: 'Requiere modificaciones',
}

function fecha(valor) {
  if (!valor) return '—'
  const dato = new Date(valor)
  return Number.isNaN(dato.getTime())
    ? '—'
    : dato.toLocaleString('es-EC')
}

export default function AprobacionComite({
  detalle,
  usuario,
  datos,
  onChange,
  onSubmit,
  ocupado,
}) {
  const comite = detalle?.comite || {}
  const decision = detalle?.decisionComite || null
  const votos = Array.isArray(detalle?.votos)
    ? detalle.votos
    : []

  const total = Number(comite.totalIntegrantes) || 0
  const necesarios = Math.floor(total / 2) + 1

  const contar = (opcion) =>
    votos.filter((voto) => voto.voto === opcion).length

  const aprobar = contar('APROBAR')
  const rechazar = contar('RECHAZAR')
  const modificar = contar('MODIFICAR')

  const esPrincipal =
    Number(comite.idPrincipal) === Number(usuario?.id)

  const resultado =
    total > 0 && aprobar >= necesarios
      ? 'APROBADA'
      : total > 0 && rechazar >= necesarios
        ? 'RECHAZADA'
        : total > 0 && modificar >= necesarios
          ? 'MODIFICACION'
          : ''

  // Validaciones antes de formalizar.
  function validarFormalizacion(evento) {
    evento.preventDefault()

    if (!resultado || !esPrincipal || ocupado) return

    const justificacion =
      (datos.justificacion || '').trim()

    const condiciones =
      (datos.condiciones || '').trim()

    const version =
      (datos.versionPrevista || '').trim()

    let falta = ''

    if (justificacion.length < 10) {
      falta =
        'Escribe una justificación colectiva de al menos 10 caracteres.'
    } else if (
      resultado === 'APROBADA' &&
      !version
    ) {
      falta =
        'Indica la versión prevista del software antes de aprobar.'
    } else if (
      resultado === 'MODIFICACION' &&
      condiciones.length < 10
    ) {
      falta =
        'Explica qué debe corregirse en las condiciones (mínimo 10 caracteres).'
    }

    if (falta) {
      mostrarAviso({
        tipo: 'error',
        titulo: 'Faltan datos de la decisión',
        mensaje: falta,
      })
      return
    }

    onSubmit(evento)
  }

  return (
    <section className="uf-card uf-aprobacion">
      <div className="uf-aprobacion-encabezado">
        <div>
          <span className="uf-etiqueta-etapa">
            ETAPA 03 · APROBACIÓN
          </span>

          <h2>Decisión del comité</h2>

          <p>
            Votación individual y formalización de la decisión colectiva.
          </p>
        </div>

        {decision && (
          <span className="uf-aprobacion-sello">
            Formalizada
          </span>
        )}
      </div>

      <div className="uf-aprobacion-votos">
        <div>
          <strong>{aprobar}</strong>
          <span>Aprobar</span>
        </div>

        <div>
          <strong>{rechazar}</strong>
          <span>Rechazar</span>
        </div>

        <div>
          <strong>{modificar}</strong>
          <span>Modificar</span>
        </div>
      </div>

      <p className="uf-aprobacion-mayoria">
        Mayoría requerida:{' '}
        <strong>{total ? necesarios : '—'}</strong>
        {' '}de{' '}
        <strong>{total || '—'}</strong> integrantes.
      </p>

      {decision ? (
        <div className="uf-aprobacion-seccion">
          <h3>Resultado formalizado</h3>

          <div className="uf-aprobacion-resultado">
            <strong>
              {NOMBRES[decision.resultado] ||
                decision.resultado}
            </strong>

            <span>
              {fecha(decision.fechaDecision)}
            </span>
          </div>

          <div className="uf-aprobacion-datos">
            <div>
              <span>Responsable</span>
              <strong>
                {decision.formalizadoPor || '—'}
              </strong>
            </div>

            <div>
              <span>Versión prevista</span>
              <strong>
                {decision.versionPrevista || 'No aplica'}
              </strong>
            </div>

            <div>
              <span>Votos a favor</span>
              <strong>
                {decision.votosAprobar ?? aprobar}
              </strong>
            </div>
          </div>

          <h3>Justificación colectiva</h3>

          <p className="uf-aprobacion-texto">
            {decision.justificacion ||
              'No hay justificación registrada.'}
          </p>

          {decision.condiciones && (
            <>
              <h3>Condiciones acordadas</h3>

              <p className="uf-aprobacion-texto">
                {decision.condiciones}
              </p>
            </>
          )}
        </div>
      ) : !resultado ? (
        <p className="uf-aprobacion-nota">
          La votación continúa abierta.
          Cuando se alcance una mayoría,
          la persona responsable podrá formalizar la decisión.
        </p>
      ) : !esPrincipal ? (
        <p className="uf-aprobacion-nota">
          Se alcanzó la mayoría para{' '}
          <strong>{NOMBRES[resultado]}</strong>.
          La formalización corresponde a{' '}
          {comite.nombrePrincipal ||
            'la persona responsable del comité'}.
        </p>
      ) : (
        <form
          className="uf-aprobacion-form"
          onSubmit={validarFormalizacion}
          noValidate
        >
          <div className="uf-aprobacion-seccion">
            <h3>Formalizar la decisión</h3>

            <p className="uf-aprobacion-nota">
              La justificación debe reflejar los motivos
              acordados por el comité, no únicamente
              una opinión personal.
            </p>

            <div className="uf-aprobacion-datos">
              <div>
                <span>Resultado de la votación</span>
                <strong>
                  {NOMBRES[resultado]}
                </strong>
              </div>

              <label>
                <span>
                  Versión prevista{' '}
                  {resultado === 'APROBADA'
                    ? '*'
                    : '(opcional)'}
                </span>

                <input
                  className="form-control"
                  name="versionPrevista"
                  maxLength={50}
                  value={datos.versionPrevista || ''}
                  onChange={onChange}
                  placeholder="Ej. 1.2.0"
                />
              </label>
            </div>

            <label className="uf-aprobacion-campo">
              <span>
                Justificación de todo el comité *
              </span>

              <textarea
                className="form-control"
                name="justificacion"
                rows={4}
                maxLength={2000}
                value={datos.justificacion || ''}
                onChange={onChange}
                placeholder="Explica por qué el comité aprueba, rechaza o solicita modificaciones."
              />

              <small>
                {(datos.justificacion || '').trim().length}
                /2000 caracteres · Mínimo 10
              </small>
            </label>

            <label className="uf-aprobacion-campo">
              <span>
                Condiciones o cambios solicitados{' '}
                {resultado === 'MODIFICACION'
                  ? '*'
                  : '(opcional)'}
              </span>

              <textarea
                className="form-control"
                name="condiciones"
                rows={3}
                maxLength={2000}
                value={datos.condiciones || ''}
                onChange={onChange}
                placeholder="Indica acuerdos, restricciones o correcciones necesarias."
              />
            </label>

            <p className="uf-aprobacion-firmantes">
              Votaron:{' '}
              {votos
                .map((voto) => voto.integrante)
                .filter(Boolean)
                .join(', ') ||
                'Sin votos registrados'}.
            </p>

            <button
              className="btn btn-primary"
              type="submit"
              disabled={ocupado}
            >
              {ocupado
                ? 'Formalizando…'
                : 'Formalizar decisión'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
