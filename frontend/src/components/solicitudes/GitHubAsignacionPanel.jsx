import { useEffect, useState } from 'react'
import { apiAutenticada } from '../../services/authService.js'
import { AvatarGitHub, Paginador } from './AuditoriaUI.jsx'

import './AuditoriaModulo.css'

const BASE = '/api/github/asignaciones'

export default function GitHubAsignacionPanel({
  idSolicitud,
  estado,
}) {
  const [asignacion, setAsignacion] = useState(null)
  const [opciones, setOpciones] = useState(null)
  const [idDesarrollador, setIdDesarrollador] = useState('')
  const [loginGitHub, setLoginGitHub] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [pagina, setPagina] = useState(1)
  const [cargando, setCargando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')

  useEffect(() => {
    let activo = true

    Promise.allSettled([
      apiAutenticada(`${BASE}/${idSolicitud}`),
      apiAutenticada(`${BASE}/opciones`),
    ]).then(([registro, datos]) => {
      if (!activo) return

      if (registro.status === 'fulfilled') {
        setAsignacion(registro.value.asignacion || null)
      } else {
        setError(
          registro.reason?.message ||
            'No se pudo consultar la asignación.'
        )
      }

      if (datos.status === 'fulfilled') {
        setOpciones(datos.value)
      } else if (estado === 'APROBADA') {
        setError(
          datos.reason?.message ||
            'No se pudieron consultar los colaboradores.'
        )
      }

      setCargando(false)
    })

    return () => {
      activo = false
    }
  }, [idSolicitud, estado])

  const cuentas = opciones?.cuentas || []
  const desarrolladores = opciones?.desarrolladores || []

  const seleccionado = desarrolladores.find(
    (u) => String(u.id) === idDesarrollador
  )

  const disponibles = cuentas.filter((cuenta) => {
    const pertenece =
      !seleccionado?.gitHubId ||
      String(seleccionado.gitHubId) === String(cuenta.id)

    return pertenece &&
      cuenta.login.toLowerCase().includes(
        busqueda.trim().toLowerCase()
      )
  })

  const tamano = 6

  const actual = Math.min(
    pagina,
    Math.max(1, Math.ceil(disponibles.length / tamano))
  )

  const visibles = disponibles.slice(
    (actual - 1) * tamano,
    actual * tamano
  )

  function cambiarDesarrollador(valor) {
    setIdDesarrollador(valor)
    setBusqueda('')
    setPagina(1)

    const persona = desarrolladores.find(
      (u) => String(u.id) === valor
    )

    const cuenta = cuentas.find(
      (c) =>
        String(c.id) === String(persona?.gitHubId)
    )

    setLoginGitHub(cuenta?.login || '')
  }

  async function asignar(e) {
    e.preventDefault()

    setOcupado(true)
    setError('')
    setMensaje('')

    try {
      const resultado = await apiAutenticada(
        `${BASE}/${idSolicitud}`,
        {
          method: 'POST',
          body: {
            idDesarrollador: Number(idDesarrollador),
            loginGitHub,
          },
        }
      )

      setAsignacion(resultado.asignacion)
      setMensaje(resultado.mensaje)
    } catch (e) {
      setError(e.message)
    } finally {
      setOcupado(false)
    }
  }

  const cuentaAsignada = cuentas.find(
    (c) => String(c.id) === String(asignacion?.gitHubId)
  )

  return (
    <section className="ua-box">
      <div className="ua-heading">
        <div>
          <h3 className="h5 mb-1">
            Desarrollo y asignación
          </h3>

          <small className="text-muted">
            Responsable del cambio y su cuenta GitHub
          </small>
        </div>

        <span className={`badge ${
          asignacion ? 'bg-success' : 'bg-secondary'
        }`}>
          {asignacion ? 'Asignado' : estado}
        </span>
      </div>

      {cargando && (
        <p className="text-muted">
          Cargando colaboradores...
        </p>
      )}

      {error && (
        <div className="alert alert-danger">{error}</div>
      )}

      {mensaje && (
        <div className="alert alert-success">{mensaje}</div>
      )}

      {asignacion && (
        <>
          <div className="ua-person">
            <AvatarGitHub
              src={cuentaAsignada?.avatarUrl}
              nombre={asignacion.loginGitHub}
              size={62}
            />

            <div>
              <strong>{asignacion.desarrollador}</strong>

              <small className="d-block text-muted">
                @{asignacion.loginGitHub}
              </small>

              <small className="d-block">
                {asignacion.codigoCambio}
              </small>
            </div>
          </div>

          <div className="ua-detail mt-3">
            {[
              ['Repositorio', asignacion.repositorio],
              ['Asignado por', asignacion.asignadoPor],
              [
                'Fecha de asignación',
                new Date(
                  asignacion.fechaAsignacion
                ).toLocaleString('es-EC'),
              ],
            ].map(([nombre, valor]) => (
              <div key={nombre}>
                <small className="d-block text-muted">
                  {nombre}
                </small>

                <strong>{valor}</strong>
              </div>
            ))}
          </div>

          <p className="small text-muted mt-3 mb-0">
            La asignación está registrada. La creación
            del issue y la rama será la siguiente etapa.
          </p>
        </>
      )}

      {!cargando &&
        !asignacion &&
        estado === 'APROBADA' &&
        opciones && (
          <form onSubmit={asignar}>
            <label className="ua-filter mb-3">
              <span>Desarrollador de UTAFLOW</span>

              <select
                className="form-select"
                value={idDesarrollador}
                onChange={(e) =>
                  cambiarDesarrollador(e.target.value)
                }
                disabled={ocupado}
                required
              >
                <option value="">Seleccionar integrante</option>

                {desarrolladores.map((u) => (
                  <option value={u.id} key={u.id}>
                    {u.nombre} ({u.rol})
                  </option>
                ))}
              </select>
            </label>

            {idDesarrollador && (
              <>
                <label className="ua-filter mb-3">
                  <span>Buscar colaborador de GitHub</span>

                  <input
                    className="form-control"
                    placeholder="Buscar por nombre de usuario"
                    value={busqueda}
                    onChange={(e) => {
                      setBusqueda(e.target.value)
                      setPagina(1)
                    }}
                  />
                </label>

                <div className="ua-cards">
                  {visibles.map((cuenta) => (
                    <button
                      type="button"
                      key={cuenta.id}
                      className={`ua-person ${
                        loginGitHub === cuenta.login
                          ? 'selected'
                          : ''
                      }`}
                      aria-pressed={
                        loginGitHub === cuenta.login
                      }
                      disabled={ocupado}
                      onClick={() =>
                        setLoginGitHub(cuenta.login)
                      }
                    >
                      <AvatarGitHub
                        src={cuenta.avatarUrl}
                        nombre={cuenta.login}
                        size={48}
                      />

                      <div>
                        <strong>@{cuenta.login}</strong>

                        <small className="d-block text-muted">
                          {loginGitHub === cuenta.login
                            ? 'Seleccionado'
                            : 'Colaborador asignable'}
                        </small>
                      </div>
                    </button>
                  ))}
                </div>

                {!disponibles.length && (
                  <p className="text-muted small">
                    No existen cuentas disponibles
                    para esta selección.
                  </p>
                )}

                <Paginador
                  total={disponibles.length}
                  pagina={actual}
                  tamano={tamano}
                  onChange={setPagina}
                />

                <p className="small text-muted mt-3">
                  Comprueba que la cuenta seleccionada
                  corresponde al integrante de UTAFLOW.
                </p>
              </>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              disabled={
                ocupado ||
                !idDesarrollador ||
                !loginGitHub
              }
            >
              {ocupado
                ? 'Guardando...'
                : 'Asignar desarrollador'}
            </button>
          </form>
        )}

      {!cargando &&
        !asignacion &&
        estado !== 'APROBADA' && (
          <p className="text-muted small">
            No existe asignación registrada.
          </p>
        )}
    </section>
  )
}
