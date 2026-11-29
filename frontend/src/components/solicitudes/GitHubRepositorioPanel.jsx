import { useEffect, useState } from 'react'
import { apiAutenticada } from '../../services/authService.js'
import { AvatarGitHub } from './AuditoriaUI.jsx'

import './GitHubRepositorioPanel.css'

const TAMANO = 8

const ESTADOS = {
  open: 'Abierto',
  closed: 'Cerrado',
  merged: 'Fusionado',
}

function fecha(valor) {
  return valor
    ? new Date(valor).toLocaleString('es-EC')
    : 'Sin fecha'
}

function EnlaceGitHub({ url, children }) {
  if (!url || !url.startsWith('https://github.com/')) {
    return null
  }

  return (
    <a
      className="ug-link"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children} ↗
    </a>
  )
}

function Indicador({ numero, nombre, icono, activo, onClick }) {
  return (
    <button
      type="button"
      className={`ug-metric ${activo ? 'ug-active' : ''}`}
      onClick={onClick}
    >
      <span className="ug-metric-icon">{icono}</span>

      <span className="ug-metric-value">{numero}</span>
      <span className="ug-metric-label">{nombre}</span>
    </button>
  )
}

export default function GitHubRepositorioPanel({
  solicitudes = [],
}) {
  const [repo, setRepo] = useState(null)
  const [equipo, setEquipo] = useState(null)
  const [errorRepo, setErrorRepo] = useState('')
  const [errorEquipo, setErrorEquipo] = useState('')
  const [cargando, setCargando] = useState(true)

  const [vista, setVista] = useState('ramas')
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [pagina, setPagina] = useState(1)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let activo = true

    const cargarRepositorio = apiAutenticada(
      '/api/github/repositorio'
    ).then(
      (datos) => {
        if (!activo) return
        setRepo(datos)
        setErrorRepo('')
      },
      (error) => {
        if (!activo) return
        setRepo(null)
        setErrorRepo(error.message)
      }
    )

    const cargarEquipo = apiAutenticada(
      '/api/github/asignaciones/opciones'
    ).then(
      (datos) => {
        if (!activo) return
        setEquipo(datos)
        setErrorEquipo(datos.errorGitHub || '')
      },
      (error) => {
        if (!activo) return
        setEquipo(null)
        setErrorEquipo(error.message)
      }
    )

    Promise.allSettled([
      cargarRepositorio,
      cargarEquipo,
    ]).then(() => {
      if (activo) setCargando(false)
    })

    return () => {
      activo = false
    }
  }, [revision])

  const ramas = repo?.ramas || []
  const issues = repo?.issues || []
  const pullRequests = repo?.pullRequests || []
  const commits = repo?.commits || []
  const colaboradores = equipo?.colaboradores || []
  const cuentas = equipo?.cuentas || []
  const desarrolladores = equipo?.desarrolladores || []

  const datos = {
    ramas,
    issues,
    pullRequests,
    commits,
    colaboradores,
  }

  const pestañas = [
    ['ramas', 'Ramas'],
    ['issues', 'Issues'],
    ['pullRequests', 'Pull requests'],
    ['commits', 'Commits'],
    ['colaboradores', 'Equipo'],
  ]

  const consulta = busqueda.trim().toLowerCase()

  const personas = new Map(
    colaboradores.map((persona) => [
      persona.login.toLowerCase(),
      persona,
    ])
  )

  const asignables = new Set(cuentas.map((cuenta) => cuenta.id))

  function cambiarVista(valor) {
    setVista(valor)
    setBusqueda('')
    setFiltro('todos')
    setPagina(1)
  }

  function actualizar() {
    setCargando(true)
    setRevision((valor) => valor + 1)
  }

  const filtrados = datos[vista].filter((elemento) => {
    const usuario = desarrolladores.find(
      (u) => String(u.gitHubId) === String(elemento.id)
    )

    const texto = [
      elemento.nombre,
      elemento.titulo,
      elemento.mensaje,
      elemento.autor,
      elemento.nombreAutor,
      elemento.login,
      elemento.sha,
      elemento.numero,
      usuario?.nombre,
    ].filter(Boolean).join(' ').toLowerCase()

    if (!texto.includes(consulta)) return false

    if (filtro === 'todos') return true

    if (vista === 'ramas') {
      return filtro === 'protegidas'
        ? elemento.protegida
        : !elemento.protegida
    }

    if (vista === 'colaboradores') {
      return filtro === 'vinculados'
        ? Boolean(usuario)
        : !usuario
    }

    return elemento.estado === filtro
  })

  const paginas = Math.max(
    1,
    Math.ceil(filtrados.length / TAMANO)
  )

  const actual = Math.min(pagina, paginas)

  const visibles = filtrados.slice(
    (actual - 1) * TAMANO,
    actual * TAMANO
  )

  function renderElemento(elemento) {
    if (vista === 'ramas') {
      return (
        <article className="ug-item" key={elemento.nombre}>
          <span className="ug-item-icon">⑂</span>

          <div className="ug-item-body">
            <strong>{elemento.nombre}</strong>

            <div className="ug-meta">
              {elemento.sha?.slice(0, 9) || 'Sin SHA'}
            </div>

            <div className="ug-badges">
              {elemento.nombre === repo?.ramaBase && (
                <span className="ug-tag ug-blue">
                  Integración
                </span>
              )}

              {elemento.nombre === repo?.ramaPrincipal && (
                <span className="ug-tag ug-green">
                  Principal
                </span>
              )}

              {elemento.protegida && (
                <span className="ug-tag ug-amber">
                  Protegida
                </span>
              )}
            </div>
          </div>

          <EnlaceGitHub
            url={`${repo.url}/tree/${encodeURIComponent(elemento.nombre)}`}
          >
            Ver rama
          </EnlaceGitHub>
        </article>
      )
    }

    if (vista === 'colaboradores') {
      const vinculo = desarrolladores.find(
        (u) => String(u.gitHubId) === String(elemento.id)
      )

      const cantidad = solicitudes.filter(
        (s) => s.loginGitHub?.toLowerCase() ===
          elemento.login.toLowerCase()
      ).length

      return (
        <article className="ug-person" key={elemento.id}>
          <div className="ug-person-header">
            <AvatarGitHub
              src={elemento.avatarUrl}
              nombre={elemento.login}
              size={58}
            />

            <div className="ug-item-body">
              <strong>{vinculo?.nombre || elemento.login}</strong>

              <div className="ug-meta">
                @{elemento.login}
              </div>
            </div>
          </div>

          <div className="ug-badges">
            <span className="ug-tag ug-blue">
              {elemento.permiso || 'Colaborador'}
            </span>

            <span className={`ug-tag ${
              asignables.has(elemento.id)
                ? 'ug-green'
                : 'ug-gray'
            }`}>
              {asignables.has(elemento.id)
                ? 'Asignable'
                : 'No disponible para asignación'}
            </span>
          </div>

          <div className="ug-person-detail">
            <small>Cuenta UTAFLOW</small>

            <strong>
              {vinculo ? vinculo.rol : 'Sin vincular'}
            </strong>

            <span className={`ug-tag ${
              vinculo?.fechaVerificacion
                ? 'ug-green'
                : 'ug-amber'
            }`}>
              {vinculo?.fechaVerificacion
                ? 'Identidad verificada'
                : vinculo
                  ? 'Vinculación administrativa'
                  : 'Pendiente de vinculación'}
            </span>
          </div>

          <div className="ug-person-footer">
            <span>
              <strong>{cantidad}</strong>
              {' '}asignaciones visibles
            </span>

            <EnlaceGitHub url={elemento.url}>
              Ver perfil
            </EnlaceGitHub>
          </div>
        </article>
      )
    }

    const autor = elemento.autor ||
      elemento.nombreAutor ||
      'Autor no vinculado'

    const perfil = personas.get(autor.toLowerCase())

    const tono = elemento.estado === 'merged'
      ? 'ug-purple'
      : elemento.estado === 'open'
        ? 'ug-green'
        : 'ug-gray'

    return (
      <article
        className="ug-item"
        key={elemento.sha || elemento.numero}
      >
        <AvatarGitHub
          src={perfil?.avatarUrl}
          nombre={autor}
          size={42}
        />

        <div className="ug-item-body">
          <div className="ug-badges">
            {elemento.estado && (
              <span className={`ug-tag ${tono}`}>
                {ESTADOS[elemento.estado] || elemento.estado}
              </span>
            )}

            <span className="ug-code">
              {elemento.numero
                ? `#${elemento.numero}`
                : elemento.sha?.slice(0, 8)}
            </span>
          </div>

          <strong className="ug-item-title">
            {elemento.titulo || elemento.mensaje}
          </strong>

          <div className="ug-meta">
            {autor} · {fecha(elemento.actualizado || elemento.fecha)}
          </div>
        </div>

        <EnlaceGitHub url={elemento.url}>
          Ver detalle
        </EnlaceGitHub>
      </article>
    )
  }

  return (
    <section className="ug-panel">
      <div className="ug-hero">
        <div className="ug-hero-content">
          <span className="ug-eyebrow">
            CONTROL DE CONFIGURACIÓN
          </span>

          <div className="ug-hero-title">
            <span className="ug-repo-icon">⌘</span>

            <div>
              <h3>
                {repo?.repositorio || 'Repositorio de desarrollo'}
              </h3>

              <p>Actividad, colaboradores y evidencias de GitHub</p>
            </div>
          </div>

          <div className="ug-badges">
            <span className={`ug-tag ${
              repo?.conectado ? 'ug-green' : 'ug-gray'
            }`}>
              {repo?.conectado
                ? '● Conectado'
                : cargando
                  ? 'Consultando...'
                  : 'Sin conexión'}
            </span>

            {repo && (
              <>
                <span className="ug-tag ug-gray">
                  {repo.privado ? 'Privado' : 'Público'}
                </span>

                <span className="ug-tag ug-gray">
                  Base: {repo.ramaBase}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="ug-hero-actions">
          <EnlaceGitHub url={repo?.url}>
            Abrir repositorio
          </EnlaceGitHub>

          <button
            type="button"
            className="ug-refresh"
            disabled={cargando}
            onClick={actualizar}
          >
            {cargando ? 'Consultando...' : '↻ Actualizar'}
          </button>
        </div>
      </div>

      {errorRepo && (
        <div className="ug-warning" role="alert">
          No se pudo cargar el repositorio: {errorRepo}
        </div>
      )}

      <div className="ug-metrics">
        {[
          ['ramas', ramas.length, 'Ramas consultadas', '⑂'],
          ['issues', issues.length, 'Issues consultados', '◎'],
          ['pullRequests', pullRequests.length, 'Pull requests', '⇄'],
          ['commits', commits.length, 'Commits recientes', '◈'],
          [
            'colaboradores',
            equipo?.colaboradores ? colaboradores.length : '—',
            'Colaboradores',
            '♙',
          ],
        ].map(([clave, numero, nombre, icono]) => (
          <Indicador
            key={clave}
            numero={
              clave !== 'colaboradores' && !repo
                ? '—'
                : numero
            }
            nombre={nombre}
            icono={icono}
            activo={vista === clave}
            onClick={() => cambiarVista(clave)}
          />
        ))}
      </div>

      <div className="ug-workspace">
        <div className="ug-section-header">
          <div>
            <h3>Actividad del proyecto</h3>
            <p>
              Explora los registros sincronizados desde GitHub.
            </p>
          </div>

          {repo && (
            <span className="ug-updated">
              Consulta: {fecha(repo.consultado)}
            </span>
          )}
        </div>

        <div className="ug-tabs" aria-label="Actividad GitHub">
          {pestañas.map(([clave, nombre]) => (
            <button
              key={clave}
              type="button"
              className={vista === clave ? 'active' : ''}
              aria-pressed={vista === clave}
              onClick={() => cambiarVista(clave)}
            >
              {nombre}

              <span>
                {clave === 'colaboradores' &&
                !equipo?.colaboradores
                  ? '—'
                  : datos[clave].length}
              </span>
            </button>
          ))}
        </div>

        <div className="ug-toolbar">
          <label className="ug-search">
            <span>Buscar</span>

            <input
              type="search"
              placeholder="Nombre, usuario o identificador..."
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value)
                setPagina(1)
              }}
            />
          </label>

          {vista !== 'commits' && (
            <label className="ug-filter">
              <span>
                {vista === 'colaboradores'
                  ? 'Vinculación'
                  : 'Estado'}
              </span>

              <select
                value={filtro}
                onChange={(e) => {
                  setFiltro(e.target.value)
                  setPagina(1)
                }}
              >
                <option value="todos">Todos</option>

                {vista === 'ramas' ? (
                  <>
                    <option value="protegidas">Protegidas</option>
                    <option value="normales">No protegidas</option>
                  </>
                ) : vista === 'colaboradores' ? (
                  <>
                    <option value="vinculados">Vinculados</option>
                    <option value="sin-vincular">Sin vincular</option>
                  </>
                ) : (
                  <>
                    <option value="open">Abiertos</option>
                    <option value="closed">Cerrados</option>
                    {vista === 'pullRequests' && (
                      <option value="merged">Fusionados</option>
                    )}
                  </>
                )}
              </select>
            </label>
          )}
        </div>

        {vista === 'colaboradores' && (
          <div className="ug-team-summary">
            <span>
              <strong>
                {errorEquipo ? '—' : cuentas.length}
              </strong>
              {' '}cuentas asignables
            </span>

            <span>
              <strong>
                {desarrolladores.filter((u) => u.gitHubId).length}
              </strong>
              {' '}usuarios vinculados
            </span>
          </div>
        )}

        {vista === 'colaboradores' && errorEquipo && (
          <div className="ug-warning" role="alert">
            <strong>Consulta del equipo incompleta.</strong>

            <p>{errorEquipo}</p>

            <p>
              La actividad del repositorio permanece disponible.
            </p>
          </div>
        )}

        {cargando && (
          <div className="ug-empty">
            Sincronizando información con GitHub...
          </div>
        )}

        {!cargando && (
          <>
            <div className={
              vista === 'colaboradores'
                ? 'ug-people'
                : 'ug-list'
            }>
              {visibles.map(renderElemento)}
            </div>

            {!visibles.length && (
              <div className="ug-empty">
                <span className="ug-empty-icon">⌕</span>

                <strong>
                  {vista === 'colaboradores' && errorEquipo
                    ? 'Consulta no disponible'
                    : errorRepo && vista !== 'colaboradores'
                      ? 'Repositorio no disponible'
                      : 'No hay registros para mostrar'}
                </strong>

                <p>
                  Revisa los filtros o actualiza la información.
                </p>
              </div>
            )}

            <div className="ug-pagination">
              <span>
                {filtrados.length
                  ? `${(actual - 1) * TAMANO + 1}–${Math.min(
                    actual * TAMANO,
                    filtrados.length
                  )} de ${filtrados.length}`
                  : 'Sin resultados'}
              </span>

              <div>
                <button
                  type="button"
                  disabled={actual === 1}
                  onClick={() => setPagina(actual - 1)}
                >
                  ‹
                </button>

                <span>{actual} / {paginas}</span>

                <button
                  type="button"
                  disabled={actual === paginas}
                  onClick={() => setPagina(actual + 1)}
                >
                  ›
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <></>
    </section>
  )
}