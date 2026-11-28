
import {
  apiAutenticada,
  subirAdjuntoInterno,
} from './authService.js'

const BASE = '/api/solicitudes-internas'

export const solicitudesInternasService = {
  listar() {
    return apiAutenticada(BASE)
  },

  detalle(id) {
    return apiAutenticada(`${BASE}/${id}`)
  },

  crear(datos) {
    return apiAutenticada(BASE, {
      method: 'POST',
      body: datos,
    })
  },

  subirAdjunto(id, archivo) {
    return subirAdjuntoInterno(id, archivo)
  },

  guardarAnalisis(id, datos) {
    return apiAutenticada(`${BASE}/${id}/analisis`, {
      method: 'POST',
      body: datos,
    })
  },

  desarrolladores() {
    return apiAutenticada(`${BASE}/desarrolladores`)
  },

  asignar(id, idDesarrollador) {
    return apiAutenticada(`${BASE}/${id}/asignar`, {
      method: 'POST',
      body: { idDesarrollador },
    })
  },

  editarComite(id, datos) {
    return apiAutenticada(`${BASE}/${id}`, {
      method: 'PATCH',
      body: datos,
    })
  },

  votar(id, voto, comentario) {
    return apiAutenticada(`${BASE}/${id}/voto`, {
      method: 'POST',
      body: { voto, comentario },
    })
  },

  devolver(id, destino, mensaje) {
    return apiAutenticada(`${BASE}/${id}/devolver`, {
      method: 'POST',
      body: { destino, mensaje },
    })
  },

  ciclo(id) {
    return apiAutenticada(`${BASE}/${id}/ciclo`)
  },

  actividadGitHub(id) {
    return apiAutenticada(`${BASE}/${id}/github`)
  },

  iniciarImplementacion(id) {
    return apiAutenticada(`${BASE}/${id}/ciclo/iniciar`, {
      method: 'POST',
      body: {},
    })
  },

  registrarImplementacion(id, datos) {
    return apiAutenticada(`${BASE}/${id}/ciclo/implementacion`, {
      method: 'POST',
      body: datos,
    })
  },

  registrarRevision(id, datos) {
    return apiAutenticada(`${BASE}/${id}/ciclo/revision`, {
      method: 'POST',
      body: datos,
    })
  },

  cerrarCambio(id, datos) {
    return apiAutenticada(`${BASE}/${id}/ciclo/cierre`, {
      method: 'POST',
      body: datos,
    })
  },

  reporteEstado() {
    return apiAutenticada(`${BASE}/reporte-estado`)
  },

  auditoriaCambios(filtros = {}) {
    const query = new URLSearchParams()
    Object.entries(filtros).forEach(([key, value]) => {
      if (value !== '' && value !== null && value !== undefined) {
        query.set(key, value)
      }
    })
    const suffix = query.size ? `?${query}` : ''
    return apiAutenticada(`/api/auditoria/cambios${suffix}`)
  },

  auditoriaEventos(filtros = {}) {
    const query = new URLSearchParams()
    Object.entries(filtros).forEach(([key, value]) => { if (value !== '' && value != null) query.set(key, value) })
    return apiAutenticada(`/api/auditoria/eventos${query.size ? `?${query}` : ''}`)
  },

  trazabilidadCambios(filtros = {}) {
    const query = new URLSearchParams()
    Object.entries(filtros).forEach(([key, value]) => { if (value !== '' && value != null) query.set(key, value) })
    return apiAutenticada(`/api/auditoria/trazabilidad${query.size ? `?${query}` : ''}`)
  },

  tareas(id) { return apiAutenticada(`${BASE}/${id}/implementacion`) },
  crearTarea(id, datos) { return apiAutenticada(`${BASE}/${id}/tareas`, { method: 'POST', body: datos }) },
  completarTarea(idTarea, datos) { return apiAutenticada(`${BASE}/tareas/${idTarea}/completar`, { method: 'POST', body: datos }) },
  confirmarRama(id, pullRequestUrl) { return apiAutenticada(`${BASE}/${id}/rama/confirmar`, { method: 'POST', body: { pullRequestUrl } }) },
  cancelar(id, motivo) { return apiAutenticada(`${BASE}/${id}/cancelar`, { method: 'POST', body: { motivo } }) },

  formalizarDecision(id, datos) {
    return apiAutenticada(`${BASE}/${id}/decision-final`, {
      method: 'POST',
      body: datos,
    })
  },
}
