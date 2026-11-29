import { mostrarAviso } from './avisosUI.js'

import {
  apiAutenticada,
  subirAdjuntoInterno,
} from './authService.js'

import {
  cargarCatalogos,
} from './solicitudesPublicasService.js'

const BASE = '/api/solicitudes-internas'

// =====================================================
// COMPLETAR EL SISTEMA INTERNO
//
// El usuario experto no necesita seleccionar
// sistema ni proyecto.
//
// Si la propuesta no tiene sistema, se utiliza
// el registro interno "Por clasificar".
// =====================================================

async function prepararSolicitud(datos) {
  const solicitud = {
    ...datos,
  }

  const idSistema = Number(
    solicitud.idSistema
  )

  if (
    !Number.isInteger(idSistema) ||
    idSistema <= 0
  ) {
    const catalogos = await cargarCatalogos()

    const porClasificar = (
      catalogos?.sistemas || []
    ).find(
      (sistema) =>
        String(sistema.nombre || '')
          .trim()
          .toLocaleLowerCase('es') ===
        'por clasificar'
    )

    if (!porClasificar) {
      throw new Error(
        'No se encontró el sistema interno ' +
        '"Por clasificar". Verifica su ' +
        'configuración antes de registrar ' +
        'la solicitud.'
      )
    }

    solicitud.idSistema = Number(
      porClasificar.id
    )
  } else {
    solicitud.idSistema = idSistema
  }

  return solicitud
}

// =====================================================
// SERVICIO DE SOLICITUDES INTERNAS
// =====================================================

export const solicitudesInternasService = {
  listar() {
    return apiAutenticada(BASE)
  },

  detalle(id) {
    return apiAutenticada(`${BASE}/${id}`)
  },

  async crear(datos) {
    const solicitud = await prepararSolicitud(
      datos
    )

    return apiAutenticada(BASE, {
      method: 'POST',
      body: solicitud,
    })
  },

  subirAdjunto(id, archivo) {
    return subirAdjuntoInterno(
      id,
      archivo
    )
  },

  // ===============================================
  // DECISIONES DEL COMITE
  // ===============================================

  votar(id, voto, comentario) {
    return apiAutenticada(
      `${BASE}/${id}/voto`,
      {
        method: 'POST',
        body: {
          voto,
          comentario,
        },
      }
    )
  },

  formalizarDecision(id, datos) {
    return apiAutenticada(
      `${BASE}/${id}/decision-final`,
      {
        method: 'POST',
        body: datos,
      }
    )
  },

  // ===============================================
  // ACLARACIONES, SI EL PROCESO LAS REQUIERE
  // ===============================================

  devolver(id, destino, mensaje) {
    return apiAutenticada(
      `${BASE}/${id}/devolver`,
      {
        method: 'POST',
        body: {
          destino,
          mensaje,
        },
      }
    )
  },

  // ===============================================
  // IMPLEMENTACION
  //
  // El backend mantiene bloqueado el inicio
  // hasta que exista asignacion de desarrollador.
  // ===============================================

  ciclo(id) {
    return apiAutenticada(
      `${BASE}/${id}/ciclo`
    )
  },

  actividadGitHub(id) {
    return apiAutenticada(
      `${BASE}/${id}/github`
    )
  },

  iniciarImplementacion(id) {
    return apiAutenticada(
      `${BASE}/${id}/ciclo/iniciar`,
      {
        method: 'POST',
        body: {},
      }
    )
  },

  registrarImplementacion(id, datos) {
    return apiAutenticada(
      `${BASE}/${id}/ciclo/implementacion`,
      {
        method: 'POST',
        body: datos,
      }
    )
  },

  // ===============================================
  // REVISION
  // ===============================================

  registrarRevision(id, datos) {
    return apiAutenticada(
      `${BASE}/${id}/ciclo/revision`,
      {
        method: 'POST',
        body: datos,
      }
    )
  },

  // ===============================================
  // CIERRE
  // ===============================================

  cerrarCambio(id, datos) {
    return apiAutenticada(
      `${BASE}/${id}/ciclo/cierre`,
      {
        method: 'POST',
        body: datos,
      }
    )
  },

  // ===============================================
  // REPORTES
  // ===============================================

  reporteEstado() {
    return apiAutenticada(
      `${BASE}/reporte-estado`
    )
  },
}


// UTAFLOW_AVISOS_V1
// Confirmaciones de operaciones completadas.
// Se conservan todos los metodos originales del servicio.

const operacionesConAviso = {
  crear: {
    titulo: 'Solicitud registrada',
    mensaje: 'Tu solicitud se guardó y fue enviada al comité.',
  },
  votar: {
    titulo: 'Voto registrado',
    mensaje: 'Tu voto quedó guardado correctamente.',
  },
  formalizarDecision: {
    titulo: 'Decisión registrada',
    mensaje: 'La decisión del comité quedó formalizada.',
  },
  iniciarImplementacion: {
    titulo: 'Implementación iniciada',
    mensaje: 'El cambio pasó a implementación.',
  },
  registrarImplementacion: {
    titulo: 'Implementación guardada',
    mensaje: 'La información quedó registrada.',
  },
  registrarRevision: {
    titulo: 'Revisión guardada',
    mensaje: 'Los resultados quedaron registrados.',
  },
  cerrarCambio: {
    titulo: 'Cambio cerrado',
    mensaje: 'El cierre se registró correctamente.',
  },
}

for (const [nombre, aviso] of Object.entries(operacionesConAviso)) {
  const operacionOriginal = solicitudesInternasService[nombre]

  if (typeof operacionOriginal !== 'function') continue

  solicitudesInternasService[nombre] = async function (...argumentos) {
    const resultado = await operacionOriginal.apply(this, argumentos)

    mostrarAviso({
      tipo: 'exito',
      titulo: aviso.titulo,
      mensaje: aviso.mensaje,
    })

    return resultado
  }
}