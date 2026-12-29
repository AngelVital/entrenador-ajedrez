import type { Estado } from '../nucleo/motor'
import { Chess } from 'chess.js'
import type { Resultado } from '../nucleo/partida'
import { enEspanol } from '../nucleo/piezas'

export const INICIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

const MOTIVO: Record<Resultado['motivo'], string> = {
  mate: 'por jaque mate', abandono: 'por abandono', ahogado: 'por rey ahogado',
  repeticion: 'por repetición', material: 'por falta de material', cincuenta: 'por la regla de 50 jugadas',
}
export const PUNTOS = { 0: 'Derrota', 0.5: 'Tablas', 1: 'Victoria' } as const

const DIA = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' })
export const fechaCorta = (iso: string) => DIA.format(new Date(iso))

export const resultadoCorto = (r: Resultado) => PUNTOS[r.puntos]
export const resultadoLargo = (r: Resultado) => `${PUNTOS[r.puntos]} ${MOTIVO[r.motivo]}`

/** Posiciones y notación de una secuencia que empieza en `fen`. La primera posición es `fen`. */
export function secuencia(fen: string, pv: string[]) {
  const juego = new Chess(fen)
  const pasos = [{ fen, uci: null as string | null, texto: '' }]
  for (const uci of pv) {
    try {
      const n = juego.moveNumber(), blancas = juego.turn() === 'w'
      const m = juego.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      const prefijo = blancas ? `${n}. ` : pasos.length === 1 ? `${n}… ` : ''
      pasos.push({ fen: juego.fen(), uci, texto: prefijo + enEspanol(m.san) })
    } catch {
      break
    }
  }
  return pasos
}

/** Qué está esperando Stockfish, o null si ya está listo o falló. */
export function esperaDelMotor({ fase, avance }: Estado): string | null {
  if (fase === 'descargando') return `Descargando Stockfish: ${avance ? Math.floor((avance.hechos / avance.total) * 100) : 0} %`
  return fase === 'arrancando' ? 'Stockfish está arrancando…' : null
}
