import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { NOMBRE, VALOR } from './piezas'

/**
 * Lo que se ve en una posición sin calcular: clavadas, seguridad del rey, peones y piezas mal colocadas.
 * Cada rasgo es comprobable en el tablero. No dice qué jugada es mejor: de eso se encarga Stockfish.
 */
export interface Idea {
  texto: string
  casillas: string[]
}
export interface Rasgo extends Idea {
  tipo:
    | 'clavada' | 'atacada' | 'pasillo' | 'rey-centro' | 'rey-columna' | 'rey-escudo' | 'rey-atacado' | 'sin-desarrollar'
    | 'pasado' | 'aislado' | 'doblado' | 'retrasado' | 'alfil-malo' | 'caballo-borde' | 'torre-columna'
  lado: 'mio' | 'suyo'
  /** Cuánto importa, para elegir qué contar. */
  peso: number
}
interface Ficha { s: Square; t: PieceSymbol; c: Color }

const COLS = 'abcdefgh'
export const contrario = (c: Color): Color => (c === 'w' ? 'b' : 'w')
const col = (s: string) => COLS.indexOf(s[0])
const fila = (s: string) => Number(s[1])
const casilla = (c: number, f: number): Square | null => (c < 0 || c > 7 || f < 1 || f > 8 ? null : (`${COLS[c]}${f}` as Square))
/** Fila vista desde el lado de cada color: 1 es la propia, 8 la de coronación. */
const avance = (s: string, c: Color) => (c === 'w' ? fila(s) : 9 - fila(s))
const femenina = (t: PieceSymbol) => t === 'q' || t === 'r'
const o = (t: PieceSymbol) => (femenina(t) ? 'a' : 'o')
export const enumerar = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} y ${x.at(-1)}`)

const RECTAS = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const DIAGONALES = [[1, 1], [1, -1], [-1, 1], [-1, -1]]

export function fichas(j: Chess): Ficha[] {
  return j.board().flat().filter((x) => x !== null).map((x) => ({ s: x.square, t: x.type, c: x.color }))
}

/** Primera y segunda pieza en cada línea que recorre una torre, un alfil o una dama. */
function lineas(j: Chess, f: Ficha): [Ficha, Ficha | null][] {
  const dirs = f.t === 'r' ? RECTAS : f.t === 'b' ? DIAGONALES : f.t === 'q' ? [...RECTAS, ...DIAGONALES] : []
  return dirs.flatMap(([dc, df]) => {
    const vistas: Ficha[] = []
    for (let i = 1; vistas.length < 2; i++) {
      const s = casilla(col(f.s) + dc * i, fila(f.s) + df * i)
      if (!s) break
      const p = j.get(s)
      if (p) vistas.push({ s, t: p.type, c: p.color })
    }
    return vistas.length ? [[vistas[0], vistas[1] ?? null] as [Ficha, Ficha | null]] : []
  })
}

export interface Clavada { clavada: Ficha; por: Ficha; contra: Ficha }

/** Piezas que no pueden apartarse sin exponer al rey o a una pieza más valiosa. Los peones no se cuentan. */
export function clavadas(j: Chess): Clavada[] {
  return fichas(j).flatMap((por) =>
    lineas(j, por).flatMap(([a, b]) =>
      b && a.c !== por.c && b.c === a.c && a.t !== 'p' && a.t !== 'k' &&
      (b.t === 'k' || (b.t === 'q' && VALOR[por.t] < VALOR.q && VALOR[a.t] < VALOR.q))
        ? [{ clavada: a, por, contra: b }] : []))
}

/** El rey o una pieza valiosa debe apartarse y deja a otra detrás. */
export function enfiladas(j: Chess, desde: Square): { delante: Ficha; detras: Ficha }[] {
  const p = j.get(desde)
  if (!p) return []
  return lineas(j, { s: desde, t: p.type, c: p.color }).flatMap(([a, b]) =>
    b && a.c !== p.color && b.c === a.c && b.t !== 'p' && b.t !== 'k' && (a.t === 'k' || (VALOR[a.t] > VALOR[p.type] && VALOR[a.t] >= VALOR[b.t]))
      ? [{ delante: a, detras: b }] : [])
}

const movilidad = (j: Chess, f: Ficha) => {
  // Con el turno del dueño de la pieza y sin peón al paso, para poder medir a los dos lados.
  const t = j.fen().split(' ')
  if (t[1] !== f.c) { t[1] = f.c; t[3] = '-' }
  try {
    const k = new Chess(t.join(' '))
    return k.isCheck() ? null : k.moves({ square: f.s, verbose: true }).filter((m) =>
      !k.attackers(m.to, contrario(f.c)).some((a) => VALOR[k.get(a)!.type] < VALOR[f.t])).length
  } catch {
    return null
  }
}

const CASA: Record<Color, Partial<Record<PieceSymbol, string[]>>> = {
  w: { n: ['b1', 'g1'], b: ['c1', 'f1'] }, b: { n: ['b8', 'g8'], b: ['c8', 'f8'] },
}
export const sinDesarrollar = (j: Chess, c: Color) => fichas(j).filter((f) => f.c === c && CASA[c][f.t]?.includes(f.s))

export const materialDe = (j: Chess, c: Color) => fichas(j).reduce((n, f) => n + (f.c === c && f.t !== 'k' ? VALOR[f.t] : 0), 0)
/** Sin damas, o con muy pocas piezas además de los peones. */
export const esFinal = (j: Chess) => {
  const p = fichas(j).filter((f) => f.t !== 'k' && f.t !== 'p')
  const por = (c: Color) => p.filter((f) => f.c === c).reduce((n, f) => n + VALOR[f.t], 0)
  return Math.max(por('w'), por('b')) <= (p.some((f) => f.t === 'q') ? 9 : 13)
}

export const puedeEnrocar = (j: Chess, c: Color) => {
  const d = j.getCastlingRights(c)
  return d.k || d.q
}

/** Columnas sin peones, y columnas sin peones de `c`. */
export const columnas = (j: Chess, c: Color) => {
  const peones = fichas(j).filter((f) => f.t === 'p')
  const libre = (x: Ficha[]) => [...COLS].filter((l) => !x.some((p) => p.s[0] === l))
  return { abiertas: libre(peones), semiabiertas: libre(peones.filter((p) => p.c === c)) }
}

function delRey(j: Chess, c: Color, tu: string): Omit<Rasgo, 'lado'>[] {
  const f = fichas(j), rey = f.find((x) => x.t === 'k' && x.c === c)!, otro = contrario(c)
  const pesadas = f.filter((x) => x.c === otro && (x.t === 'q' || x.t === 'r'))
  const dama = pesadas.some((x) => x.t === 'q')
  const res: Omit<Rasgo, 'lado'>[] = []
  if (avance(rey.s, c) === 1 && pesadas.length && !j.isCheck()) {
    const salidas = [-1, 0, 1].map((d) => casilla(col(rey.s) + d, c === 'w' ? 2 : 7)).filter((s) => s !== null)
    const guardias = f.filter((x) => x.c === c && (x.t === 'r' || x.t === 'q') && fila(x.s) === fila(rey.s))
    const torreLibre = pesadas.some((x) => !f.some((y) => y.t === 'p' && y.c === otro && y.s[0] === x.s[0]))
    if (!guardias.length && torreLibre && salidas.every((s) => j.get(s)?.color === c && j.get(s)?.type === 'p'))
      res.push({ tipo: 'pasillo', peso: 8, casillas: [rey.s, ...salidas], texto: `${tu} rey no tiene salida por sus propios peones y ninguna torre cuida la primera fila: hay peligro de mate de pasillo.` })
  }
  if (!dama || esFinal(j)) return res
  const peones = f.filter((x) => x.t === 'p' && x.c === c)
  const centro = (rey.s[0] === 'd' || rey.s[0] === 'e') && avance(rey.s, c) <= 2
  if (centro) {
    const abiertas = ['d', 'e'].filter((l) => !peones.some((p) => p.s[0] === l))
    if (abiertas.length && j.moveNumber() >= 7)
      res.push({
        tipo: 'rey-centro', peso: 6, casillas: [rey.s],
        texto: `${tu} rey sigue en el centro, con ${abiertas.length > 1 ? 'las columnas d y e' : `la columna ${abiertas[0]}`} sin peones que lo cubran.${puedeEnrocar(j, c) ? ' Todavía puede enrocarse.' : ' Ya no puede enrocarse.'}`,
      })
    return res
  }
  const cerca = [-1, 0, 1].map((d) => COLS[col(rey.s) + d]).filter(Boolean)
  const vacias = cerca.filter((l) => !peones.some((p) => p.s[0] === l))
  const conPesada = vacias.flatMap((l) => pesadas.filter((x) => x.s[0] === l).slice(0, 1))
  if (conPesada.length)
    res.push({
      tipo: 'rey-columna', peso: 7, casillas: [rey.s, conPesada[0].s],
      texto: `La columna ${conPesada[0].s[0]}, junto a ${tu.toLowerCase()} rey, no tiene peón que la cierre y ${tu === 'Tu' ? 'el rival tiene' : 'tú tienes'} ahí una ${NOMBRE[conPesada[0].t]}.`,
    })
  else if (avance(rey.s, c) === 1 && vacias.length)
    res.push({ tipo: 'rey-escudo', peso: 4, casillas: [rey.s, `${vacias[0]}${c === 'w' ? 2 : 7}`], texto: `Al escudo de ${tu.toLowerCase()} rey ${vacias.length > 1 ? `le faltan los peones de ${enumerar(vacias)}` : `le falta el peón de ${vacias[0]}`}.` })
  const zona = [-1, 0, 1].flatMap((dc) => [-1, 0, 1].map((df) => casilla(col(rey.s) + dc, fila(rey.s) + df))).filter((s) => s !== null)
  const atacantes = [...new Set(zona.flatMap((s) => j.attackers(s, otro)))].filter((s) => !'pk'.includes(j.get(s)!.type))
  if (atacantes.length >= 3)
    res.push({ tipo: 'rey-atacado', peso: 7, casillas: [rey.s, ...atacantes], texto: `${atacantes.length} piezas ${tu === 'Tu' ? 'rivales' : 'tuyas'} apuntan a las casillas de ${tu.toLowerCase()} rey.` })
  return res
}

function deLosPeones(j: Chess, c: Color, tu: string): Omit<Rasgo, 'lado'>[] {
  const f = fichas(j).filter((x) => x.t === 'p'), mios = f.filter((x) => x.c === c), suyos = f.filter((x) => x.c !== c)
  const res: Omit<Rasgo, 'lado'>[] = [], otro = contrario(c)
  const vecinos = (p: Ficha) => mios.filter((x) => Math.abs(col(x.s) - col(p.s)) === 1)
  for (const p of mios) {
    const a = avance(p.s, c)
    const frente = suyos.filter((x) => Math.abs(col(x.s) - col(p.s)) <= 1 && avance(x.s, c) > a)
    const delante = mios.some((x) => x.s[0] === p.s[0] && avance(x.s, c) > a)
    if (!frente.length && !delante) {
      if (a >= 4) res.push({ tipo: 'pasado', peso: a >= 5 ? 6 : 3, casillas: [p.s], texto: `${tu} peón de ${p.s} está pasado: ningún peón contrario puede frenarlo.` })
      continue
    }
    const expuesto = !suyos.some((x) => x.s[0] === p.s[0]) && !delante
    if (!vecinos(p).length) {
      if (expuesto) res.push({ tipo: 'aislado', peso: 3, casillas: [p.s], texto: `${tu} peón de ${p.s} está aislado: ningún otro peón puede defenderlo.` })
    } else if (expuesto && a <= 4 && vecinos(p).every((x) => avance(x.s, c) > a)) {
      const paso = casilla(col(p.s), fila(p.s) + (c === 'w' ? 1 : -1))!
      if (j.attackers(paso, otro).some((s) => j.get(s)!.type === 'p'))
        res.push({ tipo: 'retrasado', peso: 3, casillas: [p.s, paso], texto: `${tu} peón de ${p.s} quedó retrasado: los peones vecinos ya avanzaron y no puede pasar a ${paso} sin que lo capture un peón.` })
    }
  }
  for (const l of COLS) {
    const en = mios.filter((p) => p.s[0] === l)
    if (en.length > 1) res.push({ tipo: 'doblado', peso: 2, casillas: en.map((p) => p.s), texto: `${tu === 'Tu' ? 'Tienes' : 'El rival tiene'} peones doblados en la columna ${l}: no pueden defenderse entre sí.` })
  }
  return res
}

function deLasPiezas(j: Chess, c: Color, tu: string): Omit<Rasgo, 'lado'>[] {
  const f = fichas(j), mias = f.filter((x) => x.c === c), otro = contrario(c), n = j.moveNumber()
  const res: Omit<Rasgo, 'lado'>[] = []
  const pieza = (x: Ficha) => `${tu.toLowerCase()} ${NOMBRE[x.t]} de ${x.s}`
  const mayus = (t: string) => t[0].toUpperCase() + t.slice(1)
  for (const k of clavadas(j).filter((k) => k.clavada.c === c))
    res.push({
      tipo: 'clavada', peso: k.contra.t === 'k' ? 6 : 5, casillas: [k.clavada.s, k.por.s, k.contra.s],
      texto: k.contra.t === 'k'
        ? `${mayus(pieza(k.clavada))} está clavad${o(k.clavada.t)}: ${femenina(k.por.t) ? 'la' : 'el'} ${NOMBRE[k.por.t]} de ${k.por.s} apunta al rey que tiene detrás y no puede salir de esa línea.`
        : `${mayus(pieza(k.clavada))} está clavad${o(k.clavada.t)}: si se mueve, ${femenina(k.por.t) ? 'la' : 'el'} ${NOMBRE[k.por.t]} de ${k.por.s} captura la dama de ${k.contra.s}.`,
    })
  for (const x of mias) {
    if (x.t === 'k' || x.t === 'p') continue
    const atacan = j.attackers(x.s, otro)
    const barato = atacan.find((s) => VALOR[j.get(s)!.type] < VALOR[x.t])
    if (atacan.length && !j.attackers(x.s, c).length)
      res.push({ tipo: 'atacada', peso: 9, casillas: [x.s, atacan[0]], texto: `${mayus(pieza(x))} está atacad${o(x.t)} y sin defensa.` })
    else if (barato)
      res.push({ tipo: 'atacada', peso: 9, casillas: [x.s, barato], texto: `Un${femenina(j.get(barato)!.type) ? 'a' : ''} ${NOMBRE[j.get(barato)!.type]} ataca ${pieza(x)}, que vale más.` })
  }
  const atras = sinDesarrollar(j, c)
  if (n >= 5 && n <= 18 && atras.length)
    res.push({
      tipo: 'sin-desarrollar', peso: Math.min(6, 1 + atras.length + (n > 10 ? 1 : 0)), casillas: atras.map((x) => x.s),
      texto: `${atras.length > 1 ? 'Siguen' : 'Sigue'} sin salir ${enumerar(atras.map(pieza))}.`,
    })
  const pasivo = (x: Ficha, max: number) => { const m = movilidad(j, x); return m !== null && m <= max }
  for (const x of mias) {
    if (atras.some((y) => y.s === x.s)) continue
    if (x.t === 'b') {
      const tono = (s: string) => (col(s) + fila(s)) % 2
      const tapan = mias.filter((p) => p.t === 'p' && 'cdef'.includes(p.s[0]) && tono(p.s) === tono(x.s) && j.get(casilla(col(p.s), fila(p.s) + (c === 'w' ? 1 : -1))!))
      if (tapan.length >= 2 && pasivo(x, 3))
        res.push({ tipo: 'alfil-malo', peso: 4, casillas: [x.s, ...tapan.map((p) => p.s)], texto: `${mayus(pieza(x))} choca con sus propios peones de ${enumerar(tapan.map((p) => p.s))}, que están bloqueados en casillas de su color.` })
    }
    if (x.t === 'n' && 'ah'.includes(x.s[0]) && pasivo(x, 2))
      res.push({ tipo: 'caballo-borde', peso: 3, casillas: [x.s], texto: `${mayus(pieza(x))} está en el borde y tiene pocas casillas.` })
    if (x.t === 'r' && columnas(j, c).abiertas.includes(x.s[0]) && !esFinal(j))
      res.push({ tipo: 'torre-columna', peso: 2, casillas: [x.s], texto: `${mayus(pieza(x))} ocupa la columna ${x.s[0]}, que está abierta.` })
  }
  return res
}

/** Rasgos de los dos lados, de más a menos importantes. */
export function rasgos(fen: string, yo: Color): Rasgo[] {
  const j = new Chess(fen)
  return ([['mio', yo, 'Tu'], ['suyo', contrario(yo), 'Su']] as const)
    .flatMap(([lado, c, tu]) => [...delRey(j, c, tu), ...deLosPeones(j, c, tu), ...deLasPiezas(j, c, tu)].map((r) => ({ ...r, lado })))
    .sort((a, b) => b.peso - a.peso)
}

/** Qué conviene buscar en la posición. Da la dirección, no la jugada. */
export function plan(fen: string, yo: Color): Idea[] {
  const j = new Chess(fen), r = rasgos(fen, yo), res: Idea[] = [], otro = contrario(yo)
  const mio = (t: Rasgo['tipo']) => r.find((x) => x.lado === 'mio' && x.tipo === t)
  const suyo = (t: Rasgo['tipo']) => r.find((x) => x.lado === 'suyo' && x.tipo === t)
  const poner = (texto: string, casillas: string[] = []) => void res.push({ texto, casillas })
  const dif = materialDe(j, yo) - materialDe(j, otro), final = esFinal(j)
  const de = (x: Idea) => { const s = x.casillas[0]; return `${NOMBRE[j.get(s as Square)!.type]} de ${s}` }

  const colgada = mio('atacada')
  if (j.isCheck()) poner('Responde al jaque: compara capturar, cubrir y mover el rey.')
  else if (colgada && j.turn() === yo) poner(`Resuelve primero lo urgente: tu ${de(colgada)} está atacad${o(j.get(colgada.casillas[0] as Square)!.type)}.`, colgada.casillas)
  if (mio('pasillo')) poner('Da una salida a tu rey moviendo un peón de su escudo, o deja una torre en la primera fila.', mio('pasillo')!.casillas)
  const atras = mio('sin-desarrollar')
  const porSalir = sinDesarrollar(j, yo)
  if (porSalir.length >= 3 && j.moveNumber() <= 8) {
    const centro = (yo === 'w' ? ['e4', 'd4'] : ['e5', 'd5']).filter((s) => j.get(s as Square)?.type !== 'p')
    if (centro.length === 2) poner('Ocupa el centro con un peón: abre paso a tus alfiles y a tu dama.', centro)
    poner('Saca caballos y alfiles antes de mover dos veces la misma pieza.', porSalir.map((x) => x.s))
    if (puedeEnrocar(j, yo)) poner('Después, pon a salvo tu rey con el enroque.')
  } else if (atras && j.moveNumber() <= 14)
    poner(`Termina de desarrollar: ${enumerar(atras.casillas.map((s) => `${NOMBRE[j.get(s as Square)!.type]} de ${s}`))}.${puedeEnrocar(j, yo) ? ' Después, enroca.' : ''}`, atras.casillas)
  else if (puedeEnrocar(j, yo) && !final) poner('Pon a salvo tu rey con el enroque.', mio('rey-centro')?.casillas ?? [])
  if (dif >= 3) poner('Tienes más material: cambia piezas, conserva los peones y evita complicaciones.')
  else if (dif <= -3) poner('Tienes menos material: evita los cambios y busca amenazas que le compliquen la vida al rival.')
  const pasado = mio('pasado')
  if (pasado) poner(final ? `Avanza tu peón pasado de ${pasado.casillas[0]} con el apoyo de tus piezas.` : `Apoya tu peón pasado de ${pasado.casillas[0]}: gana fuerza con cada cambio de piezas.`, pasado.casillas)
  const suPasado = suyo('pasado')
  if (suPasado) poner(`Bloquea su peón pasado de ${suPasado.casillas[0]} poniendo una pieza delante.`, suPasado.casillas)
  const rey = suyo('rey-columna') ?? suyo('rey-centro') ?? suyo('rey-atacado') ?? suyo('rey-escudo')
  if (rey && !final) poner('Su rey está expuesto: acerca piezas y abre líneas hacia él antes de cambiar damas.', rey.casillas)
  if (final) {
    const k = fichas(j).find((x) => x.t === 'k' && x.c === yo)!
    if (avance(k.s, yo) <= 2) poner('En el final el rey también ataca: llévalo hacia el centro.', [k.s])
  }
  const debil = suyo('aislado') ?? suyo('retrasado')
  if (debil) poner(`Ataca su peón de ${debil.casillas[0]}: ${debil.tipo === 'retrasado' ? 'está fijo y cuesta defenderlo' : 'ningún otro peón puede defenderlo'}.`, debil.casillas)
  const clavada = suyo('clavada')
  if (clavada) poner(`Aumenta la presión sobre su ${de(clavada)}, que está clavad${o(j.get(clavada.casillas[0] as Square)!.type)}.`, clavada.casillas)
  const cols = columnas(j, yo)
  const torres = fichas(j).filter((x) => x.t === 'r' && x.c === yo)
  if (torres.length && cols.abiertas.length && !torres.some((t) => cols.abiertas.includes(t.s[0])))
    poner(`Lleva una torre a la columna ${cols.abiertas[0]}, que está abierta.`, torres.map((t) => t.s))
  const mala = mio('alfil-malo') ?? mio('caballo-borde')
  if (mala) poner(`Mejora tu ${de(mala)}: es tu pieza menos activa.`, mala.casillas)
  if (!res.length) {
    const peor = fichas(j).filter((x) => x.c === yo && 'nbrq'.includes(x.t)).map((x) => ({ x, m: movilidad(j, x) ?? 99 })).sort((a, b) => a.m - b.m)[0]
    if (peor && peor.m <= 4) poner(`No hay nada urgente. Busca una casilla mejor para tu ${NOMBRE[peor.x.t]} de ${peor.x.s}, que tiene poco juego.`, [peor.x.s])
    else poner('No hay nada urgente. Mira qué quiere hacer el rival y mejora tu pieza menos activa.')
  }
  return res.slice(0, 3)
}
