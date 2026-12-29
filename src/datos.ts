/**
 * Única puerta a los datos. Las pantallas no conocen IndexedDB, para poder sincronizar con Supabase
 * en la segunda entrega. Cada registro lleva identificador único, usuario y fechas en UTC.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { PosicionAnalizada } from './nucleo/analisis'
import type { DatosPartida } from './nucleo/partida'
import { NIVEL_INICIAL } from './nucleo/rival'

interface Registro {
  id: string
  user_id: string
  created_at: string
  updated_at: string
}
type Revision = DatosPartida['revisiones'][number]

export interface FilaPartida extends Registro {
  tipo: 'maestro'
  color: 'w' | 'b'
  nivel: number
  comentarios: boolean
  /** Las partidas de la primera versión no lo tienen: entonces siempre había pausas. */
  pausas?: boolean
  jugadas: string[]
  pistas: number
  resultado: DatosPartida['resultado']
}
export interface FilaAnalisis extends Registro {
  partida_id: string
  revisiones: Revision[]
  posiciones?: PosicionAnalizada[]
}
/** Errores graves que alimentarán el repaso de la segunda entrega. */
export interface FilaPosicion extends Registro {
  partida_id: string
  fen: string
  jugada: string
  mejor: string
  perdida: number
}
export type Tema = 'rojo' | 'verde' | 'azul' | 'madera'
export interface Ajustes {
  tema: Tema
  nivel: number
  nivelFijo: boolean
  color: 'w' | 'b' | 'azar'
  comentarios: boolean
  pausas: boolean
  ultimaCopia: string | null
}
interface FilaAjustes extends Registro, Ajustes {}

interface Esquema extends DBSchema {
  partidas: { key: string; value: FilaPartida; indexes: { updated_at: string } }
  analisis: { key: string; value: FilaAnalisis }
  posiciones: { key: string; value: FilaPosicion; indexes: { partida_id: string } }
  repasos: { key: string; value: Registro & { posicion_id: string } }
  ajustes: { key: string; value: FilaAjustes }
}
const TABLAS = ['partidas', 'analisis', 'posiciones', 'repasos', 'ajustes'] as const

export interface PartidaGuardada {
  id: string
  fecha: string
  datos: DatosPartida
}

const INICIALES: Ajustes = {
  tema: 'rojo', nivel: NIVEL_INICIAL, nivelFijo: false, color: 'azar', comentarios: false, pausas: true, ultimaCopia: null,
}

let conexion: Promise<IDBPDatabase<Esquema>> | null = null
const base = () =>
  (conexion ??= openDB<Esquema>('entrenador-ajedrez', 1, {
    upgrade(db) {
      db.createObjectStore('partidas', { keyPath: 'id' }).createIndex('updated_at', 'updated_at')
      db.createObjectStore('analisis', { keyPath: 'id' })
      db.createObjectStore('posiciones', { keyPath: 'id' }).createIndex('partida_id', 'partida_id')
      db.createObjectStore('repasos', { keyPath: 'id' })
      db.createObjectStore('ajustes', { keyPath: 'id' })
    },
  }))

const ahora = () => new Date().toISOString()

async function filaAjustes(): Promise<FilaAjustes> {
  const db = await base()
  const [fila] = await db.getAll('ajustes')
  if (fila) return { ...INICIALES, ...fila }
  const user_id = crypto.randomUUID()
  const nueva = { ...INICIALES, id: user_id, user_id, created_at: ahora(), updated_at: ahora() }
  await db.put('ajustes', nueva)
  return nueva
}

export const leerAjustes = async (): Promise<Ajustes> => {
  const { tema, nivel, nivelFijo, color, comentarios, pausas, ultimaCopia } = await filaAjustes()
  return { tema, nivel, nivelFijo, color, comentarios, pausas, ultimaCopia }
}

export async function guardarAjustes(a: Ajustes) {
  await (await base()).put('ajustes', { ...(await filaAjustes()), ...a, updated_at: ahora() })
}

export async function guardarPartida(id: string, d: DatosPartida) {
  const { user_id } = await filaAjustes()
  const t = (await base()).transaction(['partidas', 'analisis', 'posiciones'], 'readwrite')
  const previa = await t.objectStore('partidas').get(id)
  const comun = { user_id, created_at: previa?.created_at ?? ahora(), updated_at: ahora() }
  const { revisiones, analisis, ...partida } = d
  void t.objectStore('partidas').put({ ...comun, ...partida, id, tipo: 'maestro' })
  void t.objectStore('analisis').put({ ...comun, id, partida_id: id, revisiones, posiciones: analisis })
  if (d.resultado) {
    const posiciones = t.objectStore('posiciones')
    const vistas = new Set((await posiciones.index('partida_id').getAll(id)).map((p) => p.fen))
    for (const r of revisiones) {
      if (r.perdida < 20 || vistas.has(r.fen)) continue
      vistas.add(r.fen)
      void posiciones.put({
        ...comun, created_at: ahora(), id: crypto.randomUUID(), partida_id: id,
        fen: r.fen, jugada: r.uci, mejor: r.mejor[0], perdida: r.perdida,
      })
    }
  }
  await t.done
}

export async function leerPartidas(): Promise<PartidaGuardada[]> {
  const db = await base()
  const [partidas, analisis] = await Promise.all([db.getAll('partidas'), db.getAll('analisis')])
  const porId = new Map(analisis.map((a) => [a.partida_id, a]))
  return partidas.sort((a, b) => b.created_at.localeCompare(a.created_at)).map((p) => ({
    id: p.id,
    fecha: p.created_at,
    datos: {
      color: p.color, nivel: p.nivel, comentarios: p.comentarios, pausas: p.pausas ?? true, jugadas: p.jugadas,
      pistas: p.pistas, resultado: p.resultado, revisiones: porId.get(p.id)?.revisiones ?? [], analisis: porId.get(p.id)?.posiciones,
    },
  }))
}

export async function crearCopia(): Promise<Blob> {
  const db = await base()
  const tablas = Object.fromEntries(await Promise.all(TABLAS.map(async (t) => [t, await db.getAll(t)])))
  return new Blob([JSON.stringify({ app: 'entrenador-ajedrez', version: 1, fecha: ahora(), tablas })], { type: 'application/json' })
}

/** Restaura una copia. Los registros con el mismo identificador se quedan con la versión más reciente. */
export async function restaurarCopia(archivo: Blob) {
  const copia = JSON.parse(await archivo.text())
  if (copia?.app !== 'entrenador-ajedrez' || copia.version !== 1 || !copia.tablas) throw new Error('No es una copia de esta aplicación')
  const db = await base()
  const { user_id } = await filaAjustes()
  const t = db.transaction(TABLAS, 'readwrite')
  for (const tabla of TABLAS) {
    if (tabla === 'ajustes') continue
    const almacen = t.objectStore(tabla)
    for (const fila of copia.tablas[tabla] ?? []) {
      const actual = await almacen.get(fila.id)
      if (!actual || actual.updated_at < fila.updated_at) await almacen.put({ ...fila, user_id })
    }
  }
  await t.done
}
