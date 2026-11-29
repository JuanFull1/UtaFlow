import { useEffect, useMemo, useRef, useState } from 'react'
import { apiAutenticada } from '../../services/authService.js'
import { AvatarGitHub, Barras } from './AuditoriaUI.jsx'
import './AuditoriaComplementos.css'

const colores = [
  '#4361ee',
  '#0d9488',
  '#9333ea',
  '#ea950c',
  '#e05278',
  '#0891b2',
]

const formatoFecha = (v) =>
  v ? new Date(v).toLocaleString('es-EC') : 'Sin registro'

const mismoId = (a, b) =>
  a != null && b != null && String(a) === String(b)

const tipoDe = (f) => f.tipoCambio || 'SIN_REGISTRO'

function fechaLocal(v) {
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

function esCancelada(f) {
  return ['CANCELADA', 'CANCELADO'].some(
    (e) => e === f.estadoCodigo || e === f.resultadoCierre
  )
}

export function MatrizCambiosAuditoria({
  filas,
  integrantes = [],
  filasSemana = filas,
  semana,
  onPick,
  onSemana,
}) {
  const [modo, setModo] = useState('implementador')

  const tipos = [
    'Normal',
    'Estándar',
    'Emergencia',
    ...new Set(
      filas.map(tipoDe).filter(
        (t) => ![
          'Normal',
          'Estándar',
          'Emergencia',
        ].includes(t)
      )
    ),
  ]

  const grupos = new Map()

  for (const p of integrantes) {
    grupos.set(String(p.id), {
      id: String(p.id),
      nombre: p.nombre,
      rol: p.rol,
      filas: [],
    })
  }

  const registros = filas.filter((f) =>
    modo === 'implementador'
      ? f.idImplementador != null &&
        Boolean(f.fechaImplementacion)
      : f.idDesarrollador != null
  )

  for (const f of registros) {
    const ejecutado = modo === 'implementador'

    const id = String(
      ejecutado
        ? f.idImplementador
        : f.idDesarrollador
    )

    if (!grupos.has(id)) {
      grupos.set(id, {
        id,
        nombre: (
          ejecutado ? f.implementador : f.responsable
        ) || `Usuario ${id}`,
        filas: [],
      })
    }

    grupos.get(id).filas.push(f)
  }

  const personas = [...grupos.values()].sort(
    (a, b) =>
      b.filas.length - a.filas.length ||
      a.nombre.localeCompare(b.nombre)
  )

  const finales = filasSemana.filter((f) => {
    const fecha = fechaLocal(
      esCancelada(f)
        ? f.fechaCancelacion
        : f.fechaCierre
    )

    return fecha &&
      fecha >= semana.desde &&
      fecha <= semana.hasta
  })

  const exitosos = finales.filter(
    (f) => f.resultadoCierre === 'EXITOSO'
  ).length

  const cancelados = finales.filter(esCancelada).length

  return (
    <div className="uag-stack">
      <section className="ua-box">
        <div className="ua-heading">
          <div>
            <h3>Resultados de esta semana</h3>
            <small className="text-muted">
              {semana.desde} — {semana.hasta}
            </small>
          </div>
        </div>

        <div className="uag-stats">
          {[
            ['Finalizados', finales.length, '', ''],
            ['Exitosos', exitosos, 'EXITOSO', 'text-success'],
            ['Cancelados', cancelados, 'CANCELADO', 'text-danger'],
          ].map(([nombre, total, resultado, color]) => (
            <div key={nombre}>
              <button
                type="button"
                className="uag-cell"
                onClick={() => onSemana(resultado)}
              >
                <strong className={color}>{total}</strong>
                <small>{nombre}</small>
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="ua-box">
        <div className="ua-heading">
          <h3>Cambios por integrante y tipo</h3>

          <div className="ua-toolbar-actions">
            {[
              ['implementador', 'Implementados'],
              ['responsable', 'Asignados'],
            ].map(([id, nombre]) => (
              <button
                key={id}
                type="button"
                className={`ua-action ${
                  modo === id ? 'ua-action-primary' : ''
                }`}
                aria-pressed={modo === id}
                onClick={() => setModo(id)}
              >
                {nombre}
              </button>
            ))}
          </div>
        </div>

        <div className="table-responsive">
          <table className="table ua-table align-middle">
            <thead>
              <tr>
                <th>Integrante</th>

                {tipos.map((tipo) => (
                  <th key={tipo}>{tipo}</th>
                ))}

                <th>Total</th>
              </tr>
            </thead>

            <tbody>
              {personas.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.nombre}</strong>

                    {p.rol && (
                      <small className="d-block text-muted">
                        {p.rol === 'COMITE'
                          ? 'Comité'
                          : 'Experto'}
                      </small>
                    )}
                  </td>

                  {tipos.map((tipo) => {
                    const cantidad = p.filas.filter(
                      (f) => tipoDe(f) === tipo
                    ).length

                    return (
                      <td key={tipo}>
                        <button
                          type="button"
                          className="uag-cell"
                          disabled={cantidad === 0}
                          onClick={() =>
                            onPick(p.id, tipo, modo)
                          }
                        >
                          <strong>{cantidad}</strong>
                        </button>
                      </td>
                    )
                  })}

                  <td>
                    <strong>{p.filas.length}</strong>
                  </td>
                </tr>
              ))}

              {!personas.length && (
                <tr>
                  <td colSpan={tipos.length + 2}>
                    No hay integrantes disponibles.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Barras
        titulo={
          modo === 'implementador'
            ? 'Cambios implementados por integrante'
            : 'Cambios asignados por integrante'
        }
        datos={personas.map((p) => ({
          valor: p.id,
          label: p.nombre,
          cantidad: p.filas.length,
        }))}
        onPick={(id) => onPick(id, '', modo)}
      />
    </div>
  )
}

export function ParticipacionEquipo({ filas }) {
  const hoy = fechaLocal(new Date())
  const inicio = new Date()

  inicio.setDate(inicio.getDate() - 29)

  const [desde, setDesde] = useState(fechaLocal(inicio))
  const [hasta, setHasta] = useState(hoy)
  const [busqueda, setBusqueda] = useState('')
  const [consulta, setConsulta] = useState({
    desde: fechaLocal(inicio),
    hasta: hoy,
    revision: 0,
  })
  const [respuesta, setRespuesta] = useState(null)
  const [error, setError] = useState('')
  const [equipo, setEquipo] = useState(null)
  const [persona, setPersona] = useState(null)

  useEffect(() => {
    const control = new AbortController()

    apiAutenticada('/api/github/asignaciones/opciones', {
      signal: control.signal,
    })
      .then(setEquipo)
      .catch(() => {
        if (!control.signal.aborted) {
          setEquipo({
            desarrolladores: [],
            colaboradores: [],
            errorGitHub: 'No se pudo consultar el equipo.',
          })
        }
      })

    return () => control.abort()
  }, [])

  useEffect(() => {
    const control = new AbortController()
    const params = new URLSearchParams({
      desde: consulta.desde,
      hasta: consulta.hasta,
    })

    apiAutenticada(`/api/auditoria/actividad-github?${params}`, {
      signal: control.signal,
    })
      .then((datos) => {
        if (!control.signal.aborted) setRespuesta(datos)
      })
      .catch((e) => {
        if (!control.signal.aborted) setError(e.message)
      })

    return () => control.abort()
  }, [consulta])

  function consultar() {
    if (!desde || !hasta || desde > hasta) {
      setError('Selecciona un periodo valido.')
      return
    }

    const dias = (
      new Date(hasta) - new Date(desde)
    ) / 86400000 + 1

    if (dias > 90) {
      setError('Selecciona hasta 90 dias.')
      return
    }

    setError('')
    setRespuesta(null)
    setConsulta((c) => ({
      desde,
      hasta,
      revision: c.revision + 1,
    }))
  }

  const cuentas = respuesta?.cuentas || []
  const colaboradores = equipo?.colaboradores || []
  const vinculados = equipo?.desarrolladores || []

  const personas = vinculados.map((p) => ({
    ...p,
    clave: `uta-${p.id}`,
    github: colaboradores.find(
      (g) => mismoId(g.id, p.gitHubId)
    ),
    actividad: cuentas.find(
      (g) => mismoId(g.gitHubId, p.gitHubId)
    ),
  }))

  for (const g of colaboradores) {
    if (!vinculados.some(
      (p) => mismoId(p.gitHubId, g.id)
    )) {
      personas.push({
        clave: `gh-${g.id}`,
        nombre: g.login,
        loginGitHub: g.login,
        github: g,
        actividad: cuentas.find(
          (c) => mismoId(c.gitHubId, g.id)
        ),
      })
    }
  }

  const visibles = personas.filter((p) =>
    `${p.nombre} ${p.loginGitHub || ''}`
      .toLowerCase()
      .includes(busqueda.toLowerCase())
  )

  const seleccionada = personas.find(
    (p) => p.clave === persona
  )

  const datosGrafico = (campo) =>
    visibles
      .filter((p) => p.gitHubId != null || p.github?.id != null)
      .map((p) => ({
        valor: p.clave,
        label: p.loginGitHub || p.nombre,
        cantidad: p.actividad?.[campo] || 0,
      }))
      .sort((a, b) => b.cantidad - a.cantidad)

  return (
    <div className="uag-stack">
      <section className="ua-box">
        <div className="ua-heading">
          <div>
            <h3>Participación del equipo</h3>
            <small className="text-muted">
              Participación en UTAFLOW y GitHub
            </small>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={consultar}
          >
            Actualizar
          </button>
        </div>

        <div className="uag-filtros">
          <label>
            Desde
            <input
              type="date"
              className="form-control"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
            />
          </label>

          <label>
            Hasta
            <input
              type="date"
              className="form-control"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
            />
          </label>

          <label>
            Integrante
            <input
              className="form-control"
              placeholder="Nombre o usuario"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </label>
        </div>

        {error && (
          <div className="alert alert-warning mt-3">
            {error}
          </div>
        )}

        {equipo?.errorGitHub && (
          <p className="small text-warning mt-3">
            {equipo.errorGitHub}
          </p>
        )}

        {!respuesta && !error && (
          <p className="text-muted mt-3">
            Consultando actividad de GitHub...
          </p>
        )}

        {respuesta && (
          <p className="small text-muted mt-3">
            Periodo: {consulta.desde} — {consulta.hasta}.

          </p>
        )}

        {respuesta?.parcial && (
          <div className="alert alert-warning">
            Consulta parcial por limites de historial o API.
          </div>
        )}

        <div className="uag-team">
          {visibles.map((p) => {
            const contar = (campoId, campoFecha) =>
              filas.filter((f) => {
                const fecha = fechaLocal(f[campoFecha])

                return mismoId(f[campoId], p.id) &&
                  fecha &&
                  fecha >= consulta.desde &&
                  fecha <= consulta.hasta
              }).length

            const local = (cantidad) =>
              p.id != null ? cantidad : '—'

            const asignadas = contar(
              'idDesarrollador',
              'fechaAsignacion'
            )

            const implementadas = contar(
              'idImplementador',
              'fechaImplementacion'
            )

            const revisadas = contar(
              'idRevisor',
              'fechaRevision'
            )

            const cerradas = contar(
              'idCierre',
              'fechaCierre'
            )

            const actividad = p.actividad

            const valor = (campo) =>
              respuesta && (p.gitHubId != null || p.github?.id != null)
                ? actividad?.[campo] ?? 0
                : '—'

            return (
              <button
                type="button"
                className={`uag-person ${
                  persona === p.clave ? 'selected' : ''
                }`}
                key={p.clave}
                onClick={() => setPersona(p.clave)}
              >
                <div className="uag-person-head">
                  <AvatarGitHub
                    key={p.github?.avatarUrl || p.clave}
                    src={p.github?.avatarUrl}
                    nombre={p.nombre}
                    size={52}
                  />
                  <div>
                    <strong>{p.nombre}</strong>
                    <small>
                      {p.loginGitHub
                        ? `@${p.loginGitHub}`
                        : 'GitHub sin vincular'}
                    </small>
                    <small>
                      {p.rol || 'Colaborador sin cuenta UTAFLOW'}
                    </small>
                  </div>
                </div>

                <div className="uag-mini">
                  {[
                    ['Commits', valor('commits')],
                    ['PR', valor('pullRequests')],
                    ['Revisiones', valor('revisiones')],
                    ['Issues creados', valor('issuesCreados')],
                    ['Issues asignados', valor('issuesAsignados')],
                    ['Asignadas UTAFLOW', local(asignadas)],
                    ['Implementadas', local(implementadas)],
                    ['Revisadas UTAFLOW', local(revisadas)],
                    ['Cerradas UTAFLOW', local(cerradas)],

                  ].map(([nombre, cantidad]) => (
                    <div key={nombre}>
                      <strong>{cantidad}</strong>
                      <small>{nombre}</small>
                    </div>
                  ))}
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {respuesta && (
        <div className="ua-chart-grid">
          <Barras
            titulo="Commits por integrante"
            datos={datosGrafico('commits')}
            onPick={setPersona}
          />
          <Barras
            titulo="Pull requests por integrante"
            datos={datosGrafico('pullRequests')}
            onPick={setPersona}
          />
          <Barras
            titulo="Revisiones de codigo"
            datos={datosGrafico('revisiones')}
            onPick={setPersona}
          />
          <Barras
            titulo="Issues creados"
            datos={datosGrafico('issuesCreados')}
            onPick={setPersona}
          />
        </div>
      )}

      {seleccionada && (
        <section className="ua-box">
          <h3>Actividad de {seleccionada.nombre}</h3>

          {(seleccionada.actividad?.eventos || []).map(
            (e, i) => (
              <div
                className="uag-event"
                key={`${e.tipo}-${e.clave || i}`}
              >
                <span>{e.tipo}</span>
                <div>
                  <strong>{e.titulo}</strong>
                  <small>{formatoFecha(e.fecha)}</small>
                </div>
                {e.url?.startsWith('https://github.com/') && (
                  <a
                    href={e.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Ver
                  </a>
                )}
              </div>
            )
          )}

          {!seleccionada.actividad?.eventos?.length && (
            <p className="text-muted">
              No hay evidencias disponibles para este periodo.
            </p>
          )}
        </section>
      )}
    </div>
  )
}

// Orden topologico: cada padre visible precede a su hijo.
function prepararGrafo(datos) {
  if (!datos) return null

  const nodos = new Map(
    datos.commits.map((c) => [c.sha, c])
  )

  const ordenados = []
  const visitados = new Set()
  const carriles = new Map()

  function visitar(nodo) {
    if (!nodo || visitados.has(nodo.sha)) return

    visitados.add(nodo.sha)

    for (const padre of nodo.padres) {
      visitar(nodos.get(padre))
    }

    ordenados.push(nodo)
  }

  const iniciales = [...datos.commits].sort(
    (a, b) => (a.fecha || '').localeCompare(b.fecha || '')
  )

  iniciales.forEach(visitar)

  // Reserva los carriles usando las cadenas de primer padre.
  // La pertenencia compartida no duplica nodos.
  datos.ramas.forEach((rama, index) => {
    let nodo = nodos.get(rama.sha)

    while (nodo && !carriles.has(nodo.sha)) {
      carriles.set(nodo.sha, index)
      nodo = nodos.get(nodo.padres[0])
    }
  })

  for (const nodo of ordenados) {
    if (!carriles.has(nodo.sha)) {
      const index = datos.ramas.findIndex(
        (r) => nodo.ramas.includes(r.nombre)
      )

      carriles.set(nodo.sha, Math.max(0, index))
    }
  }

  const posiciones = new Map(
    ordenados.map((nodo, index) => [
      nodo.sha,
      {
        x: 36 + index * 38,
        y: 34 + carriles.get(nodo.sha) * 58,
        carril: carriles.get(nodo.sha),
      },
    ])
  )

  return {
    nodos,
    ordenados,
    posiciones,
    ancho: Math.max(700, ordenados.length * 38 + 60),
    alto: Math.max(120, datos.ramas.length * 58 + 14),
  }
}

export function RedGitHubAuditoria({ filas }) {
  const [datos, setDatos] = useState(null)
  const [elegidas, setElegidas] = useState([])
  const [busqueda, setBusqueda] = useState('')
  const [sha, setSha] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)
  const [consulta, setConsulta] = useState({
    ramas: [],
    revision: 0,
  })

  const scroll = useRef(null)

  useEffect(() => {
    const control = new AbortController()
    const query = new URLSearchParams()

    consulta.ramas.forEach((r) =>
      query.append('ramas', r)
    )

    apiAutenticada(`/api/auditoria/red-github?${query}`, {
      signal: control.signal,
    })
      .then((r) => {
        if (control.signal.aborted) return

        setDatos(r)
        setElegidas(r.ramas.map((b) => b.nombre))
        setSha(r.ramas[0]?.sha || '')
        setCargando(false)
      })
      .catch((e) => {
        if (!control.signal.aborted) {
          setError(e.message)
          setCargando(false)
        }
      })

    return () => control.abort()
  }, [consulta])

  const grafo = useMemo(
    () => prepararGrafo(datos),
    [datos]
  )

  useEffect(() => {
    if (datos && scroll.current) {
      scroll.current.scrollLeft =
        scroll.current.scrollWidth
    }
  }, [datos])

  const seleccionado = grafo?.nodos.get(sha)

  function cargar(ramas = elegidas) {
    setError('')
    setCargando(true)

    setConsulta((c) => ({
      ramas,
      revision: c.revision + 1,
    }))
  }

  function elegirCommit(valor) {
    setSha(valor)

    const posicion = grafo?.posiciones.get(valor)

    if (posicion && scroll.current) {
      scroll.current.scrollTo({
        left: Math.max(
          0,
          posicion.x - scroll.current.clientWidth / 2
        ),
        behavior: 'smooth',
      })
    }
  }

  function seleccionarRama(nombre) {
    setElegidas((anteriores) =>
      anteriores.includes(nombre)
        ? anteriores.filter((r) => r !== nombre)
        : anteriores.length < 6
          ? [...anteriores, nombre]
          : anteriores
    )
  }

  const disponibles = (datos?.ramasDisponibles || [])
    .filter((r) =>
      r.nombre.toLowerCase().includes(busqueda.toLowerCase())
    )

  const registros = filas.filter(
    (f) =>
      f.gitHubRamaRegistrada &&
      f.gitHubRepositorio?.toLowerCase() ===
        datos?.repositorio?.toLowerCase()
  )

  const relacionados = seleccionado
    ? registros.filter(
        (f) =>
          seleccionado.ramas.includes(f.gitHubRama) ||
          f.gitHubShaBase === seleccionado.sha
      )
    : []

  const fusiones = datos?.commits.filter(
    (c) => c.padres.length > 1
  ).length || 0

  const autores = new Set(
    (datos?.commits || [])
      .filter((c) => c.gitHubId != null)
      .map((c) => c.gitHubId)
  ).size

  return (
    <div className="uag-stack">
      <section className="ua-box">
        <div className="ua-heading">
          <div>
            <h3>Red de ramas y commits</h3>
            <small className="text-muted">
              Historial real de {datos?.repositorio || 'GitHub'}
            </small>
          </div>

          <button
            type="button"
            className="btn btn-outline-primary btn-sm"
            onClick={() => cargar(datos ? elegidas : [])}
            disabled={cargando || (datos && !elegidas.length)}
          >
            Actualizar red
          </button>
        </div>

        {error && (
          <div className="alert alert-warning">
            {error}
          </div>
        )}

        {cargando && (
          <p className="text-muted">
            Consultando ramas y sus commits...
          </p>
        )}

        {datos && (
          <>
            <div className="uag-stats">
              {[
                ['Ramas consultadas', datos.ramas.length],
                ['Commits consultados', datos.commits.length],
                ['Fusiones consultadas', fusiones],
                ['Autores identificados', autores],
              ].map(([nombre, cantidad]) => (
                <div key={nombre}>
                  <strong>{cantidad}</strong>
                  <small>{nombre}</small>
                </div>
              ))}
            </div>

            <div className="uag-selector">
              <div className="ua-heading">
                <div>
                  <strong>Seleccionar ramas</strong>
                  <small className="d-block text-muted">
                    {elegidas.length} de 6 seleccionadas
                  </small>
                </div>

                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    disabled={cargando}
                    onClick={() => cargar([])}
                  >
                    Vista inicial
                  </button>

                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={cargando || !elegidas.length}
                    onClick={() => cargar()}
                  >
                    Aplicar
                  </button>
                </div>
              </div>

              <input
                className="form-control mb-3"
                placeholder="Buscar rama"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />

              <details className="ua-branch-picker">
  <summary className="ua-action">Ver ramas disponibles</summary>
<div className="uag-branch-list">
                {disponibles.map((r) => (
                  <label key={r.nombre}>
                    <input
                      type="checkbox"
                      checked={elegidas.includes(r.nombre)}
                      disabled={
                        cargando ||
                        (!elegidas.includes(r.nombre) &&
                          elegidas.length >= 6)
                      }
                      onChange={() => seleccionarRama(r.nombre)}
                    />
                    <span>{r.nombre}</span>
                  </label>
                ))}
              </div>
</details>
            </div>

            <div className="uag-network-head">
              <strong>Historial de desarrollo</strong>
              <small className="text-muted">
                {formatoFecha(datos.consultado)}
              </small>
            </div>

            <div className="uag-legend">
              {datos.ramas.map((r, i) => (
                <button
                  type="button"
                  key={r.nombre}
                  onClick={() => elegirCommit(r.sha)}
                >
                  <span
                    style={{ background: colores[i] }}
                  />
                  {r.nombre}
                  <small>{r.sha.slice(0, 7)}</small>
                </button>
              ))}
            </div>

            {grafo && (
              <div className="uag-network">
                <div className="uag-lanes">
                  {datos.ramas.map((r, i) => (
                    <div
                      key={r.nombre}
                      style={{ color: colores[i] }}
                      title={r.nombre}
                    >
                      {r.nombre}
                    </div>
                  ))}
                </div>

                <div className="uag-scroll" ref={scroll}>
                  <svg
                    width={grafo.ancho}
                    height={grafo.alto}
                    aria-label="Red real de commits Git"
                  >
                    {datos.ramas.map((r, i) => (
                      <line
                        key={r.nombre}
                        x1="0"
                        x2={grafo.ancho}
                        y1={34 + i * 58}
                        y2={34 + i * 58}
                        stroke="#dce4f0"
                        strokeDasharray="4 5"
                      />
                    ))}

                    {grafo.ordenados.flatMap((nodo) => {
                      const hijo = grafo.posiciones.get(nodo.sha)

                      return nodo.padres.map((padreSha) => {
                        const padre = grafo.posiciones.get(padreSha)

                        if (!padre) {
                          return (
                            <line
                              key={`${padreSha}-${nodo.sha}`}
                              x1={hijo.x - 18}
                              x2={hijo.x - 7}
                              y1={hijo.y}
                              y2={hijo.y}
                              stroke="#94a3b8"
                              strokeDasharray="3 3"
                            >
                              <title>Padre fuera de la consulta</title>
                            </line>
                          )
                        }

                        const medio = (padre.x + hijo.x) / 2

                        return (
                          <path
                            key={`${padreSha}-${nodo.sha}`}
                            d={`M ${padre.x} ${padre.y}
                                C ${medio} ${padre.y},
                                  ${medio} ${hijo.y},
                                  ${hijo.x} ${hijo.y}`}
                            stroke={colores[padre.carril]}
                            strokeWidth="2.5"
                            fill="none"
                            opacity=".8"
                          />
                        )
                      })
                    })}

                    {grafo.ordenados.map((nodo) => {
                      const p = grafo.posiciones.get(nodo.sha)
                      const punta = datos.ramas.some(
                        (r) => r.sha === nodo.sha
                      )

                      return (
                        <g
                          key={nodo.sha}
                          className="uag-node"
                          role="button"
                          tabIndex="0"
                          aria-label={
                            `${nodo.sha.slice(0, 7)} ${nodo.mensaje}`
                          }
                          onClick={() => setSha(nodo.sha)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              setSha(nodo.sha)
                            }
                          }}
                        >
                          <title>
                            {nodo.sha.slice(0, 7)} · {nodo.autor || 'Sin cuenta'} · {nodo.mensaje}
                          </title>

                          {(punta || nodo.sha === sha) && (
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r="11"
                              fill="none"
                              stroke={colores[p.carril]}
                              strokeWidth="2"
                            />
                          )}

                          <circle
                            cx={p.x}
                            cy={p.y}
                            r={nodo.sha === sha ? 8 : 6}
                            fill={colores[p.carril]}
                            stroke="white"
                            strokeWidth="2"
                          />

                          {nodo.padres.length > 1 && (
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r="2"
                              fill="white"
                            />
                          )}
                        </g>
                      )
                    })}
                  </svg>
                </div>
              </div>
            )}

            <></>

            {datos.padresFuera > 0 && (
              <small className="text-muted d-block">
                {datos.padresFuera} padres fuera del historial
                consultado. Las lineas discontinuas indican
                historial no cargado.
              </small>
            )}

            {datos.limiteRamas && (
              <small className="text-warning">
                Se alcanzo el limite de 300 ramas consultadas.
              </small>
            )}
          </>
        )}
      </section>

      {seleccionado && (
        <section className="ua-box">
          <div className="ua-heading">
            <div className="uag-person-head">
              <AvatarGitHub
                key={seleccionado.sha}
                src={seleccionado.avatarUrl}
                nombre={seleccionado.autor}
                size={48}
              />
              <div>
                <h3>{seleccionado.mensaje}</h3>
                <small className="text-muted">
                  @{seleccionado.autor || 'Sin cuenta identificada'}
                  {' · '}
                  {formatoFecha(seleccionado.fecha)}
                </small>
              </div>
            </div>

            {seleccionado.url?.startsWith('https://github.com/') && (
              <a
                className="btn btn-outline-primary btn-sm"
                href={seleccionado.url}
                target="_blank"
                rel="noreferrer"
              >
                Ver commit en GitHub
              </a>
            )}
          </div>

          <div className="uag-code">
            {seleccionado.sha}
          </div>

          <div className="uag-detail-grid">
            <div>
              <strong>Ramas relacionadas</strong>
              {seleccionado.ramas.map((r) => (
                <small className="d-block" key={r}>{r}</small>
              ))}
            </div>

            <div>
              <strong>Commits padres</strong>
              {seleccionado.padres.map((p) => (
                <div key={p}>
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0"
                    disabled={!grafo.nodos.has(p)}
                    onClick={() => elegirCommit(p)}
                  >
                    {p.slice(0, 12)}
                  </button>
                  {!grafo.nodos.has(p) && (
                    <small className="text-muted">
                      {' · '}No disponible
                    </small>
                  )}
                </div>
              ))}
            </div>
          </div>

          <strong className="d-block mt-3">
            Cambios relacionados
          </strong>

          {relacionados.map((f) => (
            <small className="d-block" key={f.idSolicitud}>
              {f.identificador} · {f.gitHubRama}
              {f.gitHubShaBase === seleccionado.sha
                ? ' · Commit base registrado'
                : ' · Commit presente en esta rama'}
            </small>
          ))}

          <></>
        </section>
      )}

      {datos && (
        <section className="ua-box">
          <h3>Origen registrado de las ramas</h3>
          <></>

          <div className="table-responsive">
            <table className="table ua-table align-middle">
              <thead>
                <tr>
                  <th>Cambio</th>
                  <th>Rama</th>
                  <th>Rama base</th>
                  <th>Commit base</th>
                  <th>Issue</th>
                  <th>Registro</th>
                </tr>
              </thead>

              <tbody>
                {registros.map((f) => (
                  <tr key={f.idSolicitud}>
                    <td>{f.identificador}</td>
                    <td>
                      {datos.ramasDisponibles.some(
                        (r) => r.nombre === f.gitHubRama
                      ) ? (
                        <a
                          href={`https://github.com/${datos.repositorio}/tree/${encodeURIComponent(f.gitHubRama)}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {f.gitHubRama}
                        </a>
                      ) : (
                        <>
                          {f.gitHubRama}
                          <small className="d-block text-muted">
                            No disponible
                          </small>
                        </>
                      )}
                    </td>
                    <td>{f.gitHubRamaBase}</td>
                    <td>
                      {f.gitHubShaBase ? (
                        <a
                          href={`https://github.com/${datos.repositorio}/commit/${f.gitHubShaBase}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {f.gitHubShaBase.slice(0, 10)}
                        </a>
                      ) : 'No registrado'}
                    </td>
                    <td>
                      {f.gitHubNumeroIssue ? (
                        <a
                          href={`https://github.com/${datos.repositorio}/issues/${f.gitHubNumeroIssue}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          #{f.gitHubNumeroIssue}
                        </a>
                      ) : '—'}
                    </td>
                    <td>{formatoFecha(f.gitHubFechaRama)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!registros.length && (
            <p className="text-muted">
              No existen ramas de cambio registradas.
            </p>
          )}
        </section>
      )}
    </div>
  )
}