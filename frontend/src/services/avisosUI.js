const EVENTO = 'utaflow:aviso-global'

export function mostrarAviso({
  tipo = 'exito',
  titulo = 'Operación completada',
  mensaje = '',
}) {
  window.dispatchEvent(
    new CustomEvent(EVENTO, {
      detail: {
        tipo,
        titulo,
        mensaje,
      },
    })
  )
}

export function confirmarAccion({
  titulo = 'Confirmar operación',
  mensaje = '¿Deseas continuar?',
  textoConfirmar = 'Confirmar',
  peligro = false,
}) {
  return new Promise((resolver) => {
    window.dispatchEvent(
      new CustomEvent(EVENTO, {
        detail: {
          tipo: 'confirmacion',
          titulo,
          mensaje,
          textoConfirmar,
          peligro,
          resolver,
        },
      })
    )
  })
}

export { EVENTO }