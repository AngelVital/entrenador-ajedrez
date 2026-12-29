import type { Color } from 'chess.js'
import { useMemo, useRef, useState } from 'react'
import { explicarMas, type JugadaPorExplicar } from '../nucleo/explicacion'
import { Tablero } from './Tablero'

/** Botón «Explícame más» y la hoja con la explicación larga. Sin `jugada` describe solo la posición. */
export function ExplicarMas({ fen, yo, jugada }: { fen: string; yo: Color; jugada?: JugadaPorExplicar }) {
  const hoja = useRef<HTMLDialogElement>(null)
  const [abierta, setAbierta] = useState(false)
  const cerrar = () => hoja.current?.close()
  return (
    <>
      <button type="button" className="ancho" onClick={() => { setAbierta(true); hoja.current?.showModal() }}>Explícame más</button>
      <dialog
        ref={hoja} className="hoja" aria-label="Explicación"
        onClose={() => setAbierta(false)} onClick={(e) => e.target === hoja.current && cerrar()}
      >
        {abierta && <Contenido fen={fen} yo={yo} jugada={jugada} cerrar={cerrar} />}
      </dialog>
    </>
  )
}

function Contenido({ fen, yo, jugada, cerrar }: { fen: string; yo: Color; jugada?: JugadaPorExplicar; cerrar: () => void }) {
  // Se calcula una vez al abrir: la partida puede seguir por detrás.
  const partes = useMemo(() => explicarMas(fen, yo, jugada), []) // eslint-disable-line react-hooks/exhaustive-deps
  const [[s, i], setElegida] = useState<[number, number]>([0, 0])
  const parte = partes[s]
  return (
    <div className="explicacion">
      <div className="fija">
        <div className="titulo"><h2>Explicación</h2><button type="button" className="plano" onClick={cerrar}>Cerrar</button></div>
        <Tablero fen={fen} orientacion={yo} casillas={parte?.ideas[i]?.casillas} flechas={parte?.flecha ? [parte.flecha] : []} />
      </div>
      {partes.map((p, a) => (
        <section key={p.titulo}>
          <h3>{p.titulo}</h3>
          <ul>
            {p.ideas.map((x, b) => (
              <li key={b}>
                <button type="button" aria-pressed={a === s && b === i} onClick={() => setElegida([a, b])}>{x.texto}</button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
