import { useEffect, useState } from 'react'
import { apiAutenticada } from '../../services/authService.js'

import './GitHubVinculoPerfil.css'

function GitHubIcon({ size = 22 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M8 0C3.58 0 0 3.58 0 8a8.01 8.01 0 0 0 5.47 7.59c.4.07.55-.17.55-.38 0-.19-.01-.7-.01-1.36-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.65 7.65 0 0 1 8 3.99c.68 0 1.36.09 2 .27 1.53-1.03 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.19 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  )
}

const base = '/api/auth/github'

export default function GitHubVinculoPerfil() {
  const [abierto, setAbierto] = useState(false)
  const [perfil, setPerfil] = useState(null)
  const [flujo, setFlujo] = useState(null)
  const [codigo, setCodigo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    apiAutenticada(`${base}/vinculo`, {
      signal: controller.signal,
    })
      .then((datos) => {
        if (!controller.signal.aborted) {
          setPerfil(datos)
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err.message)
        }
      })

    return () => controller.abort()
  }, [])

  async function consultar() {
    const datos = await apiAutenticada(`${base}/vinculo`)
    setPerfil(datos)
  }

  async function refrescar() {
    setOcupado(true)
    setError('')

    try {
      await consultar()
    } catch (err) {
      setError(err.message)
    } finally {
      setOcupado(false)
    }
  }

  async function iniciar() {
    setOcupado(true)
    setError('')
    setMensaje('')
    setCodigo('')
    setFlujo(null)

    try {
      const datos = await apiAutenticada(
        `${base}/iniciar`,
        { method: 'POST' }
      )

      if (!datos.exito) {
        setError(datos.mensaje)
        return
      }

      const url = new URL(datos.urlAutorizacion)

      if (url.origin !== 'https://github.com') {
        throw new Error(
          'La direccion de autorizacion no es valida.'
        )
      }

      setFlujo(datos)
    } catch (err) {
      setError(err.message)
    } finally {
      setOcupado(false)
    }
  }

  async function confirmar(event) {
    event.preventDefault()

    setOcupado(true)
    setError('')
    setMensaje('')

    try {
      const datos = await apiAutenticada(
        `${base}/confirmar`,
        {
          method: 'POST',
          body: {
            flujo: flujo.flujo,
            codigo: codigo.trim(),
          },
        }
      )

      if (!datos.exito) {
        setError(datos.mensaje)
        return
      }

      setMensaje(datos.mensaje)
      setFlujo(null)
      setCodigo('')

      await consultar()
    } catch (err) {
      setError(err.message)
    } finally {
      setOcupado(false)
    }
  }

  const vinculado = perfil?.vinculado === true

  return (
    <div className="uf-github-profile">
      <button
        className="uf-github-trigger"
        type="button"
        aria-expanded={abierto}
        aria-controls="uf-github-profile-panel"
        onClick={() => setAbierto((valor) => !valor)}
      >
        <GitHubIcon size={21} />

        <span>Mi GitHub</span>

        <span
          className={
            vinculado
              ? 'uf-gh-dot verified'
              : 'uf-gh-dot'
          }
        />
      </button>

      {abierto && (
        <section
          className="uf-github-panel"
          id="uf-github-profile-panel"
          aria-label="Mi perfil GitHub"
        >
          <header className="uf-gh-header">
            <div className="uf-gh-brand">
              <GitHubIcon size={27} />
            </div>

            <div className="uf-gh-heading">
              <small>IDENTIDAD DEL DESARROLLADOR</small>
              <h2>Mi cuenta GitHub</h2>
            </div>

            <button
              type="button"
              className="uf-gh-close"
              aria-label="Cerrar perfil GitHub"
              onClick={() => setAbierto(false)}
            >
              ×
            </button>
          </header>

          <div className="uf-gh-body">
            {error && (
              <div className="uf-gh-error" role="alert">
                {error}
              </div>
            )}

            {mensaje && (
              <div className="uf-gh-success" role="status">
                {mensaje}
              </div>
            )}

            {!perfil && (
              <>
                <p>Consultando identidad GitHub...</p>

                <button
                  type="button"
                  className="uf-gh-secondary"
                  disabled={ocupado}
                  onClick={refrescar}
                >
                  Actualizar
                </button>
              </>
            )}

            {perfil && vinculado && (
              <>
                <div className="uf-gh-identity">
                  <img
                    src={perfil.avatarUrl}
                    alt={`Avatar de ${perfil.login}`}
                  />

                  <div>
                    <span className="uf-gh-badge success">
                      Identidad verificada
                    </span>

                    <h3>@{perfil.login}</h3>

                    <small>
                      ID GitHub: {perfil.githubId}
                    </small>
                  </div>
                </div>

                <div className="uf-gh-repo">
                  <small>Repositorio autorizado</small>
                  <strong>{perfil.repositorio}</strong>
                </div>

                {perfil.fechaVerificacion && (
                  <p className="uf-gh-note">
                    Verificado el {
                      new Date(
                        perfil.fechaVerificacion
                      ).toLocaleString('es-EC')
                    }
                  </p>
                )}

                <a
                  href={perfil.perfilUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="uf-gh-primary"
                >
                  <GitHubIcon size={18} />
                  Ver mi perfil en GitHub
                </a>

                {!flujo && (
                  <button
                    className="uf-gh-secondary"
                    type="button"
                    onClick={iniciar}
                    disabled={ocupado}
                  >
                    Volver a verificar identidad
                  </button>
                )}
              </>
            )}

            {perfil && !vinculado && (
              <>
                <span className="uf-gh-badge pending">
                  Cuenta sin verificar
                </span>

                <p>
                  Conecta tu cuenta personal para recibir
                  asignaciones y registrar tu actividad
                  dentro del proyecto.
                </p>

                <div className="uf-gh-repo">
                  <small>Repositorio del proyecto</small>
                  <strong>{perfil.repositorio}</strong>
                </div>

                {!flujo && (
                  <button
                    className="uf-gh-primary"
                    type="button"
                    onClick={iniciar}
                    disabled={ocupado}
                  >
                    <GitHubIcon size={20} />

                    {ocupado
                      ? 'Preparando autorización...'
                      : 'Vincular mi cuenta'}
                  </button>
                )}
              </>
            )}

            {flujo && (
              <form
                className="uf-gh-flow"
                onSubmit={confirmar}
              >
                <div className="uf-gh-step">
                  <span>1</span>

                  <div>
                    <strong>Autoriza en GitHub</strong>
                    <small>
                      Utiliza tu cuenta personal.
                    </small>
                  </div>
                </div>

                <a
                  href={flujo.urlAutorizacion}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="uf-gh-primary"
                >
                  <GitHubIcon size={18} />
                  Autorizar en GitHub
                </a>

                <div className="uf-gh-step">
                  <span>2</span>

                  <div>
                    <strong>Confirma tu identidad</strong>
                    <small>
                      Copia el código que aparecerá
                      después de autorizar.
                    </small>
                  </div>
                </div>

                <label htmlFor="uf-github-code">
                  Código de confirmación
                </label>

                <input
                  id="uf-github-code"
                  autoComplete="off"
                  maxLength={12}
                  value={codigo}
                  onChange={(event) =>
                    setCodigo(
                      event.target.value
                        .replace(/\s/g, '')
                        .toUpperCase()
                    )
                  }
                  placeholder="XXXXXXXXXXXX"
                  required
                />

                <button
                  className="uf-gh-primary confirm"
                  type="submit"
                  disabled={
                    ocupado ||
                    !/^[A-F0-9]{12}$/.test(codigo)
                  }
                >
                  {ocupado
                    ? 'Verificando...'
                    : 'Confirmar vinculación'}
                </button>

                <button
                  className="uf-gh-secondary"
                  type="button"
                  onClick={iniciar}
                  disabled={ocupado}
                >
                  Iniciar nuevamente
                </button>

                <p className="uf-gh-note">
                  La autorización vence a los 10 minutos.
                </p>
              </form>
            )}

            <footer className="uf-gh-footer">
              Vinculación segura · UTAFLOW
            </footer>
          </div>
        </section>
      )}
    </div>
  )
}
