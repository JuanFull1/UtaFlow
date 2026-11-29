import ReporteEstado from '../../components/solicitudes/ReporteEstado.jsx'
import MisImplementacionesGitHub from '../../components/solicitudes/MisImplementacionesGitHub.jsx'

import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { useAuth } from '../../context/AuthContext.js'
import { cargarCatalogos } from '../../services/solicitudesPublicasService.js'
import { solicitudesInternasService as api } from '../../services/solicitudesInternasService.js'
import { descargarAdjuntoAutenticado } from '../../services/authService.js'

import TableroEtapas from '../../components/solicitudes/TableroEtapas.jsx'
import VistaAdjuntos from '../../components/solicitudes/VistaAdjuntos.jsx'
import FormularioSolicitudInterna from '../../components/solicitudes/FormularioSolicitudInterna.jsx'
import VotacionConPlanificacion from '../../components/solicitudes/VotacionConPlanificacion.jsx'
import AprobacionComite from '../../components/solicitudes/AprobacionComite.jsx'
import CorreccionComite from '../../components/solicitudes/CorreccionComite.jsx'
import PlanificacionComite from '../../components/solicitudes/PlanificacionComite.jsx'
import EtapasFinalesComite from '../../components/solicitudes/EtapasFinalesComite.jsx'
import ResumenSolicitudAmpliada from '../../components/solicitudes/ResumenSolicitudAmpliada.jsx'

import './PanelSolicitudes.css'
import './FlujoComite.css'
import './BandejaComite.css'
import './EstilosEtapasComite.css'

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
  estadoDeseado: '',
  consecuenciaNoHacer: '',
  idImpacto: '',
  urgencia: '',
  riesgosIniciales: '',
  costoEstimadoSolicitado: '',
  dependenciasPrevias: '',
  archivosSugeridos: '',
  ramaSugerida: '',
}

const ETAPAS_COMITE = [
  'ENVÍO',
  'PLANIFICACIÓN',
  'APROBACIÓN',
  'IMPLEMENTACIÓN',
  'REVISIÓN',
  'CIERRE',
]

const DECISION_INICIAL = {
  justificacion: '',
  condiciones: '',
  versionPrevista: '',
}

const FILTROS_BANDEJA = [
  {
    id: 'pendientes',
    titulo: 'Requieren atención',
    estados: ['ENVIADA', 'EN_COMITE', 'EN_REVISION'],
  },
  {
    id: 'por-decidir',
    titulo: 'Por decidir',
    estados: ['ENVIADA', 'EN_COMITE'],
  },
  {
    id: 'implementacion',
    titulo: 'Implementación',
    estados: ['APROBADA', 'EN_IMPLEMENTACION'],
  },
  {
    id: 'por-revisar',
    titulo: 'Por revisar',
    estados: ['EN_REVISION'],
  },
  {
    id: 'correcciones',
    titulo: 'Correcciones',
    estados: ['MODIFICACION', 'PENDIENTE_CLIENTE', 'PENDIENTE_EXPERTO'],
  },
  {
    id: 'finalizadas',
    titulo: 'Finalizadas',
    estados: ['CERRADA', 'RECHAZADA'],
  },
  {
    id: 'todas',
    titulo: 'Todas',
    estados: null,
  },
]

function perteneceAFiltro(solicitud, filtro) {
  if (!filtro?.estados) return true
  return filtro.estados.includes(solicitud.estadoCodigo)
}

function ordenarBandeja(a, b) {
  const urgente = (s) => s.tipoCambio === 'EMERGENCIA' ? 1 : 0
  const fechaRegistro = (s) => {
    const valor = Date.parse(s.fechaEnvio || s.fechaRegistro || '')
    return Number.isNaN(valor) ? 0 : valor
  }

  return urgente(b) - urgente(a) ||
    fechaRegistro(b) - fechaRegistro(a) ||
    Number(b.id || 0) - Number(a.id || 0)
}

// El tablero lleva a la etapa en la que hay una acción o un resultado.
// La navegación manual sigue habilitada para consultar el historial.
function etapaSugerida(detalle) {
  const estado = detalle?.solicitud?.estadoCodigo

  switch (estado) {
    case 'EN_COMITE':
      return (detalle?.votos || []).length > 0
        ? 'APROBACIÓN'
        : 'PLANIFICACIÓN'
    case 'APROBADA':
    case 'EN_IMPLEMENTACION':
      return 'IMPLEMENTACIÓN'
    case 'EN_REVISION':
      return 'REVISIÓN'
    case 'CERRADA':
      return 'CIERRE'
    case 'RECHAZADA':
    case 'MODIFICACION':
      return 'APROBACIÓN'
    default:
      return 'ENVÍO'
  }
}

function nombreEstado(codigo, original) {
  const etiquetas = {
    ENVIADA: 'Solicitud recibida',
    EN_COMITE: 'En decisión del comité',
    APROBADA: 'Aprobada',
    EN_IMPLEMENTACION: 'En implementación',
    EN_REVISION: 'En revisión de implementación',
    CERRADA: 'Cerrada',
    RECHAZADA: 'Rechazada',
    MODIFICACION: 'Modificaciones solicitadas',
    PENDIENTE_CLIENTE: 'Pendiente de aclaración',
    PENDIENTE_EXPERTO: 'Pendiente (registro anterior)',
  }

  return etiquetas[codigo] || original || 'Sin estado'
}

function fecha(valor) {
  if (!valor) return '—'

  const dato = new Date(valor)

  return Number.isNaN(dato.getTime())
    ? String(valor)
    : dato.toLocaleString('es-EC')
}

function mostrar(valor) {
  return valor === null ||
    valor === undefined ||
    valor === ''
    ? '—'
    : String(valor)
}

function Dato({ titulo, valor }) {
  if (
    valor === null ||
    valor === undefined ||
    valor === ''
  ) {
    return null
  }

  return (
    <div className="uf-analysis-row">
      <b>{titulo}</b>
      <p className="uf-pre">{mostrar(valor)}</p>
    </div>
  )
}

export default function AuthenticatedComite() {
  const { usuario, logout } = useAuth()
  const navigate = useNavigate()

  const [vista, setVista] = useState('resumen')
  const [etapa, setEtapa] = useState('ENVÍO')
  const [filtro, setFiltro] = useState('pendientes')
  const [busquedaBandeja, setBusquedaBandeja] = useState('')

  const [solicitudes, setSolicitudes] = useState([])
  const [detalle, setDetalle] = useState(null)

  const [catalogos, setCatalogos] = useState({
    sistemas: [],
    prioridades: [],
  })

  const [nueva, setNueva] = useState({
    ...NUEVA_INICIAL,
  })

  const [archivosNuevos, setArchivosNuevos] = useState([])

  const [voto, setVoto] = useState('APROBAR')
  const [comentarioVoto, setComentarioVoto] = useState('')

  const [decision, setDecision] = useState({
    ...DECISION_INICIAL,
  })

  const [cargando, setCargando] = useState(true)
  const [ocupado, setOcupado] = useState(false)

  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')

  // =====================================================
  // CARGA INICIAL
  // =====================================================

  useEffect(() => {
    let activo = true

    Promise.all([
      api.listar(),
      cargarCatalogos(),
    ])
      .then(([lista, opciones]) => {
        if (!activo) return

        setSolicitudes(lista)
        setCatalogos(opciones)
      })
      .catch((e) => {
        if (activo) setError(e.message)
      })
      .finally(() => {
        if (activo) setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [])

  async function refrescar() {
    const lista = await api.listar()

    setSolicitudes(lista)

    if (detalle?.solicitud?.id) {
      setDetalle(
        await api.detalle(detalle.solicitud.id)
      )
    }
  }

  async function actualizar() {
    if (ocupado) return

    setOcupado(true)
    setError('')
    setMensaje('')

    try {
      await refrescar()
      setMensaje('Información actualizada.')
    } catch (e) {
      setError(e.message)
    } finally {
      setOcupado(false)
    }
  }

  // =====================================================
  // OPERACIONES DEL COMITE
  // =====================================================

  async function ejecutar(accion, confirmacion) {
    if (ocupado) return false

    setOcupado(true)
    setError('')
    setMensaje('')

    try {
      const resultado = await accion()

      setMensaje(
        typeof confirmacion === 'function'
          ? confirmacion(resultado)
          : confirmacion
      )

      try {
        await refrescar()
      } catch {
        setError(
          'Se guardó la operación, pero no se pudo actualizar la vista. Presiona Actualizar.'
        )
      }

      return true
    } catch (e) {
      setError(e.message)
      return false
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
      const resultado = await api.detalle(id)
      setDetalle(resultado)

      setVoto('APROBAR')
      setComentarioVoto('')

      setDecision({ ...DECISION_INICIAL })

      setEtapa(etapaSugerida(resultado))
      setVista('detalle')
    } catch (e) {
      setError(e.message)
    } finally {
      setOcupado(false)
    }
  }

  // =====================================================
  // CREACION DE SOLICITUDES
  // =====================================================

  function actualizarNueva(evento) {
    const { name, value } = evento.target

    setNueva((anterior) => ({
      ...anterior,
      [name]: value,
    }))
  }

  function seleccionarArchivosNuevos(seleccionados) {
    const archivos = Array.from(seleccionados || [])

    if (archivos.length + archivosNuevos.length > 3) {
      setError('Puedes adjuntar máximo tres archivos.')
      return
    }

    const permitidos = [
      'application/pdf',
      'image/png',
      'image/jpeg',
    ]

    if (archivos.some(
      (archivo) =>
        !permitidos.includes(archivo.type) ||
        archivo.size === 0 ||
        archivo.size > 5 * 1024 * 1024
    )) {
      setError(
        'Solo se admiten PDF, PNG o JPG de hasta 5 MB.'
      )
      return
    }

    setError('')

    setArchivosNuevos((anteriores) => [
      ...anteriores,
      ...archivos,
    ])
  }

  function quitarArchivoNuevo(indice) {
    setArchivosNuevos((anteriores) =>
      anteriores.filter((_, i) => i !== indice)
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

        idSistema: Number(nueva.idSistema),
        idPrioridad: Number(nueva.idPrioridad),

        empresaArea:
          nueva.empresaArea.trim() || null,

        moduloAfectado:
          nueva.moduloAfectado.trim() || null,

        versionSoftware:
          nueva.versionSoftware.trim() || null,

        afectacionActual:
          nueva.afectacionActual.trim() || null,

        comentariosAdicionales:
          nueva.comentariosAdicionales.trim() || null,

        fechaLimite:
          nueva.fechaLimite || null,

        estadoDeseado:
          nueva.estadoDeseado.trim() || null,

        idImpacto:
          nueva.idImpacto === ''
            ? null
            : Number(nueva.idImpacto),

        urgencia:
          nueva.urgencia === ''
            ? null
            : Number(nueva.urgencia),

        costoEstimadoSolicitado:
          nueva.costoEstimadoSolicitado === ''
            ? null
            : Number(nueva.costoEstimadoSolicitado),
      })

      const fallidos = []

      for (const archivo of archivosNuevos) {
        try {
          await api.subirAdjunto(creada.id, archivo)
        } catch {
          fallidos.push(archivo.name)
        }
      }

      setNueva({ ...NUEVA_INICIAL })
      setArchivosNuevos([])

      setFiltro('todas')
      setVista('solicitudes')

      setMensaje(
        `Solicitud ${creada.codigo || creada.id} enviada directamente al comité.`
      )

      if (fallidos.length) {
        setError(
          'No se adjuntaron: ' + fallidos.join(', ')
        )
      }

      try {
        setSolicitudes(await api.listar())
      } catch {
        setError(
          'La solicitud se creó, pero no se pudo actualizar el listado.'
        )
      }
    } catch (e) {
      setError(
        creada
          ? 'La solicitud ya existe. ' + e.message
          : e.message
      )
    } finally {
      setOcupado(false)
    }
  }

  // =====================================================
  // VOTACION
  // =====================================================

  async function registrarVoto(evento) {
    evento.preventDefault()

    if (!detalle?.solicitud?.id) return

    const guardado = await ejecutar(
      () =>
        api.votar(
          detalle.solicitud.id,
          voto,
          comentarioVoto.trim() || null
        ),

      (resultado) =>
        resultado?.decision
          ? `Mayoría provisional: ${resultado.decision}. Falta formalizarla.`
          : 'Voto registrado correctamente.'
    )

    if (guardado) setComentarioVoto('')
  }

  function actualizarDecision(evento) {
    const { name, value } = evento.target

    setDecision((anterior) => ({
      ...anterior,
      [name]: value,
    }))
  }

  async function formalizarDecision(evento) {
    evento.preventDefault()

    if (!detalle?.solicitud?.id) return

    const votos = detalle.votos || []

    const total = Number(
      detalle.comite?.totalIntegrantes || 0
    )

    const minimo = Math.floor(total / 2) + 1

    const conteo = (opcion) =>
      votos.filter((v) => v.voto === opcion).length

    const resultado =
      total && conteo('APROBAR') >= minimo
        ? 'APROBADA'
        : total && conteo('RECHAZAR') >= minimo
          ? 'RECHAZADA'
          : total && conteo('MODIFICAR') >= minimo
            ? 'MODIFICACION'
            : ''

    if (!resultado) {
      setError(
        'Todavía no existe una mayoría suficiente.'
      )
      return
    }

    if (decision.justificacion.trim().length < 10) {
      setError(
        'Escribe al menos 10 caracteres de justificación colectiva.'
      )
      return
    }

    if (
      resultado === 'APROBADA' &&
      !decision.versionPrevista.trim()
    ) {
      setError(
        'La versión prevista es obligatoria para aprobar.'
      )
      return
    }

    const guardado = await ejecutar(
      () =>
        api.formalizarDecision(
          detalle.solicitud.id,
          {
            resultado,
            justificacion:
              decision.justificacion.trim(),
            condiciones:
              decision.condiciones.trim() || null,
            versionPrevista:
              decision.versionPrevista.trim() || null,
          }
        ),

      `Decisión formalizada: ${resultado}.`
    )

    if (guardado) {
      setDecision({ ...DECISION_INICIAL })
    }
  }

  // =====================================================
  // EVIDENCIAS
  // =====================================================

  async function descargar(archivo) {
    if (!detalle?.solicitud?.id) return

    try {
      const contenido =
        await descargarAdjuntoAutenticado(
          `/api/solicitudes-internas/${detalle.solicitud.id}/adjuntos/${archivo.idAdjunto}`
        )

      const url = URL.createObjectURL(contenido)

      const enlace = document.createElement('a')

      enlace.href = url
      enlace.download = archivo.nombreOriginal

      document.body.appendChild(enlace)
      enlace.click()
      enlace.remove()

      window.setTimeout(
        () => URL.revokeObjectURL(url),
        5000
      )
    } catch (e) {
      setError(e.message)
    }
  }

  async function adjuntarEnDetalle(evento) {
    const archivos = Array.from(
      evento.target.files || []
    )

    evento.target.value = ''

    if (
      !detalle?.solicitud?.id ||
      ocupado ||
      !archivos.length
    ) {
      return
    }

    if (archivos.length > 3) {
      setError('Selecciona hasta tres archivos.')
      return
    }

    setOcupado(true)
    setError('')
    setMensaje('')

    let subidos = 0
    const fallidos = []

    try {
      for (const archivo of archivos) {
        try {
          await api.subirAdjunto(
            detalle.solicitud.id,
            archivo
          )

          subidos += 1
        } catch {
          fallidos.push(archivo.name)
        }
      }

      if (subidos) {
        setDetalle(
          await api.detalle(detalle.solicitud.id)
        )

        setMensaje(
          `${subidos} evidencia(s) agregadas.`
        )
      }

      if (fallidos.length) {
        setError(
          'No se pudieron adjuntar: ' +
          fallidos.join(', ')
        )
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setOcupado(false)
    }
  }

  // =====================================================
  // FILTROS
  // =====================================================

  const solicitud = detalle?.solicitud
  const estado = solicitud?.estadoCodigo

  const pendientes = solicitudes.filter(
    (s) => ['ENVIADA', 'EN_COMITE', 'EN_REVISION']
      .includes(s.estadoCodigo)
  ).length

  const resueltas = solicitudes.filter(
    (s) =>
      [
        'RECHAZADA',
        'CERRADA',
      ].includes(s.estadoCodigo)
  ).length

  const filtroActual = FILTROS_BANDEJA.find((item) => item.id === filtro)
  const textoBusqueda = busquedaBandeja.trim().toLowerCase()

  const solicitudesFiltradas = solicitudes
    .filter((s) => perteneceAFiltro(s, filtroActual))
    .filter((s) => {
      if (!textoBusqueda) return true

      return [
        s.identificador,
        s.codigo,
        s.asunto,
        s.solicitante,
        s.sistema,
        s.prioridad,
      ].some((dato) => String(dato || '').toLowerCase().includes(textoBusqueda))
    })
    .sort(ordenarBandeja)

  // =====================================================
  // INTERFAZ
  // =====================================================

  return (
    <main className="uf-panel uf-comite-ui">
      <aside className="uf-sidebar">
        <div className="uf-logo">
          <strong>UF</strong>
          <span>UtaFlow</span>
        </div>

        <div className="uf-role">
          CONTROL DE CAMBIOS · COMITÉ
        </div>

        <nav aria-label="Menú del comité">
          <button
            type="button"
            className={
              vista === 'resumen' ? 'activo' : ''
            }
            onClick={() => setVista('resumen')}
          >
            Tablero
          </button>

          <button
            type="button"
            className={
              ['solicitudes', 'detalle'].includes(vista)
                ? 'activo'
                : ''
            }
            onClick={() => {
              setFiltro('pendientes')
              setVista('solicitudes')
            }}
          >
            Bandeja del comité
          </button>

          <button
            type="button"
            className={
              vista === 'nueva' ? 'activo' : ''
            }
            onClick={() => setVista('nueva')}
          >
            Proponer un cambio
          </button>

          <button
            type="button"
            className={
              vista === 'mis-implementaciones' ? 'activo' : ''
            }
            onClick={() => {
              setError('')
              setMensaje('')
              setVista('mis-implementaciones')
            }}
          >
            Mis implementaciones
          </button>


          <button
            type="button"
            className={
              vista === 'reporte' ? 'activo' : ''
            }
            onClick={() => {
              setError('')
              setMensaje('')
              setVista('reporte')
            }}
          >
            Auditoría y reportes
          </button>

        </nav>

        <div className="uf-sidebar-footer">
          <small>{usuario?.nombre}</small>
          <span>COMITÉ</span>

          <button
            type="button"
            onClick={() => {
              logout()
              navigate('/login', { replace: true })
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      <section className="uf-content">
        <header className="uf-topbar">
          <div>
            <span className="uf-kicker">
              GESTIÓN Y SEGUIMIENTO · COMITÉ
            </span>

            <h1>
              {vista === 'reporte' ? 'Auditoría y reportes' : vista === 'mis-implementaciones' ? 'Mis implementaciones' : vista === 'resumen'
                ? 'Tablero del comité'
                : vista === 'solicitudes'
                  ? 'Bandeja de decisiones'
                  : vista === 'nueva'
                    ? 'Propuesta de cambio'
                    : vista === 'detalle'
                      ? 'Gestión de la solicitud'
                      : 'UtaFlow'}
            </h1>
          </div>

          <button
            type="button"
            className="btn btn-outline-secondary"
            disabled={ocupado}
            onClick={actualizar}
          >
            Actualizar
          </button>
        </header>

        {vista === 'mis-implementaciones' && (
          <MisImplementacionesGitHub
            onAbrir={abrirSolicitud}
          />
        )}


        {error && (
          <div
            className="alert alert-danger"
            role="alert"
          >
            {error}
          </div>
        )}

        {mensaje && (
          <div
            className="alert alert-success"
            role="status"
          >
            {mensaje}
          </div>
        )}

        {cargando && (
          <p>Cargando información…</p>
        )}

        {vista === 'reporte' && (
          <ReporteEstado />
        )}

        {/* TABLERO */}

        {!cargando && vista === 'resumen' && (
          <TableroEtapas
            solicitudes={solicitudes}
            experto={false}
            pendientes={pendientes}
            resueltas={resueltas}
            onAbrir={abrirSolicitud}
            onNueva={() => setVista('nueva')}
            onVerLista={() => {
              setFiltro('pendientes')
              setVista('solicitudes')
            }}
          />
        )}

        {/* BANDEJA DEL COMITE */}

        {!cargando && vista === 'solicitudes' && (
          <section className="uf-card uf-bandeja-card">
            <div className="uf-bandeja-cabecera">
              <h2>Bandeja del comité</h2>
              <span className="uf-bandeja-total">
                {solicitudes.length} solicitudes
              </span>
            </div>

            <div className="uf-bandeja-filtros" role="group" aria-label="Filtrar solicitudes">
              {FILTROS_BANDEJA.map((opcion) => (
                <button
                  key={opcion.id}
                  type="button"
                  className={`uf-bandeja-filtro ${filtro === opcion.id ? 'is-active' : ''}`}
                  aria-pressed={filtro === opcion.id}
                  onClick={() => setFiltro(opcion.id)}
                >
                  {opcion.titulo}
                  <span>{solicitudes.filter((s) => perteneceAFiltro(s, opcion)).length}</span>
                </button>
              ))}
            </div>

            <div className="uf-bandeja-busqueda">
              <input
                type="search"
                className="form-control"
                aria-label="Buscar solicitudes"
                placeholder="Buscar código, asunto o solicitante"
                value={busquedaBandeja}
                onChange={(evento) => setBusquedaBandeja(evento.target.value)}
              />
              <span>{solicitudesFiltradas.length} resultados</span>
            </div>

            <div className="table-responsive">
              <table className="table align-middle uf-bandeja-tabla">
                <thead>
                  <tr>
                    <th>Solicitud</th>
                    <th>Solicitante</th>
                    <th>Origen</th>
                    <th>Tipo ITIL</th>
                    <th>Prioridad</th>
                    <th>Estado</th>
                    <th>Acción</th>
                  </tr>
                </thead>

                <tbody>
                  {solicitudesFiltradas.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.asunto}</strong>

                        <small className="d-block text-muted">
                          {s.identificador || s.codigo}
                        </small>
                      </td>

                      <td>{mostrar(s.solicitante)}</td>

                      <td>
                        {s.origen === 'PUBLICO'
                          ? 'Público'
                          : 'Técnico'}
                      </td>

                      <td>{mostrar(s.tipoCambio)}</td>
                      <td>{mostrar(s.prioridad)}</td>

                      <td>
                        <span className="uf-status">
                          {nombreEstado(s.estadoCodigo, s.estado)}
                        </span>
                      </td>

                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          disabled={ocupado}
                          onClick={() => abrirSolicitud(s.id)}
                        >
                          Abrir
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!solicitudesFiltradas.length && (
              <p>
                No hay solicitudes que coincidan.
              </p>
            )}
          </section>
        )}

        {/* NUEVA PROPUESTA DEL COMITE */}

        {!cargando && vista === 'nueva' && (
          <FormularioSolicitudInterna
            datos={nueva}
            catalogos={catalogos}
            usuario={usuario}
            experto={false}
            ocupado={ocupado}
            archivos={archivosNuevos}
            onChange={actualizarNueva}
            onSeleccionarArchivos={
              seleccionarArchivosNuevos
            }
            onQuitarArchivo={quitarArchivoNuevo}
            onSubmit={crear}
          />
        )}

        {/* DETALLE POR ETAPAS */}

        {!cargando &&
          vista === 'detalle' &&
          solicitud && (
          <>
            <div className="uf-detalle-navegacion">
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                onClick={() => setVista('solicitudes')}
              >
                ← Volver a la bandeja
              </button>
              <span>
                Estado actual: <strong>{nombreEstado(estado, solicitud.estado)}</strong>
              </span>
            </div>
            <nav
              className="uf-etapas-tabs"
              aria-label="Etapas del cambio"
            >
              {ETAPAS_COMITE.map((nombre, indice) => (
                <button
                  key={nombre}
                  type="button"
                  className={
                    etapa === nombre
                      ? 'is-active'
                      : ''
                  }
                  aria-current={
                    etapa === nombre
                      ? 'step'
                      : undefined
                  }
                  onClick={() => setEtapa(nombre)}
                >
                  <span>
                    {String(indice + 1).padStart(2, '0')}
                  </span>
                  {' '}{nombre}
                </button>
              ))}
            </nav>

            <div className="uf-detail-layout">
              <div className="uf-detail-main">
                {/* 01 - ENVIO */}

                {etapa === 'ENVÍO' && (
                  <>
                    <section className="uf-card">
                      <div className="uf-detail-heading">
                        <div>
                          <small>
                            {solicitud.identificador ||
                              solicitud.codigo}
                          </small>

                          <h2>{solicitud.asunto}</h2>

                          <small>
                            Origen:{' '}
                            {solicitud.origen === 'PUBLICO'
                              ? 'Público'
                              : 'Técnico'}
                          </small>
                        </div>

                        <span className="uf-status">
                          {nombreEstado(estado, solicitud.estado)}
                        </span>
                      </div>

                      {solicitud.tipoCambio === 'EMERGENCIA' && (
                        <div
                          className="alert alert-warning"
                          role="status"
                        >
                          Cambio de emergencia: atención prioritaria.
                        </div>
                      )}

                      <div className="uf-facts">
                        <div>
                          <b>Solicitante</b>
                          <span>
                            {mostrar(solicitud.solicitante)}
                          </span>
                        </div>

                        <div>
                          <b>Sistema</b>
                          <span>
                            {mostrar(solicitud.sistema)}
                          </span>
                        </div>

                        <div>
                          <b>Prioridad</b>
                          <span>
                            {mostrar(solicitud.prioridad)}
                          </span>
                        </div>

                        <div>
                          <b>Fecha de registro</b>
                          <span>
                            {fecha(solicitud.fechaEnvio)}
                          </span>
                        </div>

                        <div>
                          <b>Tipo ITIL</b>
                          <span>
                            {mostrar(solicitud.tipoCambio)}
                          </span>
                        </div>
                      </div>

                      <div className="uf-solicitud-descripcion">
                        <div>
                          <h3>Descripción del cambio</h3>
                          <p className="uf-pre">
                            {solicitud.descripcion}
                          </p>
                        </div>
                        <div>
                          <h3>Justificación</h3>
                          <p className="uf-pre">
                            {mostrar(solicitud.razon)}
                          </p>
                        </div>
                      </div>

                      <Dato
                        titulo="Cooperativa o área"
                        valor={solicitud.empresaArea}
                      />

                      <Dato
                        titulo="Módulo afectado"
                        valor={solicitud.moduloAfectado}
                      />

                      <Dato
                        titulo="Versión del software"
                        valor={solicitud.versionSoftware}
                      />

                      <Dato
                        titulo="Fecha deseada de atención"
                        valor={
                          solicitud.fechaLimite
                            ? fecha(solicitud.fechaLimite)
                            : ''
                        }
                      />

                      <Dato
                        titulo="Afectación actual"
                        valor={solicitud.afectacionActual}
                      />

                      <Dato
                        titulo="Estado deseado"
                        valor={solicitud.estadoDeseado}
                      />

                      <Dato
                        titulo="Comentarios del solicitante"
                        valor={solicitud.comentariosAdicionales}
                      />

                      <ResumenSolicitudAmpliada
                        solicitud={solicitud}
                      />

                      <VistaAdjuntos
                        archivos={detalle.adjuntos || []}
                        idSolicitud={solicitud.id}
                        onDescargar={descargar}
                      />

                      {Number(usuario?.id) ===
                        Number(solicitud.idSolicitante) &&
                        ['ENVIADA', 'EN_COMITE'].includes(estado) && (
                        <div className="mt-3">
                          <label className="form-label fw-semibold">
                            Agregar evidencias a mi solicitud
                          </label>

                          <input
                            type="file"
                            className="form-control"
                            accept=".png,.jpg,.jpeg,.pdf"
                            multiple
                            disabled={ocupado}
                            onChange={adjuntarEnDetalle}
                          />
                        </div>
                      )}
                    </section>

                    <CorreccionComite detalle={detalle} />
                  </>
                )}

                {/* 02 - PLANIFICACION */}

                {etapa === 'PLANIFICACIÓN' && (
                  <PlanificacionComite
                    key={`${solicitud.id}-${solicitud.ronda}`}
                    idSolicitud={solicitud.id}
                    ronda={solicitud.ronda}
                  />
                )}

                {/* 03 - APROBACION */}

                {etapa === 'APROBACIÓN' && (
                  <AprobacionComite
                    detalle={detalle}
                    usuario={usuario}
                    datos={decision}
                    onChange={actualizarDecision}
                    onSubmit={formalizarDecision}
                    ocupado={ocupado}
                  />
                )}

                {/* 04 - 05 - 06: CICLO EXISTENTE */}

                {[
                  'IMPLEMENTACIÓN',
                  'REVISIÓN',
                  'CIERRE',
                ].includes(etapa) && (
                  <>
                    <p className="uf-etapa-info">
                      {etapa} · Gestión del ciclo del cambio
                    </p>


                    <EtapasFinalesComite key={`${solicitud.id}-${solicitud.estadoCodigo}`} etapa={etapa} onActualizado={refrescar}
                      solicitud={solicitud}
                      versionPrevista={
                        detalle.decisionComite?.versionPrevista
                      }
                      experto={false}
                      comite={true}
                      ocupado={ocupado}
                      ejecutar={ejecutar}
                    />
                  </>
                )}
              </div>

              {/* VOTACION E HISTORIAL */}

              <VotacionConPlanificacion
                detalle={detalle}
                usuario={usuario}
                comite={true}
                puedeVotar={
                  estado === 'EN_COMITE' &&
                  etapa === 'APROBACIÓN'
                }
                voto={voto}
                onVoto={setVoto}
                comentarioVoto={comentarioVoto}
                onComentarioVoto={setComentarioVoto}
                onRegistrarVoto={registrarVoto}
                ocupado={ocupado}
              />
            </div>
          </>
        )}
      </section>
    </main>
  )
}
