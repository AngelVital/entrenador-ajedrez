import { Chess, type Move, type Square } from 'chess.js'
import { probabilidad } from './evaluacion'
import libro from './libro.json'
import type { Linea, Motor } from './motor'
import { VALOR } from './piezas'

/**
 * Stockfish no baja de 1320 de Elo, así que el rival se debilita aquí: en cada turno se sortea cuánto
 * va a perder su jugada y se busca una jugada creíble que pierda eso.
 *
 * Las frecuencias salen de 271 partidas reales de 5 minutos contra rivales de 986 de media.
 * El resto de niveles escala esas frecuencias y es una aproximación.
 */
const NIVEL_MEDIDO = 986
const TRAMOS: [desde: number, hasta: number][] = [
  [0, 1], [1, 2], [2, 5], [5, 10], [10, 20], [20, 30], [30, 50], [50, 101],
]
const PARTIDA_IGUALADA = [0.484, 0.114, 0.162, 0.113, 0.074, 0.024, 0.022, 0.006]
const PARTIDA_DECIDIDA = [0.733, 0.076, 0.092, 0.065, 0.01, 0.008, 0.01, 0.005]

export const NIVEL_MIN = 400
export const NIVEL_MAX = 2000
export const NIVEL_INICIAL = 950

type Azar = () => number

export function frecuencias(nivel: number, decidida: boolean): number[] {
  const base = decidida ? PARTIDA_DECIDIDA : PARTIDA_IGUALADA
  const factor = 2 ** ((NIVEL_MEDIDO - nivel) / 350)
  const f = base.map((p, i) => (i === 0 ? 0 : i < 3 ? p * Math.sqrt(factor) : p * factor))
  const suma = f.reduce((a, b) => a + b, 0)
  const ajuste = suma > 0.9 ? 0.9 / suma : 1
  const r = f.map((p) => p * ajuste)
  r[0] = 1 - r.reduce((a, b) => a + b, 0)
  return r
}

function sortear<T>(opciones: T[], peso: (o: T) => number, azar: Azar): T {
  const pesos = opciones.map(peso)
  let x = azar() * pesos.reduce((a, b) => a + b, 0)
  for (let i = 0; i < opciones.length; i++) if ((x -= pesos[i]) <= 0) return opciones[i]
  return opciones[opciones.length - 1]
}

/** Qué tan natural le parece la jugada a una persona. */
function naturalidad(juego: Chess, m: Move, anterior?: Move): number {
  let p = 1
  const temprano = juego.moveNumber() <= 12
  if (m.captured) p *= anterior && anterior.to === m.to ? 3 : 1.5
  if (m.san.includes('+')) p *= 1.2
  if (m.isKingsideCastle() || m.isQueensideCastle()) p *= 2.5
  else if (m.piece === 'k' && temprano) p *= 0.2
  if (temprano && (m.piece === 'n' || m.piece === 'b') && /[18]/.test(m.from[1])) p *= 1.6
  if (temprano && m.piece === 'p' && /[ah]/.test(m.from[0])) p *= 0.5
  if (temprano && m.piece === 'r') p *= 0.5
  // Una persona rara vez deja una pieza donde la capturan a simple vista.
  const contrario = m.color === 'w' ? 'b' : 'w'
  const despues = new Chess(m.after)
  const atacantes = despues.attackers(m.to as Square, contrario)
  if (atacantes.length) {
    const menor = Math.min(...atacantes.map((s) => VALOR[despues.get(s)!.type]))
    const ganado = m.captured ? VALOR[m.captured] : 0
    if (menor + ganado < VALOR[m.piece]) p *= 0.25
    else if (!despues.attackers(m.to as Square, m.color).length && ganado < VALOR[m.piece]) p *= 0.35
  }
  return p
}

type Rama = { [san: string]: (number | Rama)[] }

function delLibro(sanes: string[], azar: Azar): string | null {
  let rama = libro as unknown as Rama
  for (const san of sanes) {
    const sig = rama[san]?.[1]
    if (!sig) return null
    rama = sig as Rama
  }
  const opciones = Object.entries(rama)
  return opciones.length ? sortear(opciones, ([, v]) => v[0] as number, azar)[0] : null
}

export function elegir(juego: Chess, lineas: Linea[], nivel: number, azar: Azar = Math.random): string {
  const mejor = probabilidad(lineas[0].cp)
  const f = frecuencias(nivel, mejor < 10 || mejor > 90)
  const tramo = sortear(TRAMOS.map((_, i) => i), (i) => f[i], azar)
  const legales = new Map(juego.moves({ verbose: true }).map((m) => [m.lan, m]))
  const anterior = juego.history({ verbose: true }).at(-1)
  const conPerdida = lineas.map((l) => ({ uci: l.pv[0], perdida: mejor - probabilidad(l.cp) }))
  // Si ninguna jugada pierde lo sorteado, se baja al tramo anterior.
  for (let i = tramo; i >= 0; i--) {
    const [desde, hasta] = TRAMOS[i]
    const c = conPerdida.filter((x) => x.perdida >= desde && x.perdida < hasta && legales.has(x.uci))
    if (c.length) return sortear(c, (x) => naturalidad(juego, legales.get(x.uci)!, anterior), azar).uci
  }
  return lineas[0].pv[0]
}

export async function jugadaDelRival(
  motor: Motor, juego: Chess, nivel: number, azar: Azar = Math.random,
): Promise<string> {
  const san = delLibro(juego.history(), azar)
  if (san) {
    const m = juego.moves({ verbose: true }).find((x) => x.san === san)
    if (m) return m.lan
  }
  const legales = juego.moves({ verbose: true })
  if (legales.length === 1) return legales[0].lan
  const lineas = await motor.analizar(juego.fen(), { nodos: 80_000, lineas: legales.length, ms: 1500 })
  return lineas.length ? elegir(juego, lineas, nivel, azar) : legales[0].lan
}
