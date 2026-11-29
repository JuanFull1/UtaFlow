
import { useEffect, useId, useRef } from 'react'
import './FormularioSolicitudInterna.css'

const MANTENIMIENTOS = [
  {
    valor: 'CORRECTIVO',
    etiqueta: 'Correctivo',
    descripcion: 'Corregir errores',
  },
  {
    valor: 'PERFECTIVO',
    etiqueta: 'Perfectivo',
    descripcion: 'Mejorar o agregar funciones',
  },
  {
    valor: 'ADAPTATIVO',
    etiqueta: 'Adaptativo',
    descripcion: 'Adaptar el sistema',
  },
  {
    valor: 'PREVENTIVO',
    etiqueta: 'Preventivo',
    descripcion: 'Prevenir problemas',
  },
]

const TIPOS_ITIL = [
  {
    valor: 'ESTANDAR',
    etiqueta: 'Estándar',
    descripcion: 'Cambio habitual',
  },
  {
    valor: 'NORMAL',
    etiqueta: 'Normal',
    descripcion: 'Cambio planificado',
  },
  {
    valor: 'EMERGENCIA',
    etiqueta: 'Emergencia',
    descripcion: 'Atención urgente',
  },
]

function Flecha() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  )
}

function Clip() {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m21.4 11.6-8.5 8.5a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />
    </svg>
  )
}

function EncabezadoSeccion({ numero, titulo, subtitulo }) {
  return (
    <div className="ufp-section-head">
      <span className="ufp-section-number">
        {numero}
      </span>

      <div>
        <h3>{titulo}</h3>

        {subtitulo && (
          <p>{subtitulo}</p>
        )}
      </div>
    </div>
  )
}

function CampoTexto({
  titulo,
  nombre,
  valor,
  onChange,
  filas = 3,
  maxLength = 1000,
  requerido = false,
  minLength,
  placeholder = '',
}) {
  return (
    <label className="ufp-field">
      <span className="ufp-label">
        {titulo}
        {requerido && (
          <span className="ufp-required"> *</span>
        )}
      </span>

      <textarea
        className="form-control ufp-control"
        name={nombre}
        value={valor ?? ''}
        onChange={onChange}
        rows={filas}
        maxLength={maxLength}
        minLength={minLength}
        required={requerido}
        placeholder={placeholder}
      />
    </label>
  )
}

function GrupoOpciones({
  titulo,
  nombre,
  valor,
  opciones,
  onChange,
  requerido = false,
}) {
  return (
    <fieldset className="ufp-options">
      <legend className="ufp-label">
        {titulo}
        {requerido && (
          <span className="ufp-required"> *</span>
        )}
      </legend>

      <div className="ufp-options-grid">
        {opciones.map((opcion) => {
          const seleccionado =
            String(valor ?? '') === String(opcion.valor)

          return (
            <label
              key={opcion.valor}
              className={
                'ufp-option-card' +
                (seleccionado ? ' is-selected' : '')
              }
            >
              <input
                type="radio"
                name={nombre}
                value={opcion.valor}
                checked={seleccionado}
                onChange={onChange}
                required={requerido}
              />

              <span className="ufp-option-content">
                <span className="ufp-option-name">
                  {opcion.etiqueta}
                </span>

                <span className="ufp-option-description">
                  {opcion.descripcion}
                </span>
              </span>

              <span
                className="ufp-option-check"
                aria-hidden="true"
              >
                ✓
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

function ArchivoSeleccionado({ archivo, onQuitar }) {
  const imagenRef = useRef(null)

  const esImagen = [
    'image/png',
    'image/jpeg',
  ].includes(archivo.type)

  useEffect(() => {
    if (!esImagen || !imagenRef.current) return

    const imagen = imagenRef.current
    const url = URL.createObjectURL(archivo)

    imagen.src = url

    return () => {
      imagen.removeAttribute('src')
      URL.revokeObjectURL(url)
    }
  }, [archivo, esImagen])

  return (
    <div className="ufp-file">
      {esImagen ? (
        <img
          ref={imagenRef}
          className="ufp-file-preview"
          alt={`Vista previa de ${archivo.name}`}
        />
      ) : (
        <span className="ufp-file-pdf">PDF</span>
      )}

      <div className="ufp-file-info">
        <strong title={archivo.name}>
          {archivo.name}
        </strong>

        <small>
          {(archivo.size / 1024).toFixed(0)} KB
        </small>
      </div>

      <button
        type="button"
        className="ufp-file-remove"
        onClick={onQuitar}
        aria-label={`Quitar ${archivo.name}`}
      >
        Quitar
      </button>
    </div>
  )
}

export default function FormularioSolicitudInterna({
  datos,
  catalogos,
  usuario,
  experto = false,
  ocupado = false,
  archivos = [],
  onChange,
  onSeleccionarArchivos,
  onQuitarArchivo,
  onSubmit,
}) {
  const idArchivos = useId()

  const prioridades = catalogos?.prioridades || []
  const sistemas = catalogos?.sistemas || []

  return (
    <section className="uf-card uf-propuesta">
      {/* CABECERA */}

      <div className="ufp-hero">
        <div className="ufp-hero-content">
          <span className="ufp-eyebrow">
            ENVÍO · 01 / 06
          </span>

          <h2>
            {experto
              ? 'Nueva solicitud técnica'
              : 'Nueva propuesta de cambio'}
          </h2>

          <p>
            Completa los datos de tu solicitud.
          </p>
        </div>

        <div className="ufp-destination">
          <span className="ufp-destination-dot" />
          Destino: Comité
        </div>
      </div>

      {/* INFORMACION GENERAL */}

      <div className="ufp-summary">
        <div>
          <span>Solicitante</span>
          <strong>
            {usuario?.nombre || 'Usuario actual'}
          </strong>
        </div>

        <div>
          <span>Fecha</span>
          <strong>
            {new Date().toLocaleDateString('es-EC')}
          </strong>
        </div>

        <div>
          <span>Referencia</span>
          <strong>Automática</strong>
        </div>
      </div>

      <form
        className="uf-form ufp-form"
        onSubmit={onSubmit}
      >
        {/* ========================================
            1. INFORMACION
        ======================================== */}

        <div className="ufp-section">
          <EncabezadoSeccion
            numero="01"
            titulo="Información de la solicitud"
          />

          <div className="ufp-fields">
            <label className="ufp-field">
              <span className="ufp-label">
                Título de la solicitud
                <span className="ufp-required"> *</span>
              </span>

              <input
                type="text"
                className="form-control ufp-control"
                name="asunto"
                required
                maxLength={200}
                value={datos.asunto ?? ''}
                onChange={onChange}
                placeholder="Ej. Agregar filtros en la búsqueda de viajes"
              />
            </label>

            <div className="ufp-two-columns">
              {!experto && (
                <label className="ufp-field">
                  <span className="ufp-label">
                    Sistema o proyecto
                    <span className="ufp-required"> *</span>
                  </span>

                  <select
                    className="form-select ufp-control"
                    name="idSistema"
                    value={datos.idSistema ?? ''}
                    onChange={onChange}
                    required
                  >
                    <option value="">
                      Selecciona un sistema
                    </option>

                    {sistemas.map((sistema) => (
                      <option
                        key={sistema.id}
                        value={sistema.id}
                      >
                        {sistema.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="ufp-field">
                <span className="ufp-label">
                  Módulo relacionado
                  <span className="ufp-optional">Opcional</span>
                </span>

                <input
                  className="form-control ufp-control"
                  name="moduloAfectado"
                  maxLength={150}
                  value={datos.moduloAfectado ?? ''}
                  onChange={onChange}
                  placeholder="Ej. Reservas, pagos o nuevo módulo"
                />
              </label>
            </div>

            <CampoTexto
              titulo="Descripción del cambio"
              nombre="descripcion"
              valor={datos.descripcion}
              onChange={onChange}
              filas={4}
              maxLength={4000}
              minLength={10}
              requerido
              placeholder="Describe qué necesitas cambiar o incorporar."
            />

            <CampoTexto
              titulo="Justificación"
              nombre="razon"
              valor={datos.razon}
              onChange={onChange}
              filas={3}
              maxLength={500}
              requerido
              placeholder="¿Por qué es necesario?"
            />

            <div className="ufp-two-columns">
              <CampoTexto
                titulo="Situación actual"
                nombre="afectacionActual"
                valor={datos.afectacionActual}
                onChange={onChange}
                maxLength={1000}
                placeholder="¿Qué ocurre actualmente?"
              />

              <CampoTexto
                titulo="Estado deseado"
                nombre="estadoDeseado"
                valor={datos.estadoDeseado}
                onChange={onChange}
                maxLength={2000}
                placeholder="¿Qué resultado esperas?"
              />
            </div>
          </div>
        </div>

        {/* ========================================
            2. CLASIFICACION
        ======================================== */}

        <div className="ufp-section">
          <EncabezadoSeccion
            numero="02"
            titulo="Clasificación"
          />

          <div className="ufp-fields">
            <GrupoOpciones
              titulo="Tipo de mantenimiento"
              nombre="tipoMantenimiento"
              valor={datos.tipoMantenimiento}
              opciones={MANTENIMIENTOS}
              onChange={onChange}
              requerido
            />

            {!experto && (
              <GrupoOpciones
                titulo="Tipo de cambio ITIL"
                nombre="codigoTipoCambio"
                valor={
                  datos.codigoTipoCambio || 'NORMAL'
                }
                opciones={TIPOS_ITIL}
                onChange={onChange}
                requerido
              />
            )}

            <div className="ufp-two-columns">
              <label className="ufp-field">
                <span className="ufp-label">
                  Prioridad
                  <span className="ufp-required"> *</span>
                </span>

                <select
                  className="form-select ufp-control"
                  name="idPrioridad"
                  value={datos.idPrioridad ?? ''}
                  onChange={onChange}
                  required
                >
                  <option value="">
                    Selecciona una prioridad
                  </option>

                  {prioridades.map((prioridad) => (
                    <option
                      key={prioridad.id}
                      value={prioridad.id}
                    >
                      {prioridad.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <label className="ufp-field">
                <span className="ufp-label">
                  Fecha deseada
                  <span className="ufp-optional">
                    Opcional
                  </span>
                </span>

                <input
                  type="date"
                  className="form-control ufp-control"
                  name="fechaLimite"
                  value={datos.fechaLimite ?? ''}
                  onChange={onChange}
                />
              </label>
            </div>
          </div>
        </div>

        {/* ========================================
            3. DATOS ADICIONALES
        ======================================== */}

        <details className="ufp-extra">
          <summary>
            <span>
              <strong>Detalles adicionales</strong>
              <small>Información opcional</small>
            </span>

            <span
              className="ufp-expand-icon"
              aria-hidden="true"
            >
              +
            </span>
          </summary>

          <div className="ufp-extra-content">
            <label className="ufp-field">
              <span className="ufp-label">
                Versión actual
              </span>

              <input
                className="form-control ufp-control"
                name="versionSoftware"
                maxLength={50}
                value={datos.versionSoftware ?? ''}
                onChange={onChange}
                placeholder="Ej. 1.2.0"
              />
            </label>

            <CampoTexto
              titulo="Consecuencia de no realizar el cambio"
              nombre="consecuenciaNoHacer"
              valor={datos.consecuenciaNoHacer}
              onChange={onChange}
              filas={3}
              maxLength={1000}
            />
          </div>
        </details>

        {/* ========================================
            4. EVIDENCIAS
        ======================================== */}

        <div className="ufp-section">
          <EncabezadoSeccion
            numero="03"
            titulo="Evidencias"
            subtitulo="PDF o imágenes, hasta 3 archivos de 5 MB."
          />

          <div className="ufp-upload">
            <span className="ufp-upload-icon">
              <Clip />
            </span>

            <div className="ufp-upload-content">
              <label
                htmlFor={idArchivos}
                className="ufp-upload-title"
              >
                Adjuntar archivos
              </label>

              <span>
                Puedes seleccionar varios archivos.
              </span>
            </div>

            <input
              id={idArchivos}
              type="file"
              className="ufp-file-input"
              accept=".png,.jpg,.jpeg,.pdf"
              multiple
              disabled={ocupado}
              onChange={(evento) => {
                onSeleccionarArchivos(
                  Array.from(
                    evento.target.files || []
                  )
                )

                evento.target.value = ''
              }}
            />
          </div>

          {archivos.length > 0 && (
            <div className="ufp-files-list">
              {archivos.map((archivo, indice) => (
                <ArchivoSeleccionado
                  key={`${archivo.name}-${indice}`}
                  archivo={archivo}
                  onQuitar={() =>
                    onQuitarArchivo(indice)
                  }
                />
              ))}
            </div>
          )}
        </div>

        {/* ========================================
            ENVIO
        ======================================== */}

        <div className="ufp-footer">
          <div className="ufp-footer-info">
            <span className="ufp-footer-mark">✓</span>
            <div>
              <strong>Listo para enviar</strong>
              <small>
                La solicitud llegará al comité.
              </small>
            </div>
          </div>

          <button
            className="ufp-submit"
            type="submit"
            disabled={
              ocupado ||
              !prioridades.length ||
              (!experto && !sistemas.length)
            }
          >
            <span>
              {ocupado
                ? 'Guardando…'
                : 'Enviar al comité'}
            </span>

            {!ocupado && <Flecha />}
          </button>
        </div>
      </form>
    </section>
  )
}
