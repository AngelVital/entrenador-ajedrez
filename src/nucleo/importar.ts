import { Chess, type Color } from 'chess.js'

/** Partida jugada fuera de la aplicación. */
export interface PartidaReal {
  id: string
  color: Color
  rival: string
  fecha: string
  /** Control de tiempo tal como lo da Chess.com, por ejemplo «300» o «180+2». */
  ritmo: string
  puntos: 0 | 0.5 | 1
  jugadas: string[]
}

export class ErrorAlImportar extends Error {}

const etiqueta = (pgn: string, nombre: string) => new RegExp(`^\\[${nombre} "([^"]*)"\\]`, 'm').exec(pgn)?.[1]

/** Las partidas de menos de tres minutos enseñan poco sobre cómo piensas. */
const rapida = (ritmo: string) => /^\d+/.test(ritmo) && !ritmo.includes('/') && parseInt(ritmo) < 180

function identificar(pgn: string) {
  const enlace = etiqueta(pgn, 'Link')
  if (enlace) return `chesscom-${enlace.split('/').at(-1)}`
  return `pgn-${['UTCDate', 'Date', 'UTCTime', 'White', 'Black'].map((e) => etiqueta(pgn, e) ?? '').join('-')}`
}

/** El nombre que aparece en más partidas del archivo: es de quien lo descargó. */
function dueño(pgns: string[]): string {
  const veces = new Map<string, number>()
  for (const p of pgns) for (const l of ['White', 'Black']) {
    const n = etiqueta(p, l)?.toLowerCase()
    if (n) veces.set(n, (veces.get(n) ?? 0) + 1)
  }
  return [...veces].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
}

/** Las `maximo` partidas más recientes que aún no se conocen. */
export function leerPgn(texto: string, usuario: string | null, conocidas: Set<string>, maximo: number): PartidaReal[] {
  const pgns = texto.split(/\n(?=\[Event )/).filter((p) => p.trimStart().startsWith('[Event '))
  const yo = (usuario || dueño(pgns)).toLowerCase()
  const cuando = (p: string) => `${etiqueta(p, 'UTCDate') ?? etiqueta(p, 'Date') ?? ''} ${etiqueta(p, 'UTCTime') ?? ''}`
  const candidatas = pgns
    .filter((p) => !etiqueta(p, 'FEN') && !etiqueta(p, 'Variant') && !rapida(etiqueta(p, 'TimeControl') ?? ''))
    .map((p) => ({ p, cuando: cuando(p), id: identificar(p) }))
    .filter((x) => !conocidas.has(x.id))
    .sort((a, b) => b.cuando.localeCompare(a.cuando))
  const listas: PartidaReal[] = []
  for (const { p, cuando, id } of candidatas) {
    if (listas.length >= maximo) break
    const blancas = etiqueta(p, 'White') ?? '', negras = etiqueta(p, 'Black') ?? ''
    const color: Color | null = blancas.toLowerCase() === yo ? 'w' : negras.toLowerCase() === yo ? 'b' : null
    if (!color) continue
    const juego = new Chess()
    try { juego.loadPgn(p) } catch { continue }
    const jugadas = juego.history({ verbose: true }).map((m) => m.lan)
    if (jugadas.length < 10) continue
    const r = etiqueta(p, 'Result')
    const [dia, hora] = cuando.split(' ')
    const fecha = new Date(`${dia.replaceAll('.', '-')}T${hora || '12:00:00'}Z`)
    listas.push({
      id, color, jugadas, rival: color === 'w' ? negras : blancas, ritmo: etiqueta(p, 'TimeControl') ?? '',
      fecha: (isNaN(+fecha) ? new Date(0) : fecha).toISOString(),
      puntos: r === '1/2-1/2' ? 0.5 : (r === '1-0') === (color === 'w') ? 1 : 0,
    })
  }
  return listas
}

async function pedir(url: string): Promise<any> {
  let r: Response
  try {
    r = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  } catch {
    throw new ErrorAlImportar('No se pudo conectar con Chess.com. Revisa tu conexión o importa un archivo PGN.')
  }
  if (r.status === 404) throw new ErrorAlImportar('Chess.com no encuentra ese usuario.')
  if (!r.ok) throw new ErrorAlImportar(`Chess.com no permitió la descarga (error ${r.status}). Prueba más tarde o importa un archivo PGN.`)
  return r.json()
}

/** Baja partidas del mes más reciente hacia atrás, hasta juntar `maximo` nuevas. */
export async function traerDeChessCom(usuario: string, conocidas: Set<string>, maximo: number): Promise<PartidaReal[]> {
  const { archives } = await pedir(`https://api.chess.com/pub/player/${encodeURIComponent(usuario.trim().toLowerCase())}/games/archives`)
  const nuevas: PartidaReal[] = []
  // Se limita a un año para no recorrer historiales largos en los que ya se tiene todo.
  for (const mes of (archives as string[]).slice(-12).reverse()) {
    const { games } = await pedir(mes)
    const pgn = (games as { rules: string; pgn?: string }[]).filter((g) => g.rules === 'chess' && g.pgn).map((g) => g.pgn).join('\n')
    nuevas.push(...leerPgn(pgn, usuario.trim(), conocidas, maximo - nuevas.length))
    if (nuevas.length >= maximo) break
  }
  return nuevas
}
