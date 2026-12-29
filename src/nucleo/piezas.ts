import type { PieceSymbol } from 'chess.js'

export const VALOR: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
export const NOMBRE: Record<PieceSymbol, string> = {
  p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey',
}
const LETRA: Record<string, string> = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' }

export const conArticulo = (p: PieceSymbol) => (p === 'q' || p === 'r' ? 'la ' : 'el ') + NOMBRE[p]
export const conUn = (p: PieceSymbol) => (p === 'q' || p === 'r' ? 'una ' : 'un ') + NOMBRE[p]

/** Notación en español: Nf3 pasa a Cf3. */
export const enEspanol = (san: string) => san.replace(/[KQRBN]/g, (c) => LETRA[c])
