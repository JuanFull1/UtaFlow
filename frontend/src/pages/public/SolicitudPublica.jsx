
import { useEffect, useState } from 'react'
import { Link } from 'react-router'

import {
  cargarCatalogos,
  crearSolicitud,
  adjuntarEvidencia,
} from '../../services/solicitudesPublicasService.js'

import './Publico.css'

const INICIAL = {
  nombre: '',
  correo: '',
  telefono: '',
  empresaArea: '',
  asunto: '',
  descripcion: '',
  razon: '',
  idPrioridad: '',
  afectacionActual: '',
  estadoDeseado: '',
  comentariosAdicionales: '',
  fechaLimite: '',
}

const MAX_ARCHIVOS = 3
const MAX_BYTES = 5 * 1024 * 1024

const EXTENSIONES = [
  'jpg',
  'jpeg',
  'png',
  'pdf',
]

function InfoPaso({ numero, titulo, descripcion }) {
  return (
    <div className="public-evidence">
      <strong>
        {numero}. {titulo}
      </strong>

      <p className="public-helper">
        {descripcion}
      </p>
    </div>
  )
}

export default function SolicitudPublica() {
  const [datos, setDatos] = useState({
    ...INICIAL,
  })

  const [catalogos, setCatalogos] = useState({
    sistemas: [],
    prioridades: [],
  })

  const [archivos, setArchivos] = useState([])

  const [error, setError] = useState('')
  const [advertencia, setAdvertencia] = useState('')

  const [enviando, setEnviando] = useState(false)
  const [codigo, setCodigo] = useState('')
  const [copiado, setCopiado] = useState(false)

  // =====================================================
  // CARGAR CATALOGO DE PRIORIDADES
  // =====================================================

  useEffect(() => {
    let activo = true

    cargarCatalogos()
      .then((resultado) => {
        if (activo) {
          setCatalogos(resultado)
        }
      })
      .catch((e) => {
        if (activo) {
          setError(
            e.message ||
            'No fue posible cargar el formulario.'
          )
        }
      })

    return () => {
      activo = false
    }
  }, [])

  // =====================================================
  // MODIFICAR DATOS
  // =====================================================

  function cambiar(evento) {
    const { name, value } = evento.target

    setDatos((anterior) => ({
      ...anterior,
      [name]: value,
    }))

    setError('')
  }

  // =====================================================
  // SELECCIONAR EVIDENCIAS
  // =====================================================

  function seleccionarArchivos(evento) {
    const seleccionados = Array.from(
      evento.target.files || []
    )

    setError('')

    if (seleccionados.length > MAX_ARCHIVOS) {
      setError(
        'Puedes adjuntar un máximo de tres archivos.'
      )

      setArchivos([])
      evento.target.value = ''
      return
    }

    for (const archivo of seleccionados) {
      const extension = archivo.name
        .split('.')
        .pop()
        .toLowerCase()

      if (!EXTENSIONES.includes(extension)) {
        setError(
          'Solo se admiten archivos JPG, PNG o PDF.'
        )

        setArchivos([])
        evento.target.value = ''
        return
      }

      if (
        archivo.size === 0 ||
        archivo.size > MAX_BYTES
      ) {
        setError(
          `El archivo "${archivo.name}" debe pesar ` +
          'como máximo 5 MB.'
        )

        setArchivos([])
        evento.target.value = ''
        return
      }
    }

    setArchivos(seleccionados)
  }

  // =====================================================
  // REGISTRAR DIRECTAMENTE EN EL COMITE
  // =====================================================

  async function enviar(evento) {
    evento.preventDefault()

    if (enviando || codigo) return

    setError('')
    setAdvertencia('')
    setEnviando(true)

    try {
      const respuesta = await crearSolicitud({
        nombre: datos.nombre.trim(),
        correo: datos.correo.trim(),

        telefono:
          datos.telefono.trim() || null,

        empresaArea:
          datos.empresaArea.trim() || null,

        // No se solicita el modulo al usuario final.

        asunto: datos.asunto.trim(),
        descripcion: datos.descripcion.trim(),
        razon: datos.razon.trim(),

        idPrioridad: Number(datos.idPrioridad),

        afectacionActual:
          datos.afectacionActual.trim() || null,

        estadoDeseado:
          datos.estadoDeseado.trim() || null,

        comentariosAdicionales:
          datos.comentariosAdicionales.trim() || null,

        fechaLimite:
          datos.fechaLimite || null,
      })

      if (!respuesta?.codigo) {
        throw new Error(
          'No se recibió el código de seguimiento.'
        )
      }

      // La solicitud ya fue creada.
      // Conservamos su código incluso si falla un archivo.
      const codigoNuevo = respuesta.codigo

      setCodigo(codigoNuevo)

      const fallidos = []

      for (const archivo of archivos) {
        try {
          await adjuntarEvidencia(
            codigoNuevo,
            archivo
          )
        } catch {
          fallidos.push(archivo.name)
        }
      }

      if (fallidos.length > 0) {
        setAdvertencia(
          'La solicitud se registró correctamente, ' +
          'pero no se pudieron cargar estos archivos: ' +
          fallidos.join(', ')
        )
      }
    } catch (e) {
      setError(
        e.message ||
        'No fue posible registrar la solicitud.'
      )
    } finally {
      setEnviando(false)
    }
  }

  // =====================================================
  // COPIAR CODIGO PRIVADO
  // =====================================================

  async function copiar() {
    try {
      await navigator.clipboard.writeText(codigo)
      setCopiado(true)
    } catch {
      setCopiado(false)
    }
  }

  // =====================================================
  // INTERFAZ PUBLICA
  // =====================================================

  return (
    <main className="utaflow-publico">
      <div className="public-container">
        <header className="public-header">
          <Link
            to="/login"
            className="public-brand"
          >
            UF <span>UtaFlow</span>
          </Link>

          <nav aria-label="Navegación pública">
            <Link to="/seguimiento">
              Consultar solicitud
            </Link>

            <Link to="/login">
              Iniciar sesión
            </Link>
          </nav>
        </header>

        {/* =========================================
            CONFIRMACION DE REGISTRO
        ========================================= */}

        {codigo ? (
          <section
            className="public-card public-success"
            aria-live="polite"
          >
            <span className="public-eyebrow">
              SOLICITUD REGISTRADA
            </span>

            <h1>
              ¡Tu solicitud se guardó correctamente!
            </h1>

            <p>
              Tu solicitud fue registrada para
              revisión directa por el comité
              de control de cambios.
            </p>

            <div className="public-code-box">
              <span>
                Tu código privado de seguimiento
              </span>

              <strong>{codigo}</strong>

              <button
                type="button"
                className="btn btn-outline-primary"
                onClick={copiar}
              >
                {copiado
                  ? 'Código copiado'
                  : 'Copiar código'}
              </button>
            </div>

            {enviando && (
              <p role="status">
                Terminando de guardar las evidencias…
              </p>
            )}

            {!enviando && advertencia && (
              <div
                className="alert alert-warning"
                role="alert"
              >
                {advertencia}
              </div>
            )}

            {!enviando && (
              <>
                <h2>¿Qué sucede ahora?</h2>

                <div className="public-grid">
                  <InfoPaso
                    numero="1"
                    titulo="Solicitud recibida"
                    descripcion={
                      'La información quedó registrada.'
                    }
                  />

                  <InfoPaso
                    numero="2"
                    titulo="Revisión del comité"
                    descripcion={
                      'Se evaluará la necesidad y se decidirá cómo proceder.'
                    }
                  />

                  <InfoPaso
                    numero="3"
                    titulo="Seguimiento"
                    descripcion={
                      'Consulta el estado cuando quieras usando tu código.'
                    }
                  />
                </div>

                <p className="public-helper">
                  Guarda este código en un lugar seguro.
                  Es privado y permite consultar
                  el seguimiento de tu solicitud.
                </p>

                <div className="public-actions">
                  <Link
                    className="btn btn-primary"
                    to="/seguimiento"
                    state={{ codigo }}
                  >
                    Ver estado de mi solicitud
                  </Link>

                  <Link
                    className="btn btn-outline-secondary"
                    to="/login"
                  >
                    Volver al inicio
                  </Link>
                </div>
              </>
            )}
          </section>
        ) : (
          <>
            {/* =====================================
                INTRODUCCION
            ===================================== */}

            <div className="public-heading">
              <span className="public-eyebrow">
                SOLICITUD PÚBLICA
              </span>

              <h1>
                ¿Qué necesitas cambiar o mejorar?
              </h1>

              <p>
                Describe el problema, la necesidad
                o la funcionalidad que deseas incorporar.
                No necesitas conocimientos técnicos
                ni iniciar sesión.
              </p>
            </div>

            {/* =====================================
                FORMULARIO
            ===================================== */}

            <form
              className="public-card public-form"
              onSubmit={enviar}
            >
              <h2>1. Tus datos de contacto</h2>

              <p className="public-helper">
                Esta información permite identificar
                al solicitante y registrar la petición.
              </p>

              <div className="public-grid">
                <label>
                  Nombre completo *

                  <input
                    className="form-control"
                    name="nombre"
                    value={datos.nombre}
                    onChange={cambiar}
                    required
                    maxLength={150}
                    autoComplete="name"
                    placeholder="Escribe tu nombre"
                  />
                </label>

                <label>
                  Correo electrónico *

                  <input
                    className="form-control"
                    type="email"
                    name="correo"
                    value={datos.correo}
                    onChange={cambiar}
                    required
                    maxLength={200}
                    autoComplete="email"
                    placeholder="correo@ejemplo.com"
                  />
                </label>

                <label>
                  Teléfono (opcional)

                  <input
                    className="form-control"
                    type="tel"
                    name="telefono"
                    value={datos.telefono}
                    onChange={cambiar}
                    maxLength={30}
                    autoComplete="tel"
                  />
                </label>

                <label>
                  Empresa o área (opcional)

                  <input
                    className="form-control"
                    name="empresaArea"
                    value={datos.empresaArea}
                    onChange={cambiar}
                    maxLength={150}
                    placeholder="Área donde se presenta la necesidad"
                  />
                </label>
              </div>

              {/* =====================================
                  NECESIDAD O CAMBIO
              ===================================== */}

              <h2>2. Cuéntanos qué necesitas</h2>

              <div className="public-grid">
                <label className="public-full">
                  Título de la solicitud *

                  <input
                    className="form-control"
                    name="asunto"
                    value={datos.asunto}
                    onChange={cambiar}
                    required
                    maxLength={200}
                    placeholder={
                      'Ej. Necesito buscar facturas por nombre'
                    }
                  />
                </label>

                <label className="public-full">
                  Describe el problema o la necesidad *

                  <textarea
                    className="form-control"
                    name="descripcion"
                    rows={4}
                    value={datos.descripcion}
                    onChange={cambiar}
                    required
                    minLength={10}
                    maxLength={4000}
                    placeholder={
                      'Explica qué ocurre o qué funcionalidad te gustaría tener.'
                    }
                  />
                </label>

                <label className="public-full">
                  ¿Por qué necesitas este cambio? *

                  <textarea
                    className="form-control"
                    name="razon"
                    rows={3}
                    value={datos.razon}
                    onChange={cambiar}
                    required
                    maxLength={500}
                    placeholder={
                      'Explica cómo te ayudaría este cambio.'
                    }
                  />
                </label>

                <label className="public-full">
                  ¿Cómo te afecta actualmente?
                  (opcional)

                  <textarea
                    className="form-control"
                    name="afectacionActual"
                    rows={3}
                    value={datos.afectacionActual}
                    onChange={cambiar}
                    maxLength={1000}
                    placeholder={
                      'Ej. Actualmente debo buscar una por una las facturas.'
                    }
                  />
                </label>

                <label className="public-full">
                  ¿Cómo te gustaría que funcionara
                  después del cambio? (opcional)

                  <textarea
                    className="form-control"
                    name="estadoDeseado"
                    rows={3}
                    value={datos.estadoDeseado}
                    onChange={cambiar}
                    maxLength={2000}
                    placeholder={
                      'Ej. Quiero escribir el nombre del cliente y encontrar sus facturas fácilmente.'
                    }
                  />
                </label>

                <label>
                  Urgencia percibida *

                  <select
                    className="form-select"
                    name="idPrioridad"
                    value={datos.idPrioridad}
                    onChange={cambiar}
                    required
                  >
                    <option value="">
                      Selecciona la urgencia
                    </option>

                    {catalogos.prioridades.map((p) => (
                      <option
                        key={p.id}
                        value={p.id}
                      >
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Fecha deseada (opcional)

                  <input
                    className="form-control"
                    type="date"
                    name="fechaLimite"
                    value={datos.fechaLimite}
                    onChange={cambiar}
                  />
                </label>

                <label className="public-full">
                  Información adicional (opcional)

                  <textarea
                    className="form-control"
                    name="comentariosAdicionales"
                    rows={2}
                    value={datos.comentariosAdicionales}
                    onChange={cambiar}
                    maxLength={1000}
                    placeholder={
                      'Agrega cualquier detalle que pueda ayudar a comprender la solicitud.'
                    }
                  />
                </label>
              </div>

              {/* =====================================
                  EVIDENCIAS
              ===================================== */}

              <h2>3. Adjunta evidencias</h2>

              <div className="public-evidence">
                <p>
                  Puedes incluir capturas de pantalla,
                  documentos o imágenes que ayuden
                  a explicar tu solicitud.
                </p>

                <label htmlFor="archivos-solicitud">
                  Seleccionar archivos (opcional)
                </label>

                <input
                  id="archivos-solicitud"
                  type="file"
                  className="form-control"
                  accept=".jpg,.jpeg,.png,.pdf"
                  multiple
                  disabled={enviando}
                  onChange={seleccionarArchivos}
                />

                <small>
                  JPG, PNG o PDF. Máximo tres archivos
                  de 5 MB cada uno.
                </small>

                {archivos.length > 0 && (
                  <ul className="public-file-list">
                    {archivos.map((archivo, indice) => (
                      <li
                        key={`${archivo.name}-${indice}`}
                      >
                        {archivo.name}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* =====================================
                  CONFIRMACION
              ===================================== */}

              <p className="public-helper">
                Los campos marcados con * son obligatorios.
                La solicitud se enviará directamente
                al comité de control de cambios.
                No necesitas identificar el módulo,
                crear una rama Git ni preparar
                documentación técnica.
              </p>

              {error && (
                <div
                  className="alert alert-danger"
                  role="alert"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary public-submit"
                disabled={
                  enviando ||
                  !catalogos.prioridades.length
                }
              >
                {enviando
                  ? 'Guardando solicitud…'
                  : 'Enviar solicitud al comité'}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  )
}
