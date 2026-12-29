import { useId, type ReactNode } from 'react'

export const Cabecera = ({ titulo, atras, accion }: { titulo: string; atras?: () => void; accion?: ReactNode }) => (
  <header className="cabecera">
    {atras && <button type="button" className="plano" onClick={atras} aria-label="Volver">‹ Volver</button>}
    <h1>{titulo}</h1>
    {accion}
  </header>
)

export const Interruptor = ({ texto, activo, alCambiar }: { texto: string; activo: boolean; alCambiar: (v: boolean) => void }) => (
  <label className="interruptor">
    <span>{texto}</span>
    <input type="checkbox" role="switch" checked={activo} onChange={(e) => alCambiar(e.target.checked)} />
  </label>
)

export function Opciones<T extends string>({ titulo, valor, opciones, alCambiar }: {
  titulo: string; valor: T; opciones: [T, ReactNode][]; alCambiar: (v: T) => void
}) {
  const nombre = useId()
  return (
    <fieldset className="opciones">
      <legend>{titulo}</legend>
      <div>
        {opciones.map(([v, texto]) => (
          <label key={v}>
            <input type="radio" name={nombre} checked={valor === v} onChange={() => alCambiar(v)} />
            <span>{texto}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
