import MisImplementacionesGitHub from '../../components/solicitudes/MisImplementacionesGitHub.jsx'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { useAuth } from '../../context/AuthContext.js'
import { apiAutenticada } from '../../services/authService.js'
import { cargarCatalogos } from '../../services/solicitudesPublicasService.js'
import { solicitudesInternasService as api } from '../../services/solicitudesInternasService.js'
import FormularioSolicitudInterna from '../../components/solicitudes/FormularioSolicitudInterna.jsx'
import ImplementacionAsignada from '../../components/solicitudes/ImplementacionAsignada.jsx'

import './PanelSolicitudes.css'
import './PanelExperto.css'

const NUEVA_INICIAL = {
  asunto: '',
  descripcion: '',
  razon: '',
  idSistema: '',
  idPrioridad: '',
  codigoTipoCambio: 'NORMAL',
  empresaArea: '',
  moduloAfectado: '',
  versionSoftware: '',
  afectacionActual: '',
  comentariosAdicionales: '',
  fechaLimite: '',
  tipoMantenimiento: '',
  componentesAfectados: '',
  componentesAsociados: '',
  estadoDeseado: '',
  consecuenciaNoHacer: '',
  idImpacto: '',
  urgencia: '',
  riesgosIniciales: '',
  usuariosAfectados: '',
  costoEstimadoSolicitado: '',
  dependenciasPrevias: '',
  archivosSugeridos: '',
  ramaSugerida: '',
}

const ETAPAS = [
  'Envío',
  'Planificación',
  'Aprobación',
  'Implementación',
  'Revisión',
  'Cierre',
]

const ESTADOS = {
  ENVIADA: { texto: 'Registrada', tono: 'neutral', etapa: 0 },
  EN_COMITE: { texto: 'En comité', tono: 'info', etapa: 1 },
  PENDIENTE_EXPERTO: {
    texto: 'Registro anterior',
    tono: 'neutral',
    etapa: 0,
  },
  PENDIENTE_CLIENTE: {
    texto: 'Pendiente de aclaración',
    tono: 'warning',
    etapa: 1,
  },
  MODIFICACION: {
    texto: 'Requiere modificación',
    tono: 'warning',
    etapa: 2,
  },
  APROBADA: { texto: 'Aprobada', tono: 'success', etapa: 2 },
  RECHAZADA: { texto: 'Rechazada', tono: 'danger', etapa: 2 },
  EN_IMPLEMENTACION: {
    texto: 'En implementación',
    tono: 'info',
    etapa: 3,
  },
  EN_REVISION: { texto: 'En revisión', tono: 'info', etapa: 4 },
  CERRADA: { texto: 'Cerrada', tono: 'success', etapa: 5 },
}

function Icono({ nombre, size = 19 }) {
  const rutas = {
    lista: (
      <>
        <path d="M8 6h13M8 12h13M8 18h13" />
        <path d="M3 6h.01M3 12h.01M3 18h.01" />
      </>
    ),
    agregar: (
      <path d="M12 5v14M5 12h14" />
    ),
    actualizar: (
      <>
        <path d="M20 11a8 8 0 0 0-14-5L4 8" />
        <path d="M4 4v4h4" />
        <path d="M4 13a8 8 0 0 0 14 5l2-2" />
        <path d="M20 20v-4h-4" />
      </>
    ),
    buscar: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    flecha: (
      <>
        <path d="M5 12h14" />
        <path d="m13 6 6 6-6 6" />
      </>
    ),
    volver: (
      <>
        <path d="M19 12H5" />
        <path d="m11 18-6-6 6-6" />
      </>
    ),
    check: (
      <path d="m5 12 4 4L19 6" />
    ),
    cerrar: (
      <path d="M6 6l12 12M18 6 6 18" />
    ),
    salir: (
      <>
        <path d="M10 17l5-5-5-5M15 12H3" />
        <path d="M12 3h6a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-6" />
      </>
    ),
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {rutas[nombre]}
    </svg>
  )
}

function fecha(valor) {
  if (!valor) return '—'

  const dato = new Date(valor)

  return Number.isNaN(dato.getTime())
    ? String(valor)
    : dato.toLocaleDateString('es-EC', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
}

function mostrar(valor) {
  return valor === null || valor === undefined || valor === ''
    ? '—'
    : String(valor)
}

function estadoDe(codigo) {
  return ESTADOS[codigo] || {
    texto: codigo || 'Sin estado',
    tono: 'neutral',
    etapa: 0,
  }
}

function EtiquetaEstado({ codigo }) {
  const estado = estadoDe(codigo)

  return (
    <span className={`ufx-status ufx-status--${estado.tono}`}>
      <span className="ufx-status-dot" />
      {estado.texto}
    </span>
  )
}

function DatoDetalle({ titulo, valor }) {
  if (
    valor === null ||
    valor === undefined ||
    valor === ''
  ) {
    return null
  }

  return (
    <div className="ufx-detail-field">
      <span>{titulo}</span>
      <p>{mostrar(valor)}</p>
    </div>
  )
}

function ProgresoSolicitud({ codigo }) {
  const actual = estadoDe(codigo).etapa

  return (
    <div className="ufx-progress">
      {ETAPAS.map((nombre, indice) => (
        <div
          key={nombre}
          className={[
            'ufx-progress-step',
            indice < actual ? 'is-done' : '',
            indice === actual ? 'is-current' : '',
          ].filter(Boolean).join(' ')}
        >
          <span className="ufx-progress-circle">
            {indice < actual ? (
              <Icono nombre="check" size={15} />
            ) : (
              indice + 1
            )}
          </span>

          <span>{nombre}</span>
        </div>
      ))}
    </div>
  )
}

export default function PanelExperto() {
  const { usuario, logout } = useAuth()
  const navigate = useNavigate()

  const [vista, setVista] = useState('solicitudes')
  const [solicitudes, setSolicitudes] = useState([])
  const [detalle, setDetalle] = useState(null)
  const [catalogos, setCatalogos] = useState({
    sistemas: [],
    prioridades: [],
  })

  const [nueva, setNueva] = useState({ ...NUEVA_INICIAL })
  const [archivos, setArchivos] = useState([])

  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('todas')

  const [ultimoRegistro, setUltimoRegistro] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let activo = true

    Promise.all([
      apiAutenticada('/api/solicitudes-experto'),
      cargarCatalogos(),
    ])
      .then(([lista, opciones]) => {
        if (!activo) return

        setSolicitudes(lista)
        setCatalogos(opciones)
      })
      .catch((e) => {
        if (activo) {
          setError(e.message || 'No se pudieron cargar los datos.')
        }
      })
      .finally(() => {
        if (activo) setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [])

  async function actualizar() {
    if (ocupado) return

    setOcupado(true)
    setError('')
    setMensaje('')

    try {
      const lista = await apiAutenticada('/api/solicitudes-experto')
      setSolicitudes(lista)

      if (vista === 'detalle' && detalle?.solicitud?.id) {
        setDetalle(
          await apiAutenticada(
            `/api/solicitudes-experto/${detalle.solicitud.id}`
          )
        )
      }

      setMensaje('Información actualizada.')
    } catch (e) {
      setError(e.message)
    } finally {
      setOcupado(false)
    }
  }

  function cambiarNueva(evento) {
    const { name, value } = evento.target

    setNueva((actual) => ({
      ...actual,
      [name]: value,
    }))
  }

  function seleccionarArchivos(seleccionados) {
    const nuevos = Array.from(seleccionados || [])
    const permitidos = ['image/png', 'image/jpeg', 'application/pdf']

    if (archivos.length + nuevos.length > 3) {
      setError('Puedes adjuntar hasta tres archivos.')
      return
    }

    if (nuevos.some(
      (archivo) =>
        !permitidos.includes(archivo.type) ||
        archivo.size === 0 ||
        archivo.size > 5 * 1024 * 1024
    )) {
      setError('Solo se permiten PDF, PNG y JPG de hasta 5 MB.')
      return
    }

    setError('')
    setArchivos((actuales) => [...actuales, ...nuevos])
  }

  function quitarArchivo(indice) {
    setArchivos((actuales) =>
      actuales.filter((_, i) => i !== indice)
    )
  }

  async function crear(evento) {
    evento.preventDefault()
    if (ocupado) return

    setOcupado(true)
    setError('')
    setMensaje('')

    let creada = null

    try {
      creada = await api.crear({
        ...nueva,
        asunto: nueva.asunto.trim(),
        descripcion: nueva.descripcion.trim(),
        razon: nueva.razon.trim(),
        idSistema: nueva.idSistema
          ? Number(nueva.idSistema)
          : null,
        idPrioridad: Number(nueva.idPrioridad),
        codigoTipoCambio: nueva.codigoTipoCambio || 'NORMAL',
        tipoMantenimiento: nueva.tipoMantenimiento,
        empresaArea: null,
        moduloAfectado: nueva.moduloAfectado.trim() || null,
        versionSoftware: nueva.versionSoftware.trim() || null,
        afectacionActual: nueva.afectacionActual.trim() || null,
        estadoDeseado: nueva.estadoDeseado.trim() || null,
        consecuenciaNoHacer: nueva.consecuenciaNoHacer.trim() || null,
        comentariosAdicionales: null,
        fechaLimite: nueva.fechaLimite || null,
        componentesAfectados: null,
        componentesAsociados: null,
        idImpacto: null,
        urgencia: null,
        riesgosIniciales: null,
        usuariosAfectados: null,
        costoEstimadoSolicitado: null,
        dependenciasPrevias: null,
        archivosSugeridos: null,
        ramaSugerida: null,
      })

      const fallidos = []

      for (const archivo of archivos) {
        try {
          await api.subirAdjunto(creada.id, archivo)
        } catch {
          fallidos.push(archivo.name)
        }
      }

      setNueva({ ...NUEVA_INICIAL })
      setArchivos([])
      setVista('solicitudes')
      setFiltro('todas')
      setBusqueda('')
      setUltimoRegistro({ id: creada.id })

      if (fallidos.length > 0) {
        setError(
          'La solicitud se guardó, pero faltaron estos archivos: ' +
          fallidos.join(', ')
        )
      }

      try {
        const lista = await apiAutenticada(
          '/api/solicitudes-experto'
        )

        setSolicitudes(lista)
      } catch {
        setError(
          'Solicitud registrada. No se pudo actualizar el listado.'
        )
      }
    } catch (e) {
      setError(
        creada
          ? 'La solicitud ya se registró. ' + e.message
          : e.message || 'No se pudo registrar la solicitud.'
      )
    } finally {
      setOcupado(false)
    }
  }

  async function abrirSolicitud(id) {
    if (ocupado) return

    setOcupado(true)
    setError('')
    setMensaje('')

    try {
      setDetalle(
        await apiAutenticada(`/api/solicitudes-experto/${id}`)
      )
      setVista('detalle')
    } catch (e) {
      setError(e.message)
    } finally {
      setOcupado(false)
    }
  }

  function irASolicitudes() {
    setError('')
    setMensaje('')
    setVista('solicitudes')
  }

  function irANueva() {
    setError('')
    setMensaje('')
    setVista('nueva')
  }

  function cerrarSesion() {
    logout()
    navigate('/login', { replace: true })
  }

  const enComite = solicitudes.filter(
    (s) => s.estadoCodigo === 'EN_COMITE'
  ).length

  const aprobadas = solicitudes.filter(
    (s) => [
      'APROBADA',
      'EN_IMPLEMENTACION',
      'EN_REVISION',
      'CERRADA',
    ].includes(s.estadoCodigo)
  ).length

  const total = solicitudes.filter((s) => s.esPropia).length
  const asignadas = solicitudes.filter((s) => s.esAsignada).length

  const listaFiltrada = solicitudes.filter((s) => {
    const texto = [
      s.asunto,
      s.identificador,
      s.moduloAfectado,
      s.sistema,
    ].join(' ').toLowerCase()

    if (!texto.includes(busqueda.trim().toLowerCase())) {
      return false
    }

    if (filtro === 'asignadas') {
      return Boolean(s.esAsignada)
    }

    if (filtro === 'propias') {
      return Boolean(s.esPropia)
    }

    if (filtro === 'comite') {
      return s.estadoCodigo === 'EN_COMITE'
    }

    if (filtro === 'aprobadas') {
      return [
        'APROBADA',
        'EN_IMPLEMENTACION',
        'EN_REVISION',
      ].includes(s.estadoCodigo)
    }

    if (filtro === 'finalizadas') {
      return ['CERRADA', 'RECHAZADA'].includes(s.estadoCodigo)
    }

    return true
  })

  const referenciaRegistro = ultimoRegistro
    ? solicitudes.find(
        (s) => Number(s.id) === Number(ultimoRegistro.id)
      )?.identificador || `Solicitud N.º ${ultimoRegistro.id}`
    : ''

  const solicitudActual = detalle?.solicitud

  return (
    <main className="uf-panel ufx-experto">
      <aside className="uf-sidebar ufx-sidebar">
        <div className="uf-logo">
          <strong>UF</strong>
          <span>UtaFlow</span>
        </div>

        <div className="uf-role">
          GESTIÓN DE CAMBIOS · EXPERTO
        </div>

        <nav className="ufx-sidebar-nav" aria-label="Menú del experto">
          <button
            type="button"
            className={
              `ufx-nav-button ${
                vista === 'solicitudes' || vista === 'detalle'
                  ? 'is-active'
                  : ''
              }`
            }
            onClick={irASolicitudes}
          >
            <Icono nombre="lista" />
            Mis solicitudes
          </button>

          <button
            type="button"
            className={
              `ufx-nav-button ${vista === 'nueva' ? 'is-active' : ''}`
            }
            onClick={irANueva}
          >
            <Icono nombre="agregar" />
            Nueva solicitud
          </button>
                  <button
            type="button"
            className={`ufx-nav-button ${
              vista === 'mis-implementaciones'
                ? 'is-active'
                : ''
            }`}
            onClick={() => {
              setError('')
              setMensaje('')
              setVista('mis-implementaciones')
            }}
          >
            <Icono nombre="lista" />
            Mis implementaciones
          </button>

</nav>

        <div className="uf-sidebar-footer">
          <small>{usuario?.nombre || 'Experto'}</small>
          <span>EXPERTO</span>

          <button type="button" onClick={cerrarSesion}>
            <Icono nombre="salir" size={16} />
            Cerrar sesión
          </button>
        </div>
      </aside>

      <section className="uf-content ufx-content">
        <header className="uf-topbar ufx-header">
          <div>
            <span className="uf-kicker">UTAFLOW · SOLICITUDES</span>

            <h1>
              {vista === 'mis-implementaciones' ? 'Mis implementaciones' : vista === 'solicitudes'
                ? 'Mis solicitudes técnicas'
                : vista === 'nueva'
                  ? 'Nueva solicitud técnica'
                  : 'Detalle de solicitud'}
            </h1>

            <p>
              {vista === 'mis-implementaciones' ? 'Consulta tus cambios asignados y recursos GitHub.' : vista === 'solicitudes'
                ? 'Consulta y gestiona tus propuestas.'
                : vista === 'nueva'
                  ? 'Registra una nueva propuesta de cambio.'
                  : 'Consulta el estado de tu propuesta.'}
            </p>
          </div>

          <div className="ufx-header-actions">
            {vista !== 'nueva' && (
              <button
                type="button"
                className="ufx-button ufx-button-light"
                onClick={actualizar}
                disabled={ocupado}
              >
                <Icono nombre="actualizar" size={17} />
                Actualizar
              </button>
            )}

            {vista !== 'nueva' && (
              <button
                type="button"
                className="ufx-button ufx-button-primary"
                onClick={irANueva}
              >
                <Icono nombre="agregar" size={18} />
                Nueva solicitud
              </button>
            )}
          </div>
        </header>

        {vista === 'mis-implementaciones' && (
          <MisImplementacionesGitHub
            onAbrir={abrirSolicitud}
          />
        )}


        {error && (
          <div className="ufx-feedback ufx-feedback-error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError('')}
              aria-label="Cerrar mensaje"
            >
              <Icono nombre="cerrar" size={16} />
            </button>
          </div>
        )}

        {mensaje && (
          <div className="ufx-feedback ufx-feedback-info" role="status">
            <Icono nombre="check" size={18} />
            <span>{mensaje}</span>
          </div>
        )}

        {cargando && (
          <div className="ufx-card ufx-loading" role="status">
            Cargando solicitudes…
          </div>
        )}

        {!cargando && vista === 'solicitudes' && (
          <div className="ufx-body">
            {/* CONFIRMACION DESPUES DE REGISTRAR */}

            {ultimoRegistro && (
              <div className="ufx-success" role="status">
                <span className="ufx-success-icon">
                  <Icono nombre="check" size={23} />
                </span>

                <div className="ufx-success-body">
                  <span className="ufx-success-overline">
                    SOLICITUD REGISTRADA
                  </span>

                  <h2>Tu solicitud se guardó correctamente</h2>

                  <p>
                    <strong>{referenciaRegistro}</strong>
                    {' · '}Enviada al comité de cambios.
                  </p>

                  <div className="ufx-success-actions">
                    <button
                      type="button"
                      className="ufx-button ufx-button-primary"
                      onClick={() =>
                        abrirSolicitud(ultimoRegistro.id)
                      }
                      disabled={ocupado}
                    >
                      Ver solicitud
                      <Icono nombre="flecha" size={17} />
                    </button>

                    <button
                      type="button"
                      className="ufx-button ufx-button-light"
                      onClick={() => setUltimoRegistro(null)}
                    >
                      Entendido
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className="ufx-success-close"
                  onClick={() => setUltimoRegistro(null)}
                  aria-label="Cerrar confirmación"
                >
                  <Icono nombre="cerrar" size={18} />
                </button>
              </div>
            )}

            {/* RESUMEN */}

            <div className="ufx-metrics">
              <div className="ufx-metric">
                <span>Mis solicitudes</span>
                <strong>{total}</strong>
                <small>Propuestas registradas</small>
              </div>

              <div className="ufx-metric">
                <span>Asignadas a mí</span>
                <strong>{asignadas}</strong>
                <small>Implementaciones bajo mi responsabilidad</small>
              </div>

              <div className="ufx-metric">
                <span>En comité</span>
                <strong>{enComite}</strong>
                <small>Pendientes de decisión</small>
              </div>

              <div className="ufx-metric">
                <span>Aprobadas</span>
                <strong>{aprobadas}</strong>
                <small>Incluye cambios en ejecución</small>
              </div>
            </div>

            {/* LISTADO */}

            <section className="ufx-card">
              <div className="ufx-card-heading">
                <div>
                  <h2>Solicitudes y asignaciones</h2>
                  <p>Propuestas propias y cambios que te asignó el comité.</p>
                </div>

                <span className="ufx-total">
                  {listaFiltrada.length} resultados
                </span>
              </div>

              <div className="ufx-toolbar">
                <label className="ufx-search">
                  <Icono nombre="buscar" size={19} />

                  <input
                    type="search"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar por nombre o código"
                    aria-label="Buscar solicitudes"
                  />
                </label>

                <div className="ufx-filters" aria-label="Filtrar estados">
                  {[
                    ['todas', 'Todas'],
                    ['propias', 'Mis propuestas'],
                    ['asignadas', 'Asignadas a mí'],
                    ['comite', 'En comité'],
                    ['aprobadas', 'Aprobadas'],
                    ['finalizadas', 'Finalizadas'],
                  ].map(([clave, texto]) => (
                    <button
                      key={clave}
                      type="button"
                      className={filtro === clave ? 'is-active' : ''}
                      onClick={() => setFiltro(clave)}
                      aria-pressed={filtro === clave}
                    >
                      {texto}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ufx-request-list">
                {listaFiltrada.map((s) => (
                  <article className="ufx-request" key={s.id}>
                    <div className="ufx-request-info">
                      <span className="ufx-request-code">
                        {s.identificador || `Solicitud N.º ${s.id}`}
                      </span>

                      <h3>{s.asunto}</h3>
                      {s.esAsignada && (
                        <span className="ufx-request-code">
                          Responsable de implementación
                        </span>
                      )}

                      <div className="ufx-request-meta">
                        <span>{mostrar(s.moduloAfectado)}</span>
                        <span>{fecha(s.fechaEnvio)}</span>
                      </div>
                    </div>

                    <div className="ufx-request-end">
                      <EtiquetaEstado codigo={s.estadoCodigo} />

                      <button
                        type="button"
                        className="ufx-open"
                        onClick={() => abrirSolicitud(s.id)}
                        disabled={ocupado}
                      >
                        Ver detalle
                        <Icono nombre="flecha" size={17} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {listaFiltrada.length === 0 && (
                <div className="ufx-empty">
                  <div className="ufx-empty-icon">
                    <Icono nombre="lista" size={27} />
                  </div>

                  <h3>
                    {total === 0
                      ? 'Todavía no tienes solicitudes propias'
                      : 'No encontramos resultados'}
                  </h3>

                  <p>
                    {total === 0
                      ? 'Registra tu primera propuesta técnica.'
                      : 'Prueba con otra búsqueda o estado.'}
                  </p>

                  {total === 0 ? (
                    <button
                      type="button"
                      className="ufx-button ufx-button-primary"
                      onClick={irANueva}
                    >
                      Nueva solicitud
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ufx-button ufx-button-light"
                      onClick={() => {
                        setBusqueda('')
                        setFiltro('todas')
                      }}
                    >
                      Limpiar filtros
                    </button>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* FORMULARIO */}

        {!cargando && vista === 'nueva' && (
          <div className="ufx-body">
            <button
              type="button"
              className="ufx-back"
              onClick={irASolicitudes}
            >
              <Icono nombre="volver" size={17} />
              Mis solicitudes
            </button>

            <FormularioSolicitudInterna
              datos={nueva}
              catalogos={catalogos}
              usuario={usuario}
              experto
              ocupado={ocupado}
              archivos={archivos}
              onChange={cambiarNueva}
              onSeleccionarArchivos={seleccionarArchivos}
              onQuitarArchivo={quitarArchivo}
              onSubmit={crear}
            />
          </div>
        )}

        {/* DETALLE */}

        {!cargando && vista === 'detalle' && solicitudActual && (
          <div className="ufx-body">
            <button
              type="button"
              className="ufx-back"
              onClick={irASolicitudes}
            >
              <Icono nombre="volver" size={17} />
              Mis solicitudes
            </button>

            <section className="ufx-card">
              <div className="ufx-detail-header">
                <div>
                  <span className="ufx-request-code">
                    {solicitudActual.identificador ||
                      `Solicitud N.º ${solicitudActual.id}`}
                  </span>

                  <h2>{solicitudActual.asunto}</h2>
                  <p>Registrada el {fecha(solicitudActual.fechaEnvio)}</p>
                </div>

                <EtiquetaEstado codigo={solicitudActual.estadoCodigo} />
              </div>

              <div className="ufx-detail-progress">
                <h3>Seguimiento del cambio</h3>

                <ProgresoSolicitud
                  codigo={solicitudActual.estadoCodigo}
                />
              </div>

              <div className="ufx-detail-grid">
                <DatoDetalle
                  titulo="Sistema"
                  valor={solicitudActual.sistema}
                />
                <DatoDetalle
                  titulo="Módulo"
                  valor={solicitudActual.moduloAfectado}
                />
                <DatoDetalle
                  titulo="Prioridad"
                  valor={solicitudActual.prioridad}
                />
                <DatoDetalle
                  titulo="Tipo de mantenimiento"
                  valor={solicitudActual.tipoMantenimiento}
                />
                <DatoDetalle
                  titulo="Tipo de cambio"
                  valor={solicitudActual.tipoCambio}
                />
              </div>

              <div className="ufx-detail-content">
                <DatoDetalle
                  titulo="Descripción"
                  valor={solicitudActual.descripcion}
                />
                <DatoDetalle
                  titulo="Justificación"
                  valor={solicitudActual.razon}
                />
                <DatoDetalle
                  titulo="Situación actual"
                  valor={solicitudActual.afectacionActual}
                />
                <DatoDetalle
                  titulo="Estado deseado"
                  valor={solicitudActual.estadoDeseado}
                />
              </div>
            </section>

            {['APROBADA', 'EN_IMPLEMENTACION', 'EN_REVISION', 'CERRADA'].includes(
              solicitudActual.estadoCodigo
            ) && (
              <ImplementacionAsignada
                key={solicitudActual.id}
                idSolicitud={solicitudActual.id}
                estado={solicitudActual.estadoCodigo}
                versionPrevista={detalle?.decisionComite?.versionPrevista || ''}
                onActualizado={async () => {
                  const id = solicitudActual.id
                  const [lista, datosActualizados] = await Promise.all([
                    apiAutenticada('/api/solicitudes-experto'),
                    apiAutenticada(`/api/solicitudes-experto/${id}`),
                  ])
                  setSolicitudes(lista)
                  setDetalle(datosActualizados)
                }}
              />
            )}
          </div>
        )}
      </section>
    </main>
  )
}

