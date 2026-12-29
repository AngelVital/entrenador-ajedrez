import { Chess } from 'chess.js'
import { BUENA, probabilidad } from './evaluacion'
import { explicarError, jugar, type Motivo } from './explicacion'
import type { Linea, Motor } from './motor'

/** Días hasta la siguiente vez, según los aciertos seguidos. Con cuatro queda dominada. */
const PLAZOS = [1, 3, 7, 21]
export const DOMINADA = PLAZOS.length

export interface Repaso {
  aciertos: number
  /** Día local, AAAA-MM-DD. null si está dominada. */
  proxima: string | null
}

export const dia = (f = new Date()) =>
  `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`

export function programar(previo: Repaso | null, acierto: boolean, hoy = new Date()): Repaso {
  const aciertos = acierto ? (previo?.aciertos ?? 0) + 1 : 0
  if (aciertos >= DOMINADA) return { aciertos, proxima: null }
  const f = new Date(hoy)
  f.setDate(f.getDate() + PLAZOS[aciertos])
  return { aciertos, proxima: dia(acierto ? f : new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1)) }
}

/** Si hoy cuenta: es nueva o ya le llegó su día. */
export const toca = (r: Repaso | null, hoy = dia()) => !r || (r.proxima !== null && r.proxima <= hoy)

/** Cuántas posiciones vuelven cada día a partir de mañana. */
export function agenda(posiciones: { repaso: Repaso | null }[], hoy = dia()): [string, number][] {
  const cuenta = new Map<string, number>()
  for (const { repaso } of posiciones) if (repaso?.proxima && repaso.proxima > hoy) cuenta.set(repaso.proxima, (cuenta.get(repaso.proxima) ?? 0) + 1)
  return [...cuenta].sort(([a], [b]) => a.localeCompare(b))
}

/** Para seguir practicando sin pendientes: primero lo que vuelve antes y al final lo dominado. */
export const adelantar = <T extends { repaso: Repaso | null }>(posiciones: T[]) =>
  [...posiciones].sort((a, b) => (a.repaso?.proxima ?? '9').localeCompare(b.repaso?.proxima ?? '9'))

const fechaDe = (d: string) => { const [a, m, x] = d.split('-').map(Number); return new Date(a, m - 1, x) }
export function cuando(d: string, hoy = dia()): string {
  const dias = Math.round((fechaDe(d).getTime() - fechaDe(hoy).getTime()) / 86_400_000)
  return dias <= 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`
}

/** Primero lo que toca repetir hoy y después lo nuevo, de lo más reciente a lo más antiguo. */
export function pendientes<T extends { repaso: Repaso | null; fecha: string }>(posiciones: T[], hoy = dia()): T[] {
  const toca = posiciones.filter((p) => p.repaso?.proxima && p.repaso.proxima <= hoy)
  const nuevas = posiciones.filter((p) => !p.repaso)
  return [
    ...toca.sort((a, b) => a.repaso!.proxima!.localeCompare(b.repaso!.proxima!)),
    ...nuevas.sort((a, b) => b.fecha.localeCompare(a.fecha)),
  ]
}

export interface Juicio {
  uci: string
  san: string
  correcta: boolean
  esLaMejor: boolean
  perdida: number
  mejor: string[]
  respuesta: string[]
  motivo: Motivo | null
}

const NODOS = 300_000

export const mirarPosicion = (motor: Motor, fen: string) => motor.analizar(fen, { nodos: NODOS, ms: 3000 }).then((l) => l[0])

/** Una respuesta vale si queda a 5 puntos o menos de la mejor. Puede haber varias correctas. */
export async function juzgar(motor: Motor, fen: string, uci: string, mejor: Linea): Promise<Juicio> {
  const { juego, jugada } = jugar(fen, uci)!
  const esLaMejor = mejor.pv[0] === uci
  let respuesta: Linea | null = null, perdida = 0
  if (!esLaMejor && !juego.isCheckmate()) {
    if (juego.isGameOver()) perdida = probabilidad(mejor.cp) - 50
    else {
      [respuesta] = await motor.analizar(juego.fen(), { nodos: NODOS, ms: 3000 })
      perdida = probabilidad(mejor.cp) - 100 + probabilidad(respuesta.cp)
    }
  }
  perdida = Math.max(0, Math.round(perdida * 10) / 10)
  const correcta = perdida <= BUENA
  return {
    uci, san: jugada.san, correcta, esLaMejor, perdida, mejor: mejor.pv, respuesta: respuesta?.pv ?? [],
    motivo: correcta ? null : explicarError(fen, uci, mejor, respuesta),
  }
}

/** Jugadas de la partida hasta llegar a `fen`, o null si no aparece. */
export function prefijo(jugadas: string[], fen: string): string[] | null {
  const juego = new Chess()
  for (let i = 0; i <= jugadas.length; i++) {
    if (juego.fen() === fen) return jugadas.slice(0, i)
    if (i < jugadas.length) juego.move({ from: jugadas[i].slice(0, 2), to: jugadas[i].slice(2, 4), promotion: jugadas[i][4] })
  }
  return null
}
