import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'

import { apiAutenticada } from '../../services/authService.js'
import {
  mostrarAviso,
  confirmarAccion,
} from '../../services/avisosUI.js'

import './PlanificacionComite.css'

const VACIO = {
  impacto: '',
  riesgos: '',
  serviciosAfectados: '',
  dependencias: '',
  horasEstimadas: '',
  costoEstimado: '',
  ambientePrevisto: '',
  bdAfectada: false,
  planRollout: '',
  planBackout: '',
  planPruebas: '',
  criteriosAceptacion: '',
}

function prepararDatos(respuesta) {
  return Object.fromEntries(
    Object.keys(VACIO).map((campo) => [
      campo,
      respuesta[campo] ?? VACIO[campo],
    ])
  )
}

function Campo({
  titulo,
  nombre,
  valor,
  cambiar,
  filas = 3,
  limite = 2000,
}) {
  return (
    <label className="ufplan-field">
      <span>{titulo}</span>

      <textarea
        className="form-control"
        name={nombre}
        rows={filas}
        maxLength={limite}
        value={valor ?? ''}
        onChange={cambiar}
      />
    </label>
  )
}

export default function PlanificacionComite({
  idSolicitud,
  ronda,
}) {
  const [datos, setDatos] = useState({ ...VACIO })
  const [revision, setRevision] = useState(0)
  const [estadoPlan, setEstadoPlan] = useState('SIN_PLAN')
  const [puedeEditar, setPuedeEditar] = useState(false)
  const [informacion, setInformacion] = useState(null)

  const [cargando, setCargando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [sucio, setSucio] = useState(false)
  const [nuevaVersion, setNuevaVersion] = useState(false)
  const [errorInicial, setErrorInicial] = useState('')

  const revisionRef = useRef(0)
  const sucioRef = useRef(false)

  const ruta =
    `/api/solicitudes-internas/${idSolicitud}/planificacion`

  // =====================================================
  // APLICAR DATOS DEL SERVIDOR
  // =====================================================

  const aplicar = useCallback((respuesta) => {
    const nuevaRevision = Number(
      respuesta.revision ?? 0
    )

    setDatos(prepararDatos(respuesta))
    setRevision(nuevaRevision)
    revisionRef.current = nuevaRevision

    setEstadoPlan(
      respuesta.estadoPlan || 'SIN_PLAN'
    )

    setPuedeEditar(Boolean(respuesta.puedeEditar))
    setInformacion(respuesta)

    setSucio(false)
    sucioRef.current = false
    setNuevaVersion(false)
  }, [])

  // =====================================================
  // CARGA Y CONSULTA PERIODICA
  // =====================================================

  useEffect(() => {
    let activo = true

    async function consultar(inicial = false) {
      try {
        const respuesta = await apiAutenticada(
          `/api/solicitudes-internas/${idSolicitud}/planificacion`
        )

        if (!activo) return

        const revisionRemota = Number(
          respuesta.revision ?? 0
        )

        if (
          inicial ||
          (!sucioRef.current &&
            revisionRemota !== revisionRef.current)
        ) {
          aplicar(respuesta)
        } else {
          setInformacion(respuesta)
          setPuedeEditar(
            Boolean(respuesta.puedeEditar)
          )

          if (
            sucioRef.current &&
            revisionRemota !== revisionRef.current
          ) {
            setNuevaVersion(true)
          }
        }
      } catch (e) {
        if (activo && inicial) {
          setErrorInicial(
            e.message || 'No se pudo cargar la planificación.'
          )
        }
      } finally {
        if (activo && inicial) {
          setCargando(false)
        }
      }
    }

    void consultar(true)

    const intervalo = window.setInterval(
      () => void consultar(false),
      15000
    )

    return () => {
      activo = false
      window.clearInterval(intervalo)
    }
  }, [idSolicitud, ronda, aplicar])

  // =====================================================
  // MODIFICAR FORMULARIO
  // =====================================================

  function cambiar(evento) {
    const { name, type, checked, value } = evento.target

    setDatos((anterior) => ({
      ...anterior,
      [name]: type === 'checkbox'
        ? checked
        : value,
    }))

    sucioRef.current = true
    setSucio(true)
  }

  // =====================================================
  // ACTUALIZAR VERSION COMPARTIDA
  // =====================================================

  async function actualizarPlan() {
    if (ocupado) return

    if (sucioRef.current) {
      const continuar = await confirmarAccion({
        titulo: 'Actualizar planificación',
        mensaje:
          'Tienes cambios sin guardar. ' +
          'Al recargar se mostrarán los datos ' +
          'guardados por el comité.',
        textoConfirmar: 'Recargar',
      })

      if (!continuar) return
    }

    setOcupado(true)

    try {
      const respuesta = await apiAutenticada(ruta)
      aplicar(respuesta)

      mostrarAviso({
        titulo: 'Planificación actualizada',
        mensaje: 'Estás viendo la versión más reciente.',
      })
    } catch (e) {
      mostrarAviso({
        tipo: 'error',
        titulo: 'No se pudo actualizar',
        mensaje: e.message,
      })
    } finally {
      setOcupado(false)
    }
  }

  // =====================================================
  // COPIAR BORRADOR PARA CONSERVARLO
  // =====================================================

  async function copiarBorrador() {
    const contenido = Object.entries(datos)
      .map(([campo, valor]) => `${campo}: ${valor}`)
      .join('\n\n')

    try {
      await navigator.clipboard.writeText(contenido)

      mostrarAviso({
        titulo: 'Borrador copiado',
        mensaje:
          'Puedes conservar tus notas antes de recargar.',
      })
    } catch {
      mostrarAviso({
        tipo: 'error',
        titulo: 'No se pudo copiar',
        mensaje:
          'Selecciona y copia tus campos manualmente.',
      })
    }
  }

  // =====================================================
  // GUARDAR CON REVISION ESPERADA
  // =====================================================

  async function guardar(modo) {
    if (ocupado || !puedeEditar) return

    if (nuevaVersion) {
      mostrarAviso({
        tipo: 'error',
        titulo: 'Hay una versión más reciente',
        mensaje:
          'Otro integrante modificó el plan. ' +
          'Copia tus cambios antes de recargar.',
      })
      return
    }

    if (modo === 'LISTO') {
      const obligatorios = [
        ['impacto', 'impacto', 1],
        ['riesgos', 'riesgos', 10],
        ['planRollout', 'plan de implementación', 10],
        ['planBackout', 'plan de reversión', 10],
        ['planPruebas', 'plan de pruebas', 10],
        ['criteriosAceptacion', 'criterios de aceptación', 10],
      ]

      const falta = obligatorios.find(
        ([campo, , minimo]) =>
          String(datos[campo] ?? '').trim().length < minimo
      )

      if (falta) {
        mostrarAviso({
          tipo: 'error',
          titulo: 'Faltan datos',
          mensaje: `Completa ${falta[1]} para finalizar.`,
        })
        return
      }
    }

    setOcupado(true)

    try {
      const respuesta = await apiAutenticada(
        ruta,
        {
          method: 'PUT',
          body: {
            ...datos,

            revisionEsperada: revision,
            estadoPlan: modo,

            impacto: datos.impacto || null,

            ambientePrevisto:
              datos.ambientePrevisto || null,

            horasEstimadas:
              datos.horasEstimadas === ''
                ? null
                : Number(datos.horasEstimadas),

            costoEstimado:
              datos.costoEstimado === ''
                ? null
                : Number(datos.costoEstimado),
          },
        }
      )

      const revisionGuardada = Number(
        respuesta.revision
      )

      setRevision(revisionGuardada)
      revisionRef.current = revisionGuardada

      setEstadoPlan(modo)
      setSucio(false)
      sucioRef.current = false
      setNuevaVersion(false)

      // Se vuelve a leer quien realizo la edicion.
      const actualizado = await apiAutenticada(ruta)
      setInformacion(actualizado)
      setPuedeEditar(Boolean(actualizado.puedeEditar))

      if (
        Number(actualizado.revision) !== revisionGuardada
      ) {
        setNuevaVersion(true)
      }

      mostrarAviso({
        titulo: modo === 'LISTO'
          ? 'Planificación lista'
          : 'Borrador guardado',
        mensaje:
          'Los cambios quedaron registrados ' +
          'en el historial del comité.',
      })
    } catch (e) {
      if (e.status === 409) {
        setNuevaVersion(true)

        mostrarAviso({
          tipo: 'error',
          titulo: 'La planificación cambió',
          mensaje:
            'Otro integrante modificó el plan o ' +
            'la votación ya comenzó. ' +
            'Tus campos permanecen en pantalla.',
        })
      } else {
        mostrarAviso({
          tipo: 'error',
          titulo: 'No se pudo guardar',
          mensaje: e.message,
        })
      }
    } finally {
      setOcupado(false)
    }
  }

  // =====================================================
  // PRESENTACION
  // =====================================================

  if (cargando) {
    return (
      <section className="ufplan-card">
        Cargando planificación…
      </section>
    )
  }

  if (errorInicial) {
    return (
      <section className="ufplan-card">
        <p>{errorInicial}</p>

        <button
          type="button"
          className="btn btn-outline-primary"
          onClick={() => window.location.reload()}
        >
          Reintentar
        </button>
      </section>
    )
  }

  return (
    <section className="ufplan-card">
      <div className="ufplan-head">
        <div>
          <span className="ufplan-eyebrow">
            ETAPA 02
          </span>

          <h2>Planificación</h2>

          <p>Evaluación y preparación del cambio.</p>
        </div>

        <span className="ufplan-status">
          {estadoPlan === 'LISTO'
            ? 'Lista'
            : estadoPlan === 'BORRADOR'
              ? 'Borrador'
              : 'Sin iniciar'}
        </span>
      </div>

      <div className="ufplan-note">
        <strong>Revisión {revision}</strong>

        {' · '}

        {informacion?.editadoPor
          ? `Editado por ${informacion.editadoPor}`
          : 'Sin ediciones previas'}

        {sucio && ' · Cambios sin guardar'}
      </div>

      {nuevaVersion && (
        <div className="ufplan-note">
          <strong>Hay cambios nuevos del comité.</strong>

          <p>
            Puedes copiar tu borrador y consultar
            la última versión antes de continuar.
          </p>

          <div className="ufplan-actions">
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={copiarBorrador}
            >
              Copiar mis campos
            </button>

            <button
              type="button"
              className="btn btn-primary"
              onClick={actualizarPlan}
            >
              Recargar versión
            </button>
          </div>
        </div>
      )}

      {!puedeEditar && (
        <p className="ufplan-note">
          {informacion?.tieneVotos ||
          informacion?.tieneDecision
            ? 'La votación ya comenzó. El plan está en modo consulta.'
            : 'Planificación en modo consulta.'}
        </p>
      )}

      <fieldset
        className="ufplan-form"
        disabled={!puedeEditar || ocupado}
      >
        <div className="ufplan-group">
          <h3>Evaluación del cambio</h3>

          <div className="ufplan-grid">
            <label className="ufplan-field">
              <span>Impacto</span>

              <select
                className="form-select"
                name="impacto"
                value={datos.impacto}
                onChange={cambiar}
              >
                <option value="">Seleccionar</option>
                <option value="BAJO">Bajo</option>
                <option value="MEDIO">Medio</option>
                <option value="ALTO">Alto</option>
              </select>
            </label>

            <label className="ufplan-field">
              <span>Ambiente previsto</span>

              <select
                className="form-select"
                name="ambientePrevisto"
                value={datos.ambientePrevisto}
                onChange={cambiar}
              >
                <option value="">Sin definir</option>
                <option value="DESARROLLO">Desarrollo</option>
                <option value="PRUEBAS">Pruebas</option>
                <option value="PRODUCCION">Producción</option>
              </select>
            </label>

            <label className="ufplan-field">
              <span>Horas estimadas</span>

              <input
                className="form-control"
                type="number"
                name="horasEstimadas"
                min="0"
                step="0.25"
                value={datos.horasEstimadas}
                onChange={cambiar}
              />
            </label>

            <label className="ufplan-field">
              <span>Costo estimado (USD)</span>

              <input
                className="form-control"
                type="number"
                name="costoEstimado"
                min="0"
                step="0.01"
                value={datos.costoEstimado}
                onChange={cambiar}
              />
            </label>
          </div>

          <label className="ufplan-check">
            <input
              type="checkbox"
              name="bdAfectada"
              checked={Boolean(datos.bdAfectada)}
              onChange={cambiar}
            />
            Afecta la base de datos
          </label>

          <Campo
            titulo="Riesgos identificados"
            nombre="riesgos"
            valor={datos.riesgos}
            cambiar={cambiar}
          />

          <Campo
            titulo="Servicios afectados"
            nombre="serviciosAfectados"
            valor={datos.serviciosAfectados}
            cambiar={cambiar}
            filas={2}
            limite={500}
          />

          <Campo
            titulo="Dependencias"
            nombre="dependencias"
            valor={datos.dependencias}
            cambiar={cambiar}
            filas={2}
            limite={1500}
          />
        </div>

        <div className="ufplan-group">
          <h3>Planes de trabajo</h3>

          <Campo
            titulo="Plan de implementación (rollout)"
            nombre="planRollout"
            valor={datos.planRollout}
            cambiar={cambiar}
            filas={4}
            limite={4000}
          />

          <Campo
            titulo="Plan de reversión (backout)"
            nombre="planBackout"
            valor={datos.planBackout}
            cambiar={cambiar}
            filas={4}
            limite={4000}
          />
        </div>

        <div className="ufplan-group">
          <h3>Validación</h3>

          <Campo
            titulo="Plan de pruebas"
            nombre="planPruebas"
            valor={datos.planPruebas}
            cambiar={cambiar}
            filas={4}
            limite={4000}
          />

          <Campo
            titulo="Criterios de aceptación"
            nombre="criteriosAceptacion"
            valor={datos.criteriosAceptacion}
            cambiar={cambiar}
            filas={3}
          />
        </div>
      </fieldset>

      {puedeEditar && (
        <div className="ufplan-actions mt-3">
          <button
            type="button"
            className="btn btn-outline-secondary"
            disabled={ocupado}
            onClick={actualizarPlan}
          >
            Actualizar plan
          </button>

          <button
            type="button"
            className="btn btn-outline-primary"
            disabled={ocupado || nuevaVersion}
            onClick={() => guardar('BORRADOR')}
          >
            Guardar borrador
          </button>

          <button
            type="button"
            className="btn btn-primary"
            disabled={ocupado || nuevaVersion}
            onClick={() => guardar('LISTO')}
          >
            Marcar planificación lista
          </button>
        </div>
      )}

      {!puedeEditar && sucio && (
        <div className="ufplan-actions mt-3">
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={copiarBorrador}
          >
            Copiar mis campos
          </button>
        </div>
      )}
    </section>
  )
}