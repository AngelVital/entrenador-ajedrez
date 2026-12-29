import { Chess, type Color, type Move, type Square } from 'chess.js'
import { conArticulo, conUn, enEspanol, NOMBRE, VALOR } from './piezas'
import type { Linea } from './motor'

/**
 * Textos del maestro. Stockfish solo da jugadas y evaluaciones; las frases salen de estas reglas.
 * Si ninguna aplica se devuelve null y la interfaz lo dice.
 */
export interface Motivo {
  tipo: 'apertura' | 'mate-permitido' | 'mate-no-visto' | 'sin-defensa' | 'captura-mala' | 'doble' | 'material' | 'captura-no-vista' | 'tablas'
  texto: string
  /** Qué conviene mirar, sin decir la solución. */
  pista: string
}

const contrario = (c: Color): Color => (c === 'w' ? 'b' : 'w')

export function jugar(fen: string, uci: string): { juego: Chess; jugada: Move } | null {
  const juego = new Chess(fen)
  try {
    return { juego, jugada: juego.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }) }
  } catch {
    return null
  }
}

/** Material que gana quien empieza la secuencia, medido cuando se acaban las capturas. */
export function saldo(fen: string, pv: string[], maximo = 7): number {
  const juego = new Chess(fen)
  const lado = juego.turn()
  let total = 0
  for (const [i, uci] of pv.slice(0, maximo).entries()) {
    let m: Move
    try {
      m = juego.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    } catch {
      break
    }
    if (i > 0 && !m.captured && !juego.isCheck()) break
    const ganado = (m.captured ? VALOR[m.captured] : 0) + (m.promotion ? VALOR[m.promotion] - 1 : 0)
    total += m.color === lado ? ganado : -ganado
  }
  return total
}

/** Piezas valiosas que la pieza de `casilla` ataca a la vez. Devuelve [] si son menos de dos. */
function ataqueDoble(juego: Chess, casilla: Square): Square[] {
  const p = juego.get(casilla)
  if (!p) return []
  const victimas = juego
    .board()
    .flat()
    .filter((x) => x !== null && x.color !== p.color && juego.attackers(x.square, p.color).includes(casilla))
    .filter((x) => {
      const defendida = juego.attackers(x!.square, contrario(p.color)).length > 0
      return x!.type === 'k' || VALOR[x!.type] > VALOR[p.type] || (!defendida && x!.type !== 'p')
    })
    .map((x) => x!.square)
  return victimas.length >= 2 ? victimas : []
}

const lista = (juego: Chess, casillas: Square[], de: 'tu' | 'su') =>
  casillas
    .slice(0, 2)
    .map((s) => {
      const t = juego.get(s)!.type
      return t === 'k' ? `${de} rey` : `${de} ${NOMBRE[t]} de ${s}`
    })
    .join(' y ')

export const enMate = (n: number) => (n <= 1 ? 'mate en una jugada' : `mate en ${n} jugadas`)

/** Por qué falla `uci`. `mejor` parte de `fen`; `respuesta`, de la posición tras la jugada. */
export function explicarError(fen: string, uci: string, mejor: Linea, respuesta: Linea | null): Motivo | null {
  const mia = jugar(fen, uci)
  if (!mia) return null
  const { juego: tras, jugada } = mia

  if (tras.isStalemate() || tras.isDraw())
    return {
      tipo: 'tablas',
      texto: tras.isStalemate() ? 'El rival queda ahogado y la partida termina en tablas.' : 'La partida termina en tablas y tenías ventaja.',
      pista: 'Tienes ventaja: comprueba que al rival le quede alguna jugada legal.',
    }
  if (respuesta?.mate && respuesta.mate > 0)
    return {
      tipo: 'mate-permitido',
      texto: `Permites ${enMate(respuesta.mate)}.`,
      pista: 'Mira los jaques que tiene el rival contra tu rey.',
    }
  if (mejor.mate && mejor.mate > 0)
    return { tipo: 'mate-no-visto', texto: `Tenías ${enMate(mejor.mate)}.`, pista: 'Mira los jaques que tienes contra el rey rival.' }

  if (respuesta?.pv.length) {
    const r = jugar(tras.fen(), respuesta.pv[0])
    const gana = saldo(tras.fen(), respuesta.pv)
    const perdido = gana - (jugada.captured ? VALOR[jugada.captured] : 0)
    if (r && gana >= 1 && perdido >= 1) {
      const c = r.jugada
      const san = enEspanol(c.san)
      if (c.captured) {
        const recupera = r.juego.attackers(c.to, jugada.color).length > 0
        if (c.to === jugada.to && jugada.captured)
          return {
            tipo: 'captura-mala',
            texto: `La captura en ${c.to} pierde material: el rival responde ${san}.`,
            pista: 'Antes de capturar, cuenta quién defiende esa casilla.',
          }
        if (!recupera)
          return {
            tipo: 'sin-defensa',
            texto: `Tu ${NOMBRE[c.captured]} de ${c.to} queda sin defensa: el rival lo captura con ${san}.`
              .replace(/(dama|torre)( de .*: el rival )lo/, '$1$2la'),
            pista: 'Revisa si alguna de tus piezas queda sin defensa.',
          }
        return {
          tipo: 'material',
          texto: `El rival gana material empezando con ${san}, que captura tu ${NOMBRE[c.captured]} de ${c.to}.`,
          pista: 'Mira qué puede capturar el rival en su próximo turno.',
        }
      }
    }
    if (r) {
      const doble = ataqueDoble(r.juego, r.jugada.to)
      const ganaLuego = Math.max(...[3, 5, 7].map((n) => saldoFinal(tras.fen(), respuesta.pv, n)))
      if (doble.length && ganaLuego >= 1)
        return {
          tipo: 'doble',
          texto: `El rival tiene un ataque doble con ${enEspanol(r.jugada.san)}: amenaza ${lista(r.juego, doble, 'tu')}.`,
          pista: 'Busca una jugada rival que ataque dos de tus piezas a la vez.',
        }
    }
  }

  const buena = jugar(fen, mejor.pv[0])
  if (buena) {
    const m = buena.jugada
    if (m.captured && saldo(fen, mejor.pv) >= 1)
      return {
        tipo: 'captura-no-vista',
        texto: `Podías ganar material capturando ${conArticulo(m.captured)} de ${m.to}.`,
        pista: 'Hay una captura que gana material.',
      }
    const doble = ataqueDoble(buena.juego, m.to)
    if (doble.length && saldoFinal(fen, mejor.pv, 5) >= 1)
      return {
        tipo: 'doble',
        texto: `Tenías un ataque doble con ${enEspanol(m.san)}: amenaza ${lista(buena.juego, doble, 'su')}.`,
        pista: 'Busca una jugada que ataque dos piezas rivales a la vez.',
      }
  }
  if (respuesta) {
    const pierde = saldoFinal(tras.fen(), respuesta.pv, 7)
    if (pierde >= 2)
      return {
        tipo: 'material',
        texto: `Pierdes material en pocas jugadas. La secuencia empieza con ${enEspanol(jugar(tras.fen(), respuesta.pv[0])!.jugada.san)}.`,
        pista: 'Calcula dos o tres jugadas más: algo tuyo cae.',
      }
  }
  return null
}

/** Material ganado tras exactamente `n` jugadas, aunque haya jugadas tranquilas en medio. */
function saldoFinal(fen: string, pv: string[], n: number): number {
  const juego = new Chess(fen)
  const lado = juego.turn()
  let total = 0
  for (const uci of pv.slice(0, n)) {
    try {
      const m = juego.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      if (m.captured) total += m.color === lado ? VALOR[m.captured] : -VALOR[m.captured]
    } catch {
      break
    }
  }
  return total
}

/** La primera pista de una posición, antes de saber qué va a jugar la persona. */
export function pistaGeneral(fen: string, mejor: Linea): string {
  const b = jugar(fen, mejor.pv[0])
  if (!b) return 'Compara dos jugadas antes de decidir.'
  const m = b.jugada
  if (mejor.mate && mejor.mate > 0) return `Tienes ${enMate(mejor.mate)}. Mira los jaques.`
  if (new Chess(fen).isCheck()) return 'Estás en jaque: compara mover el rey, cubrir y capturar.'
  if (m.captured && saldo(fen, mejor.pv) >= 1) return 'Hay una captura que gana material.'
  if (ataqueDoble(b.juego, m.to).length && saldoFinal(fen, mejor.pv, 5) >= 1) return 'Busca una jugada que ataque dos piezas a la vez.'
  if (m.isKingsideCastle() || m.isQueensideCastle()) return 'Piensa en la seguridad de tu rey.'
  const antes = new Chess(fen)
  if (antes.attackers(m.from, contrario(m.color)).some((s) => VALOR[antes.get(s)!.type] < VALOR[m.piece] || !antes.attackers(m.from, m.color).length))
    return 'Una de tus piezas está atacada.'
  if (m.captured) return 'Mira los cambios de piezas que tienes.'
  if (m.san.includes('+')) return 'Mira los jaques que tienes.'
  if (antes.moveNumber() <= 12 && 'nb'.includes(m.piece)) return 'Piensa qué pieza te falta desarrollar.'
  return 'No hay nada forzado. Busca tu pieza peor colocada.'
}

/** Frase corta sobre una jugada que no fue un error grave. */
export function comentarJugada(m: Move, perdida: number, esLaMejor: boolean, motivo: Motivo | null): string {
  const san = enEspanol(m.san)
  if (perdida >= 10) return `${san} es un error ${perdida >= 20 ? 'grave' : 'menor'}. ${motivo?.texto ?? 'No tengo una explicación en palabras.'}`
  if (perdida > 5) return `${san} es jugable, aunque había algo mejor.${motivo ? ` ${motivo.texto}` : ''}`
  const calidad = esLaMejor ? `${san} es la mejor jugada.` : `${san} es una buena jugada.`
  return `${calidad}${merito(m)}`
}

function merito(m: Move): string {
  if (m.san.includes('#')) return ' Jaque mate.'
  if (m.isKingsideCastle() || m.isQueensideCastle()) return ' Tu rey queda más seguro.'
  const juego = new Chess(m.after)
  const doble = ataqueDoble(juego, m.to)
  if (doble.length) return ` Ataca a la vez ${lista(juego, doble, 'su')}.`
  if (m.captured && !juego.attackers(m.to, contrario(m.color)).length) return ` Capturas ${conUn(m.captured)} y no te pueden recapturar.`
  if (m.san.includes('+')) return ' Da jaque y obliga al rival a responder.'
  const antes = new Chess(m.before)
  if (antes.attackers(m.from, contrario(m.color)).length && !antes.attackers(m.from, m.color).length)
    return ` Salvas tu ${NOMBRE[m.piece]}, que estaba atacad${'qr'.includes(m.piece) ? 'a' : 'o'}.`
  if (antes.moveNumber() <= 12) {
    if ('nb'.includes(m.piece) && /[18]/.test(m.from[1])) return ' Desarrollas una pieza.'
    if (m.piece === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(m.to)) return ' Ocupa el centro.'
  }
  return ''
}

/** Amenaza del rival: lo que haría si pudiera jugar otra vez. */
export function fenDeAmenaza(fen: string): string | null {
  const juego = new Chess(fen)
  if (juego.isCheck() || juego.isGameOver()) return null
  const t = fen.split(' ')
  t[1] = contrario(juego.turn())
  t[3] = '-'
  return t.join(' ')
}

export function explicarAmenaza(fen: string, linea: Linea): string | null {
  const r = jugar(fen, linea.pv[0])
  if (!r) return null
  const m = r.jugada
  const san = enEspanol(m.san)
  if (linea.mate && linea.mate > 0) return `Amenaza ${enMate(linea.mate)}, empezando con ${san}.`
  if (m.captured && saldo(fen, linea.pv) >= 1) return `Amenaza ${san}, que captura tu ${NOMBRE[m.captured]} de ${m.to}.`
  const doble = ataqueDoble(r.juego, m.to)
  if (doble.length) return `Amenaza un ataque doble con ${san} contra ${lista(r.juego, doble, 'tu')}.`
  return `Amenaza ${san}.`
}
