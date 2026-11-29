
export default function DecisionColectiva({
  detalle,
  usuario,
  datos,
  onChange,
  onSubmit,
  ocupado,
}) {
  const comite = detalle.comite
  const decision = detalle.decisionComite
  const votos = detalle.votos || []

  const total = Number(
    comite?.totalIntegrantes || 0
  )

  const necesarios = Math.floor(total / 2) + 1

  const contar = (opcion) =>
    votos.filter((v) => v.voto === opcion).length

  const aprobar = contar('APROBAR')
  const rechazar = contar('RECHAZAR')
  const modificar = contar('MODIFICAR')

  const resultado =
    total > 0 && aprobar >= necesarios
      ? 'APROBADA'
      : total > 0 && rechazar >= necesarios
        ? 'RECHAZADA'
        : total > 0 && modificar >= necesarios
          ? 'MODIFICACION'
          : ''

  const esPrincipal =
    Number(comite?.idPrincipal) === Number(usuario?.id)

  const participantes = votos
    .map((v) => v.integrante)
    .join(', ')

  // =====================================================
  // DECISION YA FORMALIZADA
  // =====================================================

  if (decision) {
    return (
      <section className="uf-card">
        <span className="uf-kicker">
          ETAPA 03 · APROBACIÓN
        </span>

        <h2>Decisión final del comité</h2>

        <div className="alert alert-success">
          Decisión formalizada:{' '}
          <strong>{decision.resultado}</strong>
        </div>

        <div className="uf-facts">
          <div>
            <b>Formalizada por</b>
            <span>{decision.formalizadoPor}</span>
          </div>

          <div>
            <b>Fecha</b>
            <span>
              {new Date(
                decision.fechaDecision
              ).toLocaleString('es-EC')}
            </span>
          </div>

          <div>
            <b>Versión prevista</b>
            <span>
              {decision.versionPrevista || '—'}
            </span>
          </div>
        </div>

        <h3>Votación registrada</h3>

        <p>
          Aprobar: {decision.votosAprobar}
          {' · '}Rechazar: {decision.votosRechazar}
          {' · '}Modificar: {decision.votosModificar}
        </p>

        <h3>Justificación</h3>

        <p className="uf-pre">
          {decision.justificacion}
        </p>

        {decision.condiciones && (
          <>
            <h3>Condiciones</h3>
            <p className="uf-pre">
              {decision.condiciones}
            </p>
          </>
        )}
      </section>
    )
  }

  // =====================================================
  // VOTACION PENDIENTE
  // =====================================================

  return (
    <section className="uf-card">
      <span className="uf-kicker">
        ETAPA 03 · APROBACIÓN
      </span>

      <h2>Decisión del comité</h2>

      <p className="text-muted">
        Mayoría requerida: {necesarios} de {total} integrantes.
      </p>

      <div className="uf-facts">
        <div>
          <b>Aprobar</b>
          <span>{aprobar}</span>
        </div>

        <div>
          <b>Rechazar</b>
          <span>{rechazar}</span>
        </div>

        <div>
          <b>Modificar</b>
          <span>{modificar}</span>
        </div>
      </div>

      {!resultado && (
        <div className="alert alert-info">
          La votación sigue abierta.
        </div>
      )}

      {resultado && !esPrincipal && (
        <div className="alert alert-info">
          Mayoría alcanzada:{' '}
          <strong>{resultado}</strong>.
          {' '}La formalización corresponde a{' '}
          {comite?.nombrePrincipal ||
            'la persona responsable'}.
        </div>
      )}

      {/* FORMULARIO DE FORMALIZACION */}

      {resultado && esPrincipal && (
        <form
          className="uf-form"
          onSubmit={onSubmit}
        >
          <h3>Formalizar la decisión</h3>

          <div className="uf-form-grid">
            <label>
              Resultado

              <input
                className="form-control"
                value={resultado}
                readOnly
              />
            </label>

            <label>
              Versión prevista
              {resultado === 'APROBADA' ? ' *' : ''}

              <input
                className="form-control"
                name="versionPrevista"
                value={datos.versionPrevista ?? ''}
                onChange={onChange}
                maxLength={50}
                required={resultado === 'APROBADA'}
                placeholder="Ej. 2.0.0"
              />
            </label>
          </div>

          <label>
            Integrantes que votaron

            <textarea
              className="form-control"
              value={participantes}
              rows={2}
              readOnly
            />
          </label>

          <label>
            Justificación colectiva *

            <textarea
              className="form-control"
              name="justificacion"
              rows={4}
              minLength={10}
              maxLength={2000}
              required
              value={datos.justificacion ?? ''}
              onChange={onChange}
            />
          </label>

          <label>
            Condiciones u observaciones

            <textarea
              className="form-control"
              name="condiciones"
              rows={3}
              maxLength={2000}
              value={datos.condiciones ?? ''}
              onChange={onChange}
            />
          </label>

          <div className="uf-form-actions">
            <button
              className="btn btn-primary"
              type="submit"
              disabled={ocupado}
            >
              {ocupado
                ? 'Registrando…'
                : 'Formalizar decisión'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
