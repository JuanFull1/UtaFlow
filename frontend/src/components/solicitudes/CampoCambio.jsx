import { useId } from 'react'

export default function CampoCambio({ campo, valor, onChange, error, soloLectura = false, catalogos = {} }) {
  const id = useId()
  const opciones = campo.tipo === 'catalogo' ? (catalogos[campo.catalogo] ?? []) : (campo.opciones ?? [])
  const selectOptions = opciones.map((o) => typeof o === 'string' ? { valor: o, texto: o } : {
    valor: o.valor ?? o.id ?? o.IdSistema ?? o.IdDesarrollador,
    texto: o.texto ?? o.nombre ?? o.Nombre ?? o.nombreCompleto,
  })
  const common = { id, className: `form-control ${error ? 'is-invalid' : ''}`, disabled: soloLectura,
    value: valor ?? '', maxLength: campo.max, onChange: (e) => onChange(campo.clave, e.target.value) }
  return <div className="mb-3">
    <label htmlFor={id} className="form-label fw-semibold">{campo.etiqueta}{campo.requerido && <span className="text-danger"> *</span>}</label>
    {campo.tipo === 'area' ? <textarea {...common} rows={3} />
      : campo.tipo === 'lista' || campo.tipo === 'catalogo' ? <select {...common} className={`form-select ${error ? 'is-invalid' : ''}`}>
        <option value="">Selecciona...</option>{selectOptions.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
      </select>
      : campo.tipo === 'booleano' ? <input type="checkbox" checked={Boolean(valor)} disabled={soloLectura} onChange={(e) => onChange(campo.clave, e.target.checked)} />
      : <input {...common} type={campo.tipo === 'fecha' ? 'date' : campo.tipo === 'url' ? 'url' : campo.tipo === 'numero' ? 'number' : 'text'} min={campo.min} />}
    {campo.ayuda && <div className="form-text">{campo.ayuda}</div>}{error && <div className="invalid-feedback d-block">{error}</div>}
  </div>
}
