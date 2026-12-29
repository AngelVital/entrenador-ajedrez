import { Chess, type Color } from 'chess.js'
import { ERROR_GRAVE, ERROR_MENOR, probabilidad } from './evaluacion'
import { explicarError, type Motivo } from './explicacion'
import type { Linea, Motor } from './motor'
import type { DatosPartida, Revision } from './partida'

/** Evaluación de una posición, desde el punto de vista de quien mueve. */
export type PosicionAnalizada = Linea

export interface JugadaAnalizada {
  uci: string
  san: string
  color: Color
  fen: string
  despues: string
  perdida: number
  /** Probabilidad de ganar de las blancas después de la jugada. */
  blancas: number
  mejor: string[]
  respuesta: string[]
  motivo: Motivo | null
}

const NODOS = 150_000
const NODOS_CONFIRMAR = 400_000

const mover = (j: Chess, uci: string) => j.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })

function recorrer(jugadas: string[]) {
  const juego = new Chess()
  const fens = [juego.fen()]
  for (const uci of jugadas) {
    mover(juego, uci)
    fens.push(juego.fen())
  }
  return { fens, final: juego.isCheckmate() ? ('mate' as const) : juego.isGameOver() ? ('tablas' as const) : null }
}

const perder = (a: Linea, b: Linea, uci: string) =>
  a.pv[0] === uci ? 0 : Math.max(0, probabilidad(a.cp) - 100 + probabilidad(b.cp))

/**
 * Analiza la partida entera. `previas` permite continuar un análisis interrumpido: solo se calculan
 * las posiciones que faltan. Devuelve null si se canceló.
 */
export async function analizarPartida(
  motor: Motor,
  jugadas: string[],
  previas: PosicionAnalizada[],
  alAvanzar: (p: PosicionAnalizada[]) => void,
  cancelado: () => boolean,
  ms?: number,
): Promise<PosicionAnalizada[] | null> {
  const { fens, final } = recorrer(jugadas)
  // iOS puede cerrar Stockfish a mitad del análisis: se intenta una vez más antes de rendirse.
  const medir = (fen: string, nodos: number) => motor.analizar(fen, { nodos, ms }).catch(() => motor.analizar(fen, { nodos, ms }))
  let hechas = previas.slice(0, fens.length)
  while (hechas.length < fens.length) {
    const i = hechas.length
    let actual: Linea
    if (i === fens.length - 1 && final) actual = { cp: final === 'mate' ? -10000 : 0, mate: final === 'mate' ? 0 : null, pv: [] }
    else [actual] = await medir(fens[i], NODOS)
    if (cancelado()) return null
    // Un posible error grave se confirma con más cálculo en las dos posiciones.
    if (i > 0 && perder(hechas[i - 1], actual, jugadas[i - 1]) >= ERROR_GRAVE - 5) {
      const [antes] = await medir(fens[i - 1], NODOS_CONFIRMAR)
      if (actual.pv.length) [actual] = await medir(fens[i], NODOS_CONFIRMAR)
      if (cancelado()) return null
      hechas = [...hechas.slice(0, -1), recortar(antes)]
    }
    hechas = [...hechas, recortar(actual)]
    alAvanzar(hechas)
  }
  return hechas
}

const recortar = (l: Linea): Linea => ({ ...l, pv: l.pv.slice(0, 7) })

/** Convierte las evaluaciones en jugadas comentadas. Funciona con un análisis a medias. */
export function evaluarJugadas(jugadas: string[], posiciones: PosicionAnalizada[]): JugadaAnalizada[] {
  const juego = new Chess()
  return jugadas.slice(0, Math.max(0, posiciones.length - 1)).map((uci, i) => {
    const fen = juego.fen()
    const m = mover(juego, uci)
    const a = posiciones[i], b = posiciones[i + 1]
    const perdida = Math.round(perder(a, b, uci) * 10) / 10
    const quienMueve = probabilidad(b.cp)
    return {
      uci, san: m.san, color: m.color, fen, despues: m.after, perdida,
      blancas: m.color === 'w' ? 100 - quienMueve : quienMueve,
      mejor: a.pv, respuesta: b.pv,
      motivo: perdida >= ERROR_MENOR ? explicarError(fen, uci, a, b.pv.length ? b : null) : null,
    }
  })
}

/** Añade a la partida los errores de la persona que el maestro no revisó mientras jugaba. */
export function incorporarAnalisis(d: DatosPartida, posiciones: PosicionAnalizada[]): DatosPartida {
  const conocidas = new Set(d.revisiones.map((r) => r.fen))
  const nuevas: Revision[] = evaluarJugadas(d.jugadas, posiciones)
    .filter((j, i) => i >= (d.desde ?? 0) && j.color === d.color && j.perdida >= ERROR_MENOR && !conocidas.has(j.fen) && posiciones[i].pv.length > 0)
    .map((j) => ({
      fen: j.fen, uci: j.uci, san: j.san, perdida: j.perdida,
      antes: Math.round((j.color === 'w' ? j.blancas : 100 - j.blancas) * 10 + j.perdida * 10) / 10,
      mejor: j.mejor, respuesta: j.respuesta, motivo: j.motivo, corregida: false,
    }))
  return { ...d, analisis: posiciones, revisiones: [...d.revisiones, ...nuevas] }
}

export const analisisCompleto = (d: DatosPartida) => (d.analisis?.length ?? 0) > d.jugadas.length
