import { Chess, type Color, type Move, type Square } from 'chess.js'
import { conArticulo, conUn, enEspanol, NOMBRE, VALOR } from './piezas'
import type { Linea } from './motor'
import {
  clavadas, columnas, contrario, enfiladas, esFinal, fichas, plan, puedeEnrocar, rasgos, sinDesarrollar, type Idea, type Rasgo,
} from './posicion'

/**
 * Textos del maestro. Stockfish solo da jugadas y evaluaciones; las frases salen de estas reglas.
 * Si ninguna aplica se devuelve null y la interfaz lo dice.
 */
export interface Motivo {
  tipo: 'apertura' | 'clavada' | 'enfilada' | 'descubierto' | 'rey-expuesto' | 'coronacion' | 'final' | 'posicional' | 'mate-permitido' | 'mate-no-visto' | 'sin-defensa' | 'captura-mala' | 'doble' | 'material' | 'captura-no-vista' | 'tablas'
  texto: string
  /** Qué conviene mirar, sin decir la solución. */
  pista: string
}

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
        const defendia = quitaDefensa(fen, jugada, c.to)
        if (!recupera)
          return {
            tipo: 'sin-defensa',
            texto: `Tu ${NOMBRE[c.captured]} de ${c.to} queda sin defensa: el rival lo captura con ${san}.`
              .replace(/(dama|torre)( de .*: el rival )lo/, '$1$2la') + defendia,
            pista: 'Revisa si alguna de tus piezas queda sin defensa.',
          }
        return {
          tipo: 'material',
          texto: `El rival gana material empezando con ${san}, que captura tu ${NOMBRE[c.captured]} de ${c.to}.${defendia}`,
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

  const tactico = respuesta && motivoTactico(tras, respuesta, mejor)
  if (tactico) return tactico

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
    if (pierde >= 2) {
      const cae = loQueCae(tras.fen(), respuesta.pv)
      return {
        tipo: 'material',
        texto: `Pierdes material en pocas jugadas${cae ?? ''}. La secuencia empieza con ${enEspanol(jugar(tras.fen(), respuesta.pv[0])!.jugada.san)}.`,
        pista: 'Calcula dos o tres jugadas más: algo tuyo cae.',
      }
    }
  }
  return motivoPosicional(fen, jugada, tras, mejor, respuesta)
}

/** « Antes la defendía tu…», si la pieza movida era la que protegía `casilla`. */
function quitaDefensa(fen: string, m: Move, casilla: Square): string {
  if (casilla === m.to) return ''
  const antes = new Chess(fen), despues = new Chess(m.after)
  return antes.attackers(casilla, m.color).includes(m.from) && !despues.attackers(casilla, m.color).includes(m.to)
    ? ` Antes defendía esa casilla ${conArticulo(m.piece)} que moviste.` : ''
}

const de = (t: Move['piece'], s: string) => `${NOMBRE[t]} de ${s}`

/** Remate de la frase «Pierdes material…»: la pieza más valiosa de quien no empieza que se captura en la secuencia sin que la capturadora caiga enseguida. */
function loQueCae(fen: string, pv: string[]): string | null {
  const ms = reproducir(fen, pv.slice(0, 9)), inicio = new Chess(fen), lado = inicio.turn()
  const caidas = ms.slice(0, 7).flatMap((m, i) => {
    if (m.color !== lado || !m.captured || m.captured === 'p') return []
    const cobrado = ms[i - 1]?.to === m.to && ms[i - 1].captured ? VALOR[ms[i - 1].captured!] : 0
    const devuelve = ms[i + 1]?.to === m.to && ms[i + 1].captured ? VALOR[m.piece] : 0
    return [{ m, neto: VALOR[m.captured] - cobrado - devuelve }]
  }).filter((x) => x.neto >= 2)
  const x = caidas.sort((a, b) => b.neto - a.neto)[0]?.m
  if (!x) {
    const primera = ms.find((m) => m.color === lado && m.captured && m.captured !== 'p')
    const habia = primera && inicio.get(primera.to)
    return habia && habia.color !== lado && habia.type === primera.captured ? `: las capturas empiezan en ${primera.to}, donde tienes ${conUn(habia.type)}` : null
  }
  // Solo se nombra la casilla si la pieza ya estaba ahí.
  const estaba = inicio.get(x.to)
  return `: cae tu ${estaba && estaba.type === x.captured && estaba.color !== lado ? de(x.captured!, x.to) : NOMBRE[x.captured!]}`
}

/** Jugadas de la secuencia, o las que se puedan leer. */
function reproducir(fen: string, pv: string[]): Move[] {
  const juego = new Chess(fen), ms: Move[] = []
  for (const uci of pv) {
    try { ms.push(juego.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })) } catch { break }
  }
  return ms
}

/** Clavadas, enfiladas y ataques descubiertos que la respuesta crea y que la secuencia aprovecha. */
function motivoTactico(tras: Chess, respuesta: Linea, mejor: Linea): Motivo | null {
  const ms = reproducir(tras.fen(), respuesta.pv)
  const r = ms[0]
  if (!r) return null
  const luego = new Chess(r.after), san = enEspanol(r.san), yo = tras.turn() === 'w' ? 'b' : 'w'
  const cae = (s: string) => ms.slice(1, 7).some((m) => m.color === r.color && m.captured && m.to === s)
  // Lo que ya estaba clavado antes no es culpa de esta jugada.
  const previas = new Set(clavadas(tras).map((k) => k.clavada.s + k.por.s))
  const k = clavadas(luego).find((x) => x.clavada.c === yo && x.por.s === r.to && !previas.has(x.clavada.s + r.from) && cae(x.clavada.s))
  if (k)
    return {
      tipo: 'clavada', pista: 'Mira si alguna de tus piezas queda clavada delante de tu rey o tu dama.',
      texto: `${san} clava tu ${de(k.clavada.t, k.clavada.s)} contra tu ${NOMBRE[k.contra.t]}, y después el rival lo captura.`.replace(/(tu (?:dama|torre) de .*rival )lo/, '$1la'),
    }
  const e = enfiladas(luego, r.to).find((x) => cae(x.detras.s))
  if (e)
    return {
      tipo: 'enfilada', pista: 'Fíjate en dos piezas tuyas que están en la misma línea.',
      texto: `${san} ataca tu ${NOMBRE[e.delante.t]}. Cuando se aparta, el rival captura lo que hay detrás: tu ${de(e.detras.t, e.detras.s)}.`,
    }
  if (luego.isCheck()) {
    const rey = luego.findPiece({ type: 'k', color: yo })[0]
    const da = luego.attackers(rey, r.color)
    if (!da.includes(r.to) || da.length > 1)
      return {
        tipo: 'descubierto', pista: 'Mira qué pieza rival queda destapada cuando se mueve otra.',
        texto: `${san} descubre un jaque: al moverse una pieza, ${conArticulo(luego.get(da.find((s) => s !== r.to)!)!.type)} de ${da.find((s) => s !== r.to)} ataca a tu rey.`,
      }
  }
  const corona = ms.slice(0, 8).find((m) => m.color === r.color && m.promotion)
  if (corona && !reproducir(tras.fen(), mejor.pv).some((m) => m.color === r.color && m.promotion))
    return { tipo: 'coronacion', pista: 'Vigila los peones rivales que están cerca de coronar.', texto: `No detienes su peón de ${ms.find((m) => m.color === r.color && m.piece === 'p')!.from}, que llega a coronar en ${corona.to}.` }
  return null
}

/** Lo que cambia sin perder material enseguida. Solo se afirma lo que se ve en el tablero o en la secuencia. */
function motivoPosicional(fen: string, jugada: Move, tras: Chess, mejor: Linea, respuesta: Linea | null): Motivo | null {
  const yo = jugada.color
  const bien = reproducir(fen, mejor.pv), mal = respuesta ? reproducir(tras.fen(), respuesta.pv) : []
  const corono = bien.find((m) => m.color === yo && m.promotion)
  if (corono)
    return { tipo: 'coronacion', texto: `Tenías un peón que llegaba a coronar en ${corono.to}. Empezaba con ${enEspanol(bien[0].san)}.`, pista: 'Tienes un peón que puede llegar a coronar.' }
  const jaques = mal.filter((m) => m.color !== yo && m.san.includes('+'))
  if (respuesta && jaques.length >= 3 && Math.abs(respuesta.cp) <= 30 && mejor.cp >= 150)
    return { tipo: 'rey-expuesto', texto: `El rival se salva con jaques seguidos, empezando con ${enEspanol(mal[0].san)}, y tu ventaja desaparece.`, pista: 'Vas ganando: comprueba si el rival puede darte jaques sin parar.' }
  if (jaques.length >= 2 && mal[0]?.san.includes('+'))
    return { tipo: 'rey-expuesto', texto: `Tu rey queda expuesto: el rival empieza con ${enEspanol(mal[0].san)} y sigue dando jaques.`, pista: 'Mira los jaques que tiene el rival contra tu rey.' }
  const [r1, r2] = mal
  if (r1?.captured === 'q' && r2?.captured === 'q' && respuesta!.cp >= 100)
    return { tipo: 'final', texto: `Permites el cambio de damas con ${enEspanol(r1.san)}, y el final que queda favorece al rival.`, pista: 'Antes de permitir un cambio de damas, piensa quién gana el final.' }
  if (bien[0]?.captured === 'q' && bien[1]?.captured === 'q' && mejor.cp >= 100)
    return { tipo: 'final', texto: `Podías cambiar las damas con ${enEspanol(bien[0].san)} y quedarte con un final favorable.`, pista: 'Mira qué cambios de piezas te favorecen.' }

  // Rasgos nuevos que aparecen con tu jugada o con la respuesta, y no estaban antes.
  const clave = (r: Rasgo) => r.tipo + r.lado + (r.tipo.startsWith('rey') ? '' : r.casillas[0])
  const antes = new Set(rasgos(fen, yo).map(clave))
  const TIPOS: Rasgo['tipo'][] = ['pasillo', 'rey-columna', 'rey-atacado', 'rey-escudo', 'clavada', 'atacada', 'retrasado', 'aislado']
  const nuevo = [tras.fen(), ...mal.slice(0, 1).map((m) => m.after)]
    .flatMap((f) => rasgos(f, yo)).find((r) => r.lado === 'mio' && TIPOS.includes(r.tipo) && !antes.has(clave(r)))
  if (nuevo)
    return { tipo: 'posicional', texto: `Tras ${enEspanol(jugada.san)}${mal[0] ? ` y ${enEspanol(mal[0].san)}` : ''}: ${nuevo.texto}`, pista: 'Comprueba qué debilita tu jugada.' }
  if (puedeEnrocar(new Chess(fen), yo) && !puedeEnrocar(tras, yo) && !esFinal(tras) && !jugada.san.startsWith('O-O'))
    return { tipo: 'posicional', texto: 'Pierdes el derecho a enrocar y tu rey se queda en el centro.', pista: 'Piensa en la seguridad de tu rey.' }
  const b = bien[0]
  if (b && !b.captured) {
    const yaLoHacia = new Set(meritos(jugada).map((x) => x.texto))
    const ventajas = meritos(b).filter((x) => !yaLoHacia.has(x.texto))
    if (ventajas.length)
      return { tipo: 'posicional', texto: `No pierdes material enseguida, pero dejaste pasar ${enEspanol(b.san)}. ${ventajas[0].texto}`, pista: 'Compara tu jugada con otra que mejore más tu posición.' }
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

const merito = (m: Move) => { const [x] = meritos(m); return x ? ` ${x.texto}` : '' }

/** Lo que consigue una jugada, de lo más concreto a lo más general. */
export function meritos(m: Move): Idea[] {
  const res: Idea[] = [], poner = (texto: string, casillas: string[] = [m.to]) => void res.push({ texto, casillas })
  if (m.san.includes('#')) return [{ texto: 'Jaque mate.', casillas: [m.to] }]
  const juego = new Chess(m.after), antes = new Chess(m.before), otro = contrario(m.color)
  if (m.promotion) poner(`El peón corona y se convierte en ${NOMBRE[m.promotion]}.`)
  const doble = ataqueDoble(juego, m.to)
  if (doble.length) poner(`Ataca a la vez ${lista(juego, doble, 'su')}.`, [m.to, ...doble])
  if (m.captured && !juego.attackers(m.to, otro).length) poner(`Captura ${conUn(m.captured)} y no se puede recapturar.`)
  else if (m.captured && VALOR[m.captured] > VALOR[m.piece]) poner(`Cambia ${conUn(m.piece)} por ${conUn(m.captured)}, que vale más.`)
  if (m.isKingsideCastle() || m.isQueensideCastle()) poner('Pone el rey a salvo y activa la torre.')
  if (m.san.includes('+')) poner('Da jaque y obliga al rival a responder.')
  const estaban = new Set(clavadas(antes).map((k) => k.clavada.s + k.por.s))
  for (const k of clavadas(juego).filter((x) => x.por.c === m.color && x.por.s === m.to && !estaban.has(x.clavada.s + m.from)))
    poner(`Clava su ${de(k.clavada.t, k.clavada.s)} contra ${conArticulo(k.contra.t)}.`, [m.to, k.clavada.s, k.contra.s])
  if (clavadas(antes).some((k) => k.clavada.c === m.color && !clavadas(juego).some((x) => x.clavada.s === k.clavada.s && x.por.s === k.por.s)) && !m.captured)
    poner('Deshace una clavada.')
  const enAprietos = (j: Chess, s: Square, t: Move['piece']) => {
    const a = j.attackers(s, otro)
    return a.length > 0 && (!j.attackers(s, m.color).length || a.some((x) => VALOR[j.get(x)!.type] < VALOR[t]))
  }
  if (m.piece !== 'k' && enAprietos(antes, m.from, m.piece) && !enAprietos(juego, m.to, m.piece))
    poner(`Salva ${conArticulo(m.piece)}, que estaba atacad${'qr'.includes(m.piece) ? 'a' : 'o'}.`, [m.from, m.to])
  const protegida = fichas(juego).find((f) => f.c === m.color && f.s !== m.to && f.t !== 'k' && antes.attackers(f.s, otro).length > 0 &&
    !antes.attackers(f.s, m.color).length && juego.attackers(f.s, m.color).includes(m.to))
  if (protegida) poner(`Defiende ${conArticulo(protegida.t)} de ${protegida.s}, que estaba atacad${'qr'.includes(protegida.t) ? 'a' : 'o'}.`, [m.to, protegida.s])
  if (!doble.length) {
    const presa = fichas(juego).find((f) => f.c === otro && f.t !== 'k' && juego.attackers(f.s, m.color).includes(m.to) && !antes.attackers(f.s, m.color).includes(m.from) &&
      (VALOR[f.t] > VALOR[m.piece] || !juego.attackers(f.s, otro).length))
    if (presa) poner(`Ataca su ${de(presa.t, presa.s)}${VALOR[presa.t] > VALOR[m.piece] ? '' : ', que no tiene defensa'}.`, [m.to, presa.s])
  }
  if (antes.moveNumber() <= 14 && sinDesarrollar(antes, m.color).some((f) => f.s === m.from)) poner('Desarrolla una pieza.')
  if (antes.moveNumber() <= 12 && m.piece === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(m.to)) poner('Ocupa el centro.')
  const cols = columnas(juego, m.color)
  if (m.piece === 'r' && m.from[0] !== m.to[0] && cols.semiabiertas.includes(m.to[0]))
    poner(`Lleva la torre a la columna ${m.to[0]}, ${cols.abiertas.includes(m.to[0]) ? 'que está abierta' : 'donde no la tapa ningún peón propio'}.`)
  if (m.piece === 'p' && rasgos(m.after, m.color).some((r) => r.lado === 'mio' && r.tipo === 'pasado' && r.casillas[0] === m.to))
    poner(`Avanza un peón pasado: está más cerca de coronar.`)
  if (m.piece === 'k' && esFinal(juego) && !m.san.startsWith('O')) {
    const centro = (s: string) => Math.max(Math.abs('abcdefgh'.indexOf(s[0]) - 3.5), Math.abs(Number(s[1]) - 4.5))
    if (centro(m.to) < centro(m.from)) poner('Acerca el rey al centro, donde más ayuda en el final.')
  }
  return res
}

/** El motivo, o solo su pista si el texto diría cuál era la mejor jugada. */
export function sinSolucion(m: Motivo, fen: string, mejor: string[]): string {
  const san = mejor[0] && jugar(fen, mejor[0])?.jugada.san
  const revela = m.tipo === 'captura-no-vista' || m.tipo === 'mate-no-visto' || (san && m.texto.includes(enEspanol(san)))
  return revela ? m.pista : m.texto
}

export interface JugadaPorExplicar {
  uci: string
  perdida: number
  mejor: string[]
  respuesta: string[]
  motivo: Motivo | null
  /** Si es false, no se revela la mejor jugada. */
  mostrarMejor: boolean
}

export interface Explicacion {
  titulo: string
  flecha?: { uci: string; tipo: 'mejor' | 'mala' }
  ideas: Idea[]
}

const enPalabras = (fen: string, pv: string[]) => reproducir(fen, pv).map((m, i) => {
  const n = m.before.split(' ')[5]
  return (m.color === 'w' ? `${n}. ` : i === 0 ? `${n}… ` : '') + enEspanol(m.san)
}).join(' ')

/**
 * Explicación larga de una posición, para «Explícame más». Con `jugada` habla de ella y de la mejor;
 * sin ella solo describe la posición y el plan, sin revelar la solución.
 */
export function explicarMas(
  fen: string, yo: Color,
  jugada?: JugadaPorExplicar,
): Explicacion[] {
  const res: Explicacion[] = []
  if (jugada) {
    const mia = jugar(fen, jugada.uci)
    if (mia) {
      const m = mia.jugada, ideas: Idea[] = []
      const mala = jugada.perdida > 5
      if (mala && jugada.motivo) ideas.push({ texto: jugada.mostrarMejor ? jugada.motivo.texto : sinSolucion(jugada.motivo, fen, jugada.mejor), casillas: [m.to] })
      if (mala && jugada.respuesta.length)
        ideas.push({ texto: `El rival seguiría así: ${enPalabras(m.after, jugada.respuesta.slice(0, 5))}.`, casillas: [jugada.respuesta[0].slice(0, 2), jugada.respuesta[0].slice(2, 4)] })
      for (const x of meritos(m).slice(0, mala ? 1 : 3)) ideas.push(mala ? { ...x, texto: `A favor: ${x.texto[0].toLowerCase()}${x.texto.slice(1)}` } : x)
      if (ideas.length) res.push({ titulo: `Tu jugada, ${enEspanol(m.san)}`, ideas, flecha: { uci: jugada.uci, tipo: mala ? 'mala' : 'mejor' } })
      const mejor = jugada.mostrarMejor && jugada.mejor[0] !== jugada.uci && jugada.mejor[0] ? jugar(fen, jugada.mejor[0]) : null
      if (mejor)
        res.push({
          titulo: `La mejor, ${enEspanol(mejor.jugada.san)}`, flecha: { uci: jugada.mejor[0], tipo: 'mejor' },
          ideas: [...meritos(mejor.jugada).slice(0, 3), ...(jugada.mejor.length > 1 ? [{ texto: `Podría seguir así: ${enPalabras(fen, jugada.mejor.slice(0, 5))}.`, casillas: [mejor.jugada.from, mejor.jugada.to] }] : [])],
        })
    }
  }
  const r = rasgos(fen, yo)
  const escoger = (lado: Rasgo['lado']) => {
    const vistos = new Map<string, number>()
    // Como mucho dos de cada tipo, para no llenar la lista de peones.
    return r.filter((x) => x.lado === lado && (vistos.set(x.tipo, (vistos.get(x.tipo) ?? 0) + 1), vistos.get(x.tipo)! <= 2)).slice(0, 4)
  }
  const [mios, suyos] = [escoger('mio'), escoger('suyo')]
  if (mios.length) res.push({ titulo: 'Tu posición', ideas: mios })
  // Sin jugada no se señalan sus piezas atacadas: sería dar la solución.
  const visibles = jugada?.mostrarMejor ? suyos : suyos.filter((x) => x.tipo !== 'atacada')
  if (visibles.length) res.push({ titulo: 'La posición del rival', ideas: visibles })
  res.push({ titulo: 'Qué buscar', ideas: plan(fen, yo) })
  return res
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
