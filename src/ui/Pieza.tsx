import type { Color, PieceSymbol } from 'chess.js'
import dibujos from './piezas.json'

/** Piezas de Colin M.L. Burnett (GPL 2 o posterior). */
export const Pieza = ({ tipo, color }: { tipo: PieceSymbol; color: Color }) => (
  <svg className="pieza" viewBox="0 0 45 45" aria-hidden="true" dangerouslySetInnerHTML={{ __html: dibujos[`${color}${tipo}`] }} />
)
