import { useMemo, useState } from 'react'
import CampoCambio from './CampoCambio.jsx'
import { ETAPAS, camposDeEtapa, payloadEtapa, validarEtapa } from './formularioEtapas.js'

export default function FormularioEtapa({ etapa, valoresIniciales = {}, catalogos = {}, onEnviar, onEditar, deshabilitado = false, titulo, responsable }) {
  const [valores, setValores] = useState(valoresIniciales)
  const [errores, setErrores] = useState({})
  const campos = useMemo(() => camposDeEtapa(etapa), [etapa])
  const grupos = useMemo(() => {
    const mapa = new Map()
    campos.forEach((campo) => mapa.set(campo.grupo, [...(mapa.get(campo.grupo) ?? []), campo]))
    return [...mapa]
  }, [campos])
  const cambiar = (clave, valor) => { setValores((prev) => ({ ...prev, [clave]: valor })); onEditar?.() }
  const enviar = async (e) => {
    e.preventDefault()
    const erroresNuevos = validarEtapa(etapa, valores)
    setErrores(erroresNuevos)
    if (Object.keys(erroresNuevos).length) return
    await onEnviar(payloadEtapa(etapa, valores))
  }
  return <form onSubmit={enviar} noValidate>
    <header className="mb-4"><h2 className="h5 fw-bold mb-1">{titulo || ETAPAS[etapa].titulo}</h2><p className="text-secondary small">Lo completa: {responsable || ETAPAS[etapa].quienLlena}</p></header>
    {grupos.map(([grupo, lista]) => <section key={grupo} className="mb-4"><h3 className="h6 text-uppercase text-secondary border-bottom pb-1 mb-3">{grupo}</h3>
      <div className="row g-3">{lista.map((campo) => <div key={campo.clave} className={campo.tipo === 'area' ? 'col-12' : 'col-md-6'}>
        <CampoCambio campo={campo} valor={valores[campo.clave]} onChange={cambiar} error={errores[campo.clave]} catalogos={catalogos}
          soloLectura={deshabilitado || (campo.etapa !== etapa && !campo.corrigePor?.includes(etapa))} />
      </div>)}</div></section>)}
    <div className="d-flex justify-content-end"><button className="btn btn-primary" disabled={deshabilitado}>Guardar {ETAPAS[etapa].titulo.toLowerCase()}</button></div>
  </form>
}
