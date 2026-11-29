import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { EVENTO } from '../../services/avisosUI.js'
import './AvisosGlobales.css'

export default function AvisosGlobales() {
  const [aviso, setAviso] = useState(null)
  const resolverRef = useRef(null)
  const dialogoRef = useRef(null)

  useEffect(() => {
    function recibir(evento) {
      const nuevo = evento.detail
      if (!nuevo) return

      if (resolverRef.current) {
        resolverRef.current(false)
        resolverRef.current = null
      }

      if (
        nuevo.tipo === 'confirmacion' &&
        typeof nuevo.resolver === 'function'
      ) {
        resolverRef.current = nuevo.resolver
      }

      setAviso(nuevo)
    }

    window.addEventListener(EVENTO, recibir)

    return () => {
      window.removeEventListener(EVENTO, recibir)

      if (resolverRef.current) {
        resolverRef.current(false)
        resolverRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (!aviso) return

    dialogoRef.current?.focus()

    function manejarTecla(evento) {
      if (evento.key === 'Escape') {
        evento.preventDefault()

        if (resolverRef.current) {
          resolverRef.current(false)
          resolverRef.current = null
        }

        setAviso(null)
      }
    }

    window.addEventListener('keydown', manejarTecla)

    return () => {
      window.removeEventListener('keydown', manejarTecla)
    }
  }, [aviso])

  function cerrar(aceptado = false) {
    const resolver = resolverRef.current
    resolverRef.current = null

    if (resolver) resolver(aceptado)

    setAviso(null)
  }

  if (!aviso) return null

  const confirmacion = aviso.tipo === 'confirmacion'
  const error = aviso.tipo === 'error'
  const peligro = confirmacion && aviso.peligro

  return createPortal(
    <div className="ufav-overlay">
      <div
        ref={dialogoRef}
        className="ufav-dialogo"
        role={confirmacion ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby="ufav-titulo"
        aria-describedby="ufav-mensaje"
        tabIndex={-1}
      >
        <div
          className={
            'ufav-icono ' +
            (error || peligro ? 'ufav-icono-aviso' : '')
          }
          aria-hidden="true"
        >
          {error || peligro ? '!' : confirmacion ? '?' : '✓'}
        </div>

        <h2 id="ufav-titulo">
          {aviso.titulo}
        </h2>

        <p id="ufav-mensaje">
          {aviso.mensaje}
        </p>

        <div className="ufav-acciones">
          {confirmacion && (
            <button
              type="button"
              className="ufav-btn ufav-secundario"
              onClick={() => cerrar(false)}
            >
              Cancelar
            </button>
          )}

          <button
            type="button"
            className={
              'ufav-btn ' +
              (peligro ? 'ufav-peligro' : 'ufav-primario')
            }
            onClick={() => cerrar(true)}
          >
            {confirmacion
              ? aviso.textoConfirmar || 'Confirmar'
              : 'Entendido'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}