
import { useState } from 'react'
import { apiAutenticada } from '../../services/authService.js'

// =====================================================
// CATALOGOS
// =====================================================

const TIPOS_ITIL = [
  { valor: 'ESTANDAR', nombre: 'Estándar' },
  { valor: 'NORMAL', nombre: 'Normal' },
  { valor: 'EMERGENCIA', nombre: 'Emergencia' },
]

const MANTENIMIENTOS = [
  { valor: '', nombre: 'Sin clasificar' },
  { valor: 'CORRECTIVO', nombre: 'Correctivo' },
  { valor: 'ADAPTATIVO', nombre: 'Adaptativo' },
  { valor: 'PERFECTIVO', nombre: 'Perfectivo' },
  { valor: 'PREVENTIVO', nombre: 'Preventivo' },
]

// =====================================================
// PREPARAR DATOS INICIALES
// =====================================================

function prepararSolicitud(solicitud) {
  return {
    asunto: solicitud.asunto || '',
    descripcion: solicitud.descripcion || '',
    razon: solicitud.razon || '',
    empresaArea: solicitud.empresaArea || '',
    moduloAfectado: solicitud.moduloAfectado || '',
    versionSoftware: solicitud.versionSoftware || '',
    afectacionActual: solicitud.afectacionActual || '',
    estadoDeseado: solicitud.estadoDeseado || '',
    codigoTipoCambio: solicitud.tipoCambio || 'NORMAL',
    tipoMantenimiento: solicitud.tipoMantenimiento || '',
    componentesAfectados: solicitud.componentesAfectados || '',
    idImpacto: solicitud.idImpactoSolicitado ?? '',
    urgencia: solicitud.urgencia ?? '',
  }
}

// =====================================================
// IDENTIFICAR CAMBIOS EN LOS DATOS DEL SERVIDOR
// =====================================================

// Cuando se abre otra solicitud o se actualizan los datos
// guardados, React puede reconstruir el formulario.
// No necesitamos usar useEffect ni llamar setState
// dentro de un efecto.

function versionDelDetalle(detalle) {
  const s = detalle.solicitud

  return JSON.stringify([
    s.id,
    s.ronda,
    s.estadoCodigo,
    s.asunto,
    s.descripcion,
    s.razon,
    s.empresaArea,
    s.moduloAfectado,
    s.versionSoftware,
    s.afectacionActual,
    s.estadoDeseado,
    s.tipoCambio,
    s.tipoMantenimiento,
    s.componentesAfectados,
    s.idImpactoSolicitado,
    s.urgencia,
  ])
}

// =====================================================
// COMPONENTE PARA CAMPOS DE TEXTO
// =====================================================

function Campo({
  titulo,
  nombre,
  valor,
  cambiar,
  filas = 1,
  maxLength = 1000,
  obligatorio = false,
}) {
  const propiedades = {
    className: 'form-control',
    name: nombre,
    value: valor ?? '',
    onChange: cambiar,
    maxLength,
    required: obligatorio,
  }

  return (
    <label>
      {titulo}
      {obligatorio ? ' *' : ''}

      {filas > 1 ? (
        <textarea
          {...propiedades}
          rows={filas}
        />
      ) : (
        <input
          {...propiedades}
          type="text"
        />
      )}
    </label>
  )
}

// =====================================================
// FORMULARIO INTERNO DEL COMITE
// =====================================================

function EditorCorreccionComite({ detalle }) {
  const solicitud = detalle.solicitud
  const [datos, setDatos] = useState(
    () => prepararSolicitud(solicitud)
  )

  const [motivo, setMotivo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')

  // ===================================================
  // MODIFICAR DATOS DE LA SOLICITUD
  // ===================================================

  function cambiarSolicitud(evento) {
    const { name, value } = evento.target

    setDatos((actual) => ({
      ...actual,
      [name]: value,
    }))

    setMensaje('')
  }

  // ===================================================
  // GUARDAR CORRECCION AUDITADA
  // ===================================================

  async function guardar(evento) {
    evento.preventDefault()

    if (ocupado) return

    if (
      !datos.asunto.trim() ||
      datos.descripcion.trim().length < 10 ||
      !datos.razon.trim()
    ) {
      setError(
        'Completa el título, la descripción y la justificación.'
      )
      return
    }

    if (motivo.trim().length < 10) {
      setError(
        'Explica el motivo de la corrección ' +
        'con al menos 10 caracteres.'
      )
      return
    }

    setError('')
    setMensaje('')
    setOcupado(true)

    try {
      const cuerpo = {
        ...datos,

        asunto: datos.asunto.trim(),
        descripcion: datos.descripcion.trim(),
        razon: datos.razon.trim(),

        tipoMantenimiento:
          datos.tipoMantenimiento || null,

        idImpacto:
          datos.idImpacto === ''
            ? null
            : Number(datos.idImpacto),

        urgencia:
          datos.urgencia === ''
            ? null
            : Number(datos.urgencia),

        // Los análisis históricos no deben modificarse desde el flujo actual.
        editarAnalisis: false,

        motivo: motivo.trim(),
      }

      await apiAutenticada(
        `/api/solicitudes-internas/${solicitud.id}/correccion-comite`,
        {
          method: 'PUT',
          body: cuerpo,
        }
      )

      setMensaje(
        'Corrección guardada y registrada en la auditoría. ' +
        'Presiona Actualizar en el panel para consultar los datos nuevos.'
      )

      setMotivo('')
    } catch (e) {
      setError(
        e.message ||
        'No fue posible guardar la corrección.'
      )
    } finally {
      setOcupado(false)
    }
  }

  // ===================================================
  // INTERFAZ DEL COMITE
  // ===================================================

  return (
    <section className="uf-card uf-correccion-card">
      <details className="uf-correccion-desplegable">
        <summary className="uf-correccion-resumen">
          <span className="uf-correccion-resumen-titulo">
            Corregir información de la solicitud
          </span>
          <span className="uf-correccion-resumen-subtitulo">
            Disponible antes de la votación · cambios auditados
          </span>
        </summary>

        <div className="uf-correccion-contenido">
        <p className="text-muted mt-3">
          El comité puede corregir información de la
          solicitud antes de que comience la votación.
          Cada corrección queda registrada con su
          responsable y motivo.
        </p>

        <form
          className="uf-form"
          onSubmit={guardar}
        >
          {/* ========================================
              1. DATOS DEL CLIENTE O SOLICITANTE
          ======================================== */}

          <div className="uf-form-section">
            <h3>01 · Información de la solicitud</h3>

            <Campo
              titulo="Título del cambio"
              nombre="asunto"
              valor={datos.asunto}
              cambiar={cambiarSolicitud}
              maxLength={200}
              obligatorio
            />

            <Campo
              titulo="Descripción del cambio"
              nombre="descripcion"
              valor={datos.descripcion}
              cambiar={cambiarSolicitud}
              filas={4}
              maxLength={4000}
              obligatorio
            />

            <Campo
              titulo="Justificación"
              nombre="razon"
              valor={datos.razon}
              cambiar={cambiarSolicitud}
              filas={3}
              maxLength={500}
              obligatorio
            />

            <div className="uf-form-grid">
              <Campo
                titulo="Cooperativa o área"
                nombre="empresaArea"
                valor={datos.empresaArea}
                cambiar={cambiarSolicitud}
                maxLength={150}
              />

              <Campo
                titulo="Módulo afectado"
                nombre="moduloAfectado"
                valor={datos.moduloAfectado}
                cambiar={cambiarSolicitud}
                maxLength={150}
              />

              <Campo
                titulo="Versión actual del software"
                nombre="versionSoftware"
                valor={datos.versionSoftware}
                cambiar={cambiarSolicitud}
                maxLength={50}
              />
            </div>

            <Campo
              titulo="Afectación actual"
              nombre="afectacionActual"
              valor={datos.afectacionActual}
              cambiar={cambiarSolicitud}
              filas={3}
              maxLength={1000}
            />

            <Campo
              titulo="Estado deseado"
              nombre="estadoDeseado"
              valor={datos.estadoDeseado}
              cambiar={cambiarSolicitud}
              filas={3}
              maxLength={2000}
            />
          </div>

          {/* ========================================
              2. CLASIFICACION DEL CAMBIO
          ======================================== */}

          <div className="uf-form-section">
            <h3>02 · Clasificación registrada</h3>
            <p className="uf-hint">
              Estos datos pertenecen a la solicitud, no a una
              evaluación previa del experto.
            </p>

            <div className="uf-form-grid">
              <label>
                Tipo de cambio ITIL

                <select
                  className="form-select"
                  name="codigoTipoCambio"
                  value={datos.codigoTipoCambio}
                  onChange={cambiarSolicitud}
                >
                  {TIPOS_ITIL.map((tipo) => (
                    <option
                      key={tipo.valor}
                      value={tipo.valor}
                    >
                      {tipo.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Tipo de mantenimiento

                <select
                  className="form-select"
                  name="tipoMantenimiento"
                  value={datos.tipoMantenimiento}
                  onChange={cambiarSolicitud}
                >
                  {MANTENIMIENTOS.map((tipo) => (
                    <option
                      key={tipo.valor || 'sin-clasificar'}
                      value={tipo.valor}
                    >
                      {tipo.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Impacto

                <select
                  className="form-select"
                  name="idImpacto"
                  value={datos.idImpacto}
                  onChange={cambiarSolicitud}
                >
                  <option value="">
                    Sin especificar
                  </option>
                  <option value="1">
                    Bajo
                  </option>
                  <option value="2">
                    Medio
                  </option>
                  <option value="3">
                    Alto
                  </option>
                </select>
              </label>

              <label>
                Urgencia

                <select
                  className="form-select"
                  name="urgencia"
                  value={datos.urgencia}
                  onChange={cambiarSolicitud}
                >
                  <option value="">
                    Sin especificar
                  </option>
                  <option value="1">
                    Baja
                  </option>
                  <option value="2">
                    Media
                  </option>
                  <option value="3">
                    Alta
                  </option>
                </select>
              </label>
            </div>

            <Campo
              titulo="Componentes afectados"
              nombre="componentesAfectados"
              valor={datos.componentesAfectados}
              cambiar={cambiarSolicitud}
              filas={3}
              maxLength={600}
            />
          </div>

          {/* ========================================
              3. JUSTIFICACION Y AUDITORIA
          ======================================== */}

          <div className="uf-form-section">
            <h3>03 · Motivo y auditoría</h3>

            <label>
              Motivo de la corrección *

              <textarea
                className="form-control"
                rows={3}
                minLength={10}
                maxLength={1000}
                required
                value={motivo}
                onChange={(e) => {
                  setMotivo(e.target.value)
                  setMensaje('')
                }}
                placeholder="Explica qué información se corrigió y por qué."
              />
            </label>

            <p className="uf-hint">
              UtaFlow conservará los valores anteriores,
              los nuevos valores, el responsable y la fecha.
              No se cambia el código de seguimiento de la
              solicitud.
            </p>
          </div>

          {/* ========================================
              5. MENSAJES
          ======================================== */}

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

          {/* ========================================
              6. BOTON DE GUARDAR
          ======================================== */}

          <div className="uf-form-actions">
            <button
              className="btn btn-primary"
              type="submit"
              disabled={ocupado}
            >
              {ocupado
                ? 'Guardando corrección…'
                : 'Guardar corrección auditada'}
            </button>
          </div>
        </form>
        </div>
      </details>
    </section>
  )
}

// =====================================================
// COMPONENTE PUBLICO
// =====================================================

export default function CorreccionComite({ detalle }) {
  const solicitud = detalle?.solicitud

  if (!solicitud) return null

  // La edición solo se permite mientras la solicitud
  // espera la decisión del comité y aún no tiene votos.

  const puedeEditar =
    solicitud.estadoCodigo === 'EN_COMITE' &&
    (detalle.votos || []).length === 0

  if (!puedeEditar) return null

  // El identificador key permite reconstruir el formulario
  // cuando se cambia de solicitud o se reciben datos nuevos.
  // No usamos useEffect para reiniciar estados.

  return (
    <EditorCorreccionComite
      key={versionDelDetalle(detalle)}
      detalle={detalle}
    />
  )
}
