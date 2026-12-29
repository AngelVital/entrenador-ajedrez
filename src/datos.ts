/**
 * Única puerta a los datos. Las pantallas no conocen IndexedDB, para poder sincronizar con Supabase
 * en la segunda entrega. Cada registro lleva identificador único, usuario y fechas en UTC.
 */
import { openDB, type DBSchema, type IDBPDatabase, type IDBPObjectStore } from 'idb'
import { analisisCompleto, type PosicionAnalizada } from './nucleo/analisis'
import type { PartidaReal } from './nucleo/importar'
import { partidaNueva, type DatosPartida } from './nucleo/partida'
import { programar, type Repaso } from './nucleo/repaso'
import { ERROR_GRAVE } from './nucleo/evaluacion'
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
  apertura?: string
  desde?: number
}
/** Partida importada. Comparte tabla con las del maestro y se distingue por `tipo`. */
export interface FilaReal extends Registro, Omit<PartidaReal, 'id' | 'fecha'> {
  tipo: 'real'
  fecha_partida: string
  /** Si ya se analizó entera. */
  analizada: boolean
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
  modo: 'libre' | 'aperturas' | 'repaso'
  apertura: string
  /** Usuario de Chess.com. No sale del dispositivo salvo para pedir las partidas. */
  usuario: string | null
}
interface FilaAjustes extends Registro, Ajustes {}

/** Lleva el mismo identificador que su posición. */
interface FilaRepaso extends Registro, Repaso {
  posicion_id: string
}

interface Esquema extends DBSchema {
  partidas: { key: string; value: FilaPartida | FilaReal; indexes: { updated_at: string } }
  analisis: { key: string; value: FilaAnalisis }
  posiciones: { key: string; value: FilaPosicion; indexes: { partida_id: string } }
  repasos: { key: string; value: FilaRepaso }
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
  modo: 'libre', apertura: 'italiana', usuario: null,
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
  const { id: _i, user_id: _u, created_at: _c, updated_at: _m, ...ajustes } = await filaAjustes()
  return ajustes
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
  if (d.resultado) await guardarPosiciones(t.objectStore('posiciones'), id, revisiones, comun)
  await t.done
}

type Posiciones = IDBPObjectStore<Esquema, ('partidas' | 'analisis' | 'posiciones')[], 'posiciones', 'readwrite'>

/** Los errores graves y los fallos en la apertura pasan al repaso, una vez por posición. */
async function guardarPosiciones(tabla: Posiciones, partida_id: string, revisiones: Revision[], comun: Omit<Registro, 'id'>) {
  const vistas = new Set((await tabla.index('partida_id').getAll(partida_id)).map((p) => p.fen))
  for (const r of revisiones) {
    if ((r.perdida < ERROR_GRAVE && r.motivo?.tipo !== 'apertura') || !r.mejor.length || vistas.has(r.fen)) continue
    vistas.add(r.fen)
    void tabla.put({
      ...comun, created_at: ahora(), id: crypto.randomUUID(), partida_id,
      fen: r.fen, jugada: r.uci, mejor: r.mejor[0], perdida: r.perdida,
    })
  }
}

export async function leerPartidas(): Promise<PartidaGuardada[]> {
  const db = await base()
  const [partidas, analisis] = await Promise.all([db.getAll('partidas'), db.getAll('analisis')])
  const porId = new Map(analisis.map((a) => [a.partida_id, a]))
  return partidas.filter((p) => p.tipo === 'maestro').sort((a, b) => b.created_at.localeCompare(a.created_at)).map((p) => ({
    id: p.id,
    fecha: p.created_at,
    datos: {
      color: p.color, nivel: p.nivel, comentarios: p.comentarios, pausas: p.pausas ?? true, jugadas: p.jugadas,
      apertura: p.apertura, desde: p.desde, pistas: p.pistas, resultado: p.resultado, revisiones: porId.get(p.id)?.revisiones ?? [], analisis: porId.get(p.id)?.posiciones,
    },
  }))
}

export interface RealGuardada {
  id: string
  fecha: string
  rival: string
  puntos: PartidaReal['puntos']
  analizada: boolean
  /** Con la forma de una partida del maestro, para verla en la misma pantalla de análisis. */
  datos: DatosPartida
}

export async function guardarReales(partidas: PartidaReal[]) {
  const { user_id } = await filaAjustes()
  const t = (await base()).transaction('partidas', 'readwrite')
  for (const { id, fecha, ...p } of partidas) {
    if (await t.store.get(id)) continue
    void t.store.put({ ...p, id, user_id, created_at: ahora(), updated_at: ahora(), tipo: 'real', fecha_partida: fecha, analizada: false })
  }
  await t.done
}

/** De la más reciente a la más antigua. */
export async function leerReales(): Promise<RealGuardada[]> {
  const db = await base()
  const [partidas, analisis] = await Promise.all([db.getAll('partidas'), db.getAll('analisis')])
  const porId = new Map(analisis.map((a) => [a.partida_id, a]))
  return partidas
    .filter((p) => p.tipo === 'real')
    .sort((a, b) => b.fecha_partida.localeCompare(a.fecha_partida))
    .map((p) => ({
      id: p.id, fecha: p.fecha_partida, rival: p.rival, puntos: p.puntos, analizada: p.analizada,
      datos: {
        ...partidaNueva(p.color, NIVEL_INICIAL, false, true, { jugadas: p.jugadas }),
        revisiones: porId.get(p.id)?.revisiones ?? [], analisis: porId.get(p.id)?.posiciones,
      },
    }))
}

export async function guardarAnalisisReal(id: string, d: DatosPartida) {
  const { user_id } = await filaAjustes()
  const t = (await base()).transaction(['partidas', 'analisis', 'posiciones'], 'readwrite')
  const fila = await t.objectStore('partidas').get(id)
  if (fila?.tipo === 'real') {
    const comun = { user_id, created_at: ahora(), updated_at: ahora() }
    // Dos pantallas pueden analizar la misma partida: nunca se cambia un análisis por otro más corto.
    const previo = await t.objectStore('analisis').get(id)
    if ((previo?.posiciones?.length ?? 0) <= (d.analisis?.length ?? 0)) {
      const analizada = analisisCompleto(d)
      void t.objectStore('partidas').put({ ...fila, analizada, updated_at: ahora() })
      void t.objectStore('analisis').put({ ...comun, id, partida_id: id, revisiones: d.revisiones, posiciones: d.analisis })
      if (analizada) await guardarPosiciones(t.objectStore('posiciones'), id, d.revisiones, comun)
    }
  }
  await t.done
}

export interface PosicionGuardada {
  id: string
  fecha: string
  fen: string
  jugada: string
  perdida: number
  /** Nombre del rival, o null si es del modo maestro. */
  rival: string | null
  color: 'w' | 'b'
  jugadas: string[]
  repaso: Repaso | null
}

export async function leerPosiciones(): Promise<PosicionGuardada[]> {
  const db = await base()
  const [posiciones, partidas, repasos] = await Promise.all([db.getAll('posiciones'), db.getAll('partidas'), db.getAll('repasos')])
  const porPartida = new Map(partidas.map((p) => [p.id, p]))
  const porPosicion = new Map(repasos.map((r) => [r.posicion_id, r]))
  return posiciones.flatMap((p) => {
    const partida = porPartida.get(p.partida_id)
    if (!partida) return []
    const real = partida.tipo === 'real'
    return [{
      id: p.id, fen: p.fen, jugada: p.jugada, perdida: p.perdida, color: partida.color, jugadas: partida.jugadas,
      fecha: real ? partida.fecha_partida : partida.created_at, rival: real ? partida.rival : null,
      repaso: porPosicion.get(p.id) ?? null,
    }]
  })
}

export async function guardarRepaso(posicion_id: string, acierto: boolean) {
  const { user_id } = await filaAjustes()
  const t = (await base()).transaction('repasos', 'readwrite')
  const previo = await t.store.get(posicion_id)
  void t.store.put({
    id: posicion_id, posicion_id, user_id, created_at: previo?.created_at ?? ahora(), updated_at: ahora(),
    ...programar(previo ?? null, acierto),
  })
  await t.done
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
