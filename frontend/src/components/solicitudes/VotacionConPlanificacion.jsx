
import { useEffect, useState } from 'react'
import { apiAutenticada } from '../../services/authService.js'
import PanelLateralSolicitud from './PanelLateralSolicitud.jsx'

export default function VotacionConPlanificacion(props) {
  const idSolicitud = props.detalle?.solicitud?.id
  const ronda = props.detalle?.solicitud?.ronda

  const etapaAprobacion = Boolean(props.puedeVotar)

  const llave = `${idSolicitud ?? ''}:${ronda ?? ''}`

  const [consulta, setConsulta] = useState(null)
  const [actualizacion, setActualizacion] = useState(0)

  // =====================================================
  // CONSULTAR PLANIFICACION DE LA RONDA ACTUAL
  // =====================================================

  useEffect(() => {
    if (!etapaAprobacion || !idSolicitud) return

    let activo = true

    async function verificar() {
      try {
        const plan = await apiAutenticada(
          `/api/solicitudes-internas/${idSolicitud}/planificacion`
        )

        if (!activo) return

        setConsulta({
          llave,
          estado: plan.estadoPlan || 'SIN_PLAN',
          rondaServidor: Number(plan.ronda),
          error: false,
        })
      } catch {
        if (activo) {
          setConsulta({
            llave,
            estado: '',
            error: true,
          })
        }
      }
    }

    void verificar()

    // Comprueba nuevas actualizaciones del comite.
    const intervalo = window.setInterval(
      verificar,
      15000
    )

    return () => {
      activo = false
      window.clearInterval(intervalo)
    }
  }, [
    etapaAprobacion,
    idSolicitud,
    llave,
    actualizacion,
  ])

  // =====================================================
  // VALIDAR QUE SEA EL PLAN DE ESTA RONDA
  // =====================================================

  const vigente = consulta?.llave === llave

  const lista =
    vigente &&
    !consulta.error &&
    consulta.estado === 'LISTO' &&
    consulta.rondaServidor === Number(ronda)

  // =====================================================
  // INTERFAZ
  // =====================================================

  return (
    <div className="uf-votacion-planificada">
      {etapaAprobacion && !lista && (
        <div
          className="uf-card"
          style={{
            marginBottom: 12,
            padding: 16,
          }}
          role="status"
        >
          <strong>Planificación pendiente</strong>

          <p
            style={{
              margin: '8px 0 12px',
              fontSize: 13,
            }}
          >
            {!vigente
              ? 'Comprobando la planificación…'
              : consulta.error
                ? 'No se pudo verificar la planificación.'
                : consulta.estado === 'BORRADOR'
                  ? 'El comité debe marcar la planificación como lista antes de votar.'
                  : 'Completa la planificación antes de iniciar la votación.'}
          </p>

          <button
            type="button"
            className="btn btn-sm btn-outline-primary"
            onClick={() =>
              setActualizacion((valor) => valor + 1)
            }
          >
            Actualizar estado
          </button>
        </div>
      )}

      <PanelLateralSolicitud
        {...props}
        puedeVotar={etapaAprobacion && lista}
      />
    </div>
  )
}
