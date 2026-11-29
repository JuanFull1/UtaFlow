import { useState } from 'react'

const COLORES = [
  '#2563eb',
  '#14b8a6',
  '#f59e0b',
  '#8b5cf6',
  '#ef4444',
  '#64748b',
  '#06b6d4',
]

export function AvatarGitHub({
  src,
  nombre,
  size = 42,
}) {
  const [fallo, setFallo] = useState(false)

  const permitido =
    typeof src === 'string' &&
    src.startsWith('https://avatars.githubusercontent.com/')

  return (
    <span
      className="ua-avatar"
      style={{ width: size, height: size }}
    >
      {permitido && !fallo ? (
        <img
          src={src}
          alt={`Perfil de ${nombre || 'GitHub'}`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFallo(true)}
        />
      ) : (
        (nombre || '?').slice(0, 2).toUpperCase()
      )}
    </span>
  )
}

export function Paginador({
  total,
  pagina,
  tamano = 8,
  onChange,
}) {
  const paginas = Math.max(1, Math.ceil(total / tamano))
  const actual = Math.min(pagina, paginas)

  return (
    <div className="ua-pagination">
      <small className="text-muted">
        {total
          ? `${(actual - 1) * tamano + 1}–${Math.min(
              actual * tamano,
              total
            )} de ${total}`
          : 'Sin resultados'}
      </small>

      <div className="d-flex align-items-center gap-2">
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          disabled={actual <= 1}
          onClick={() => onChange(actual - 1)}
        >
          Anterior
        </button>

        <small>{actual} / {paginas}</small>

        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          disabled={actual >= paginas}
          onClick={() => onChange(actual + 1)}
        >
          Siguiente
        </button>
      </div>
    </div>
  )
}

export function Barras({ titulo, datos, onPick }) {
  const max = Math.max(1, ...datos.map((d) => d.cantidad))

  return (
    <section className="ua-box">
      <h3>{titulo}</h3>

      {!datos.length ? (
        <p className="text-muted small">
          No existen registros para estos filtros.
        </p>
      ) : (
        <div className="ua-bars">
          {datos.map((d) => (
            <button
              type="button"
              key={d.valor}
              className="ua-bar-button"
              onClick={() => onPick?.(d.valor)}
            >
              <div className="ua-bar-label">
                <span>{d.label}</span>
                <strong>{d.cantidad}</strong>
              </div>

              <div className="ua-bar-track">
                <div
                  className="ua-bar-fill"
                  style={{
                    width: `${(d.cantidad / max) * 100}%`,
                  }}
                />
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

export function Donut({ titulo, datos, onPick }) {
  const total = datos.reduce(
    (suma, d) => suma + d.cantidad,
    0
  )

  let acumulado = 0

  const segmentos = datos.map((d, index) => {
    const inicio = acumulado

    acumulado += total
      ? (d.cantidad / total) * 100
      : 0

    return `${COLORES[index % COLORES.length]} ${inicio}% ${acumulado}%`
  })

  const fondo = total
    ? `conic-gradient(${segmentos.join(', ')})`
    : '#d1d5db'

  return (
    <section className="ua-box">
      <h3>{titulo}</h3>

      <div
        className="ua-donut"
        style={{ background: fondo }}
        role="img"
        aria-label={`${titulo}: ${total} registros`}
      >
        <div className="ua-donut-center">
          <strong>{total}</strong>
          <small className="text-muted">Cambios</small>
        </div>
      </div>

      <div className="ua-legend">
        {datos.map((d, index) => (
          <button
            type="button"
            className="ua-legend-button"
            key={d.valor}
            onClick={() => onPick?.(d.valor)}
          >
            <span
              className="ua-dot"
              style={{
                background: COLORES[index % COLORES.length],
              }}
            />

            <span className="flex-grow-1">
              {d.label}
            </span>

            <strong>{d.cantidad}</strong>

            <small className="text-muted">
              {total
                ? `${Math.round((d.cantidad / total) * 100)}%`
                : '0%'}
            </small>
          </button>
        ))}
      </div>
    </section>
  )
}
