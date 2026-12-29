import type { PointerEvent } from 'react'
import { ERROR_GRAVE } from '../nucleo/evaluacion'
import type { JugadaAnalizada } from '../nucleo/analisis'

const AN = 320, AL = 84

/** Probabilidad de ganar tras cada jugada. Se toca o se arrastra para ir a una jugada. */
export function Grafica({ jugadas, total, actual, color, ir }: {
  jugadas: JugadaAnalizada[]; total: number; actual: number; color: 'w' | 'b'; ir: (n: number) => void
}) {
  const x = (n: number) => (n / Math.max(1, total)) * AN
  const mia = (j: JugadaAnalizada) => (color === 'w' ? j.blancas : 100 - j.blancas)
  const y = (p: number) => 4 + (1 - p / 100) * (AL - 8)
  const puntos = [[0, y(50)], ...jugadas.map((j, i) => [x(i + 1), y(mia(j))])]
  const tocar = (e: PointerEvent<SVGSVGElement>) => {
    if (e.type === 'pointermove' && !(e.buttons & 1)) return
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    const r = e.currentTarget.getBoundingClientRect()
    ir(Math.max(0, Math.min(jugadas.length, Math.round(((e.clientX - r.left) / r.width) * total))))
  }
  const sel = actual > 0 && actual <= jugadas.length ? jugadas[actual - 1] : null
  return (
    <figure className="grafica">
      <figcaption>Tu probabilidad de ganar{sel && <b>{Math.round(mia(sel))} %</b>}</figcaption>
      <svg viewBox={`0 0 ${AN} ${AL}`} preserveAspectRatio="none" role="img" aria-label="Tu probabilidad de ganar tras cada jugada" onPointerDown={tocar} onPointerMove={tocar}>
        <line className="media" x1="0" x2={AN} y1={y(50)} y2={y(50)} />
        {actual <= jugadas.length && <line className="cursor" x1={x(actual)} x2={x(actual)} y1="0" y2={AL} />}
        <polyline points={puntos.map((p) => p.join()).join(' ')} />
        {/* Trazos de longitud cero: puntos redondos aunque la gráfica se estire. */}
        {jugadas.map((j, i) => j.color === color && j.perdida >= ERROR_GRAVE && (
          <path key={i} className="grave" d={`M${x(i + 1)} ${y(mia(j))}h0`} />
        ))}
      </svg>
      <p className="leyenda"><span aria-hidden="true" /> Error grave tuyo</p>
    </figure>
  )
}
