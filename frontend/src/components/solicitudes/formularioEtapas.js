
export const ETAPAS = {
  solicitud: {
    titulo: 'Solicitud de cambio',
    quienLlena: 'Solicitante (cliente o desarrollador)',
  },
  analisis: {
    titulo: 'Análisis técnico',
    quienLlena: 'Desarrollador asignado al análisis',
  },
  decision: {
    titulo: 'Decisión del comité',
    quienLlena: 'Comité (administrador del cambio)',
  },
  implementacion: {
    titulo: 'Implementación',
    quienLlena: 'Desarrollador asignado',
  },
  revision: {
    titulo: 'Revisión post-implementación',
    quienLlena: 'Comité',
  },
  cierre: {
    titulo: 'Cierre del cambio',
    quienLlena: 'Comité',
  },
};

const TIPOS_ITIL = [
  { valor: 'EST', texto: 'Estándar: preaprobado, bajo riesgo' },
  { valor: 'NOR', texto: 'Normal: requiere evaluación del comité' },
  { valor: 'EME', texto: 'Emergencia: defecto crí­tico en producción' },
];

const NIVELES = ['Baja', 'Media', 'Alta', 'Crítica'];
const IMPACTOS = ['Bajo', 'Medio', 'Alto'];

export const CAMPOS = {
  // ---------- Solicitud ----------
  asunto: {
    etapa: 'solicitud', corrigePor: ['decision'], grupo: 'Qué se necesita',
    etiqueta: 'Tí­tulo del cambio', tipo: 'texto', max: 200, requerido: true,
    ayuda: 'Una frase clara. Ej.: Corregir la validación del abordaje.',
  },
  idSistema: {
    etapa: 'solicitud', corrigePor: ['decision'], grupo: 'Qué se necesita',
    etiqueta: 'Sistema', tipo: 'catalogo', catalogo: 'sistemas', requerido: true,
  },
  moduloAfectado: {
    etapa: 'solicitud', corrigePor: ['decision'], grupo: 'Qué se necesita',
    etiqueta: 'Módulo', tipo: 'catalogo', catalogo: 'modulos',
    dependeDe: 'idSistema', requerido: true,
  },
  categoria: {
    etapa: 'solicitud', corrigePor: ['decision'], grupo: 'Qué se necesita',
    etiqueta: 'Categoría', tipo: 'lista', requerido: true,
    opciones: ['Requerimiento', 'Defecto', 'Mejora', 'Documentación', 'Base de datos', 'Seguridad'],
  },
  descripcion: {
    etapa: 'solicitud', grupo: 'Por qué',
    etiqueta: 'Descripción del problema o necesidad', tipo: 'area', max: 2000, requerido: true,
  },
  situacionActual: {
    etapa: 'solicitud', grupo: 'Por qué',
    etiqueta: 'Situación actual', tipo: 'area', max: 1000, requerido: true,
    ayuda: 'Qué pasa hoy.',
  },
  estadoDeseado: {
    etapa: 'solicitud', grupo: 'Por qué',
    etiqueta: 'Estado deseado', tipo: 'area', max: 1000, requerido: true,
    ayuda: 'Cómo debe funcionar después del cambio.',
  },
  consecuencia: {
    etapa: 'solicitud', grupo: 'Por qué',
    etiqueta: 'Consecuencia de no realizar el cambio', tipo: 'area', max: 1000, requerido: true,
  },
  urgenciaSugerida: {
    etapa: 'solicitud', corrigePor: ['decision'], grupo: 'Urgencia',
    etiqueta: 'Urgencia sugerida', tipo: 'lista', opciones: NIVELES, requerido: true,
    ayuda: 'Orientativa. El comité la confirma.',
  },
  fechaLimite: {
    etapa: 'solicitud', grupo: 'Urgencia',
    etiqueta: 'Fecha lí­mite deseada', tipo: 'fecha',
  },

  // ---------- Análisis técnico ----------
  componentesTecnicos: {
    etapa: 'analisis', grupo: 'Alcance técnico',
    etiqueta: 'Componentes que se modifican', tipo: 'area', max: 600, requerido: true,
    ayuda: 'Archivos, tablas, endpoints o pantallas. Uno por lí­nea.',
  },
  especificacion: {
    etapa: 'analisis', grupo: 'Alcance técnico',
    etiqueta: 'Especificación técnica', tipo: 'area', requerido: true,
  },
  tipoCambioPropuesto: {
    etapa: 'analisis', corrigePor: ['decision'], grupo: 'Clasificación',
    etiqueta: 'Tipo ITIL propuesto', tipo: 'lista', opciones: TIPOS_ITIL, requerido: true,
    ayuda: 'Propuesta. El comité define el tipo final.',
  },
  justificacionTipo: {
    etapa: 'analisis', grupo: 'Clasificación',
    etiqueta: 'Justificación del tipo propuesto', tipo: 'area', requerido: true,
  },
  impacto: {
    etapa: 'analisis', corrigePor: ['decision'], grupo: 'Clasificación',
    etiqueta: 'Impacto', tipo: 'lista', opciones: IMPACTOS, requerido: true,
  },
  riesgos: {
    etapa: 'analisis', grupo: 'Riesgos y base de datos',
    etiqueta: 'Riesgos identificados', tipo: 'area', requerido: true,
  },
  bdAfectada: {
    etapa: 'analisis', grupo: 'Riesgos y base de datos',
    etiqueta: 'Â¿Afecta la base de datos?', tipo: 'booleano',
  },
  planImplementacion: {
    etapa: 'analisis', grupo: 'Plan',
    etiqueta: 'Plan de implementación', tipo: 'area', requerido: true,
  },
  planPruebas: {
    etapa: 'analisis', grupo: 'Plan',
    etiqueta: 'Plan de pruebas', tipo: 'area', requerido: true,
  },
  criteriosAceptacion: {
    etapa: 'analisis', grupo: 'Plan',
    etiqueta: 'Criterios de aceptación', tipo: 'area', requerido: true,
  },
  planReversion: {
    etapa: 'analisis', grupo: 'Plan',
    etiqueta: 'Plan de reversión', tipo: 'area', requerido: true,
  },
  horasEstimadas: {
    etapa: 'analisis', grupo: 'Estimación',
    etiqueta: 'Horas estimadas', tipo: 'numero', min: 0,
  },
  costoEstimado: {
    etapa: 'analisis', grupo: 'Estimación',
    etiqueta: 'Costo estimado (USD)', tipo: 'numero', min: 0,
  },
  recomendacion: {
    etapa: 'analisis', grupo: 'Recomendación',
    etiqueta: 'Recomendación al comité', tipo: 'lista', requerido: true,
    opciones: ['APROBAR', 'MODIFICAR', 'RECHAZAR'],
  },
  sugerencia: {
    etapa: 'analisis', grupo: 'Recomendación',
    etiqueta: 'Sugerencia adicional', tipo: 'area', max: 2000,
  },

  // ---------- Decisión del comité ----------
  decision: {
    etapa: 'decision', grupo: 'Resolución',
    etiqueta: 'Decisión', tipo: 'lista', requerido: true,
    opciones: [
      { valor: 'APROBADA', texto: 'Aprobar' },
      { valor: 'MODIFICACION', texto: 'Devolver para modificación' },
      { valor: 'RECHAZADA', texto: 'Rechazar' },
    ],
  },
  tipoCambioFinal: {
    etapa: 'decision', grupo: 'Resolución',
    etiqueta: 'Tipo ITIL final', tipo: 'lista', opciones: TIPOS_ITIL, requerido: true,
    ayuda: 'Confirma o corrige la propuesta del experto.',
  },
  justificacion: {
    etapa: 'decision', grupo: 'Resolución',
    etiqueta: 'Justificación de la decisión', tipo: 'area', max: 2000, requerido: true,
  },
  condiciones: {
    etapa: 'decision', grupo: 'Resolución',
    etiqueta: 'Condiciones u observaciones', tipo: 'area', max: 2000,
  },
  versionPrevista: {
    etapa: 'decision', grupo: 'Resolución',
    etiqueta: 'Versión prevista', tipo: 'texto', max: 50,
    requeridoSi: (v) => v.decision === 'APROBADA',
  },
  idDesarrollador: {
    etapa: 'decision', grupo: 'Asignación',
    etiqueta: 'Desarrollador asignado', tipo: 'catalogo', catalogo: 'desarrolladores',
    requeridoSi: (v) => v.decision === 'APROBADA',
    ayuda: 'Solo al aprobar. Crea la rama automáticamente.',
  },

  // ---------- Ciclo ----------
  versionLiberada: {
    etapa: 'implementacion', grupo: 'Entrega',
    etiqueta: 'Versión liberada', tipo: 'texto', max: 50, requerido: true,
    ayuda: 'Ej.: 1.2.0',
  },
  enlaceGit: {
    etapa: 'implementacion', grupo: 'Entrega',
    etiqueta: 'Enlace al commit, PR o release', tipo: 'url', max: 400, requerido: true,
  },
  notasImplementacion: {
    etapa: 'implementacion', grupo: 'Entrega',
    etiqueta: 'Notas de implementación', tipo: 'area', max: 2000,
  },
  auditoriaRevisada: {
    etapa: 'revision', grupo: 'Auditorí­a de configuración',
    etiqueta: 'Revisión de la auditoría', tipo: 'checks', requerido: true,
    opciones: [
      { clave: 'cambioRealizado', texto: 'Se hizo solo lo solicitado' },
      { clave: 'revisionTecnica', texto: 'Hubo revisión técnica' },
      { clave: 'procesoSeguido', texto: 'Se siguió el proceso' },
      { clave: 'cambioRegistrado', texto: 'Fecha, autor y versión quedaron registrados' },
      { clave: 'relacionadosActualizados', texto: 'Se actualizaron los elementos relacionados' },
    ],
  },
  observacionesRevision: {
    etapa: 'revision', grupo: 'Auditorí­a de configuración',
    etiqueta: 'Observaciones', tipo: 'area', max: 2000,
  },
  resultado: {
    etapa: 'cierre', grupo: 'Resultado',
    etiqueta: 'Resultado', tipo: 'lista', requerido: true,
    opciones: [
      { valor: 'EXITOSO', texto: 'Exitoso' },
      { valor: 'INCOMPLETO', texto: 'Incompleto' },
      { valor: 'FALLIDO', texto: 'Fallido' },
    ],
  },
  comentarioCierre: {
    etapa: 'cierre', grupo: 'Resultado',
    etiqueta: 'Comentario de cierre', tipo: 'area', max: 1000,
    requeridoSi: (v) => v.resultado && v.resultado !== 'EXITOSO',
    ayuda: 'Obligatorio si el resultado no es exitoso.',
  },
};

// Campos que muestra una etapa: los que captura, y los que puede corregir.
export function camposDeEtapa(etapa) {
  return Object.entries(CAMPOS)
    .filter(([, c]) => c.etapa === etapa || c.corrigePor?.includes(etapa))
    .map(([clave, c]) => ({ clave, ...c }));
}

export function esRequerido(campo, valores) {
  if (campo.requeridoSi) return campo.requeridoSi(valores);
  return Boolean(campo.requerido);
}

export function validarEtapa(etapa, valores) {
  const errores = {};

  for (const campo of camposDeEtapa(etapa)) {
    const valor = valores[campo.clave];
    const vacio = valor === undefined || valor === null || String(valor).trim() === '';

    if (esRequerido(campo, valores) && vacio) {
      errores[campo.clave] = 'Campo obligatorio.';
      continue;
    }

    if (campo.max && String(valor ?? '').length > campo.max) {
      errores[campo.clave] = `Máximo ${campo.max} caracteres.`;
    }

    if (campo.tipo === 'numero' && !vacio && Number(valor) < (campo.min ?? 0)) {
      errores[campo.clave] = 'No puede ser negativo.';
    }
  }
  return errores;
}

// Payload listo para la API: solo los campos de la etapa, sin espacios sobrantes.
export function payloadEtapa(etapa, valores) {
  const salida = {};

  for (const campo of camposDeEtapa(etapa)) {
    const valor = valores[campo.clave];

    if (typeof valor === 'string') {
      const limpio = valor.trim();
      salida[campo.clave] = limpio === '' ? null : limpio;
    } else {
      salida[campo.clave] = valor ?? null;
    }
  }
  return salida;
}
