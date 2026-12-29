/**
 * Descarga archivos en trozos que se guardan según llegan. Si la conexión se corta o el usuario
 * cierra la app, la siguiente vez solo se piden los que faltan.
 */
export interface Archivo {
  id: string
  trozos: { nombre: string; bytes: number }[]
}

export interface Almacen {
  leer(nombre: string): Promise<ArrayBuffer | null>
  guardar(nombre: string, datos: ArrayBuffer): Promise<void>
}

export interface Opciones {
  pedir: (nombre: string, corte: AbortSignal) => Promise<ArrayBuffer>
  almacen: Almacen | null
  /** Bytes que ya se tienen y total. */
  alAvanzar?: (hechos: number, total: number) => void
  /** Tiempo máximo por trozo. Crece con cada fallo seguido, por si la conexión es muy lenta. */
  espera?: number
  /** Fallos seguidos, sin que llegue ningún trozo, antes de rendirse. */
  intentos?: number
  pausa?: number
  aLaVez?: number
}

export class ErrorDeDescarga extends Error {}

export interface Resultado {
  archivos: Uint8Array<ArrayBuffer>[]
  /** Si todo quedó guardado para usarlo sin conexión. */
  guardado: boolean
}

export async function descargar(archivos: Archivo[], o: Opciones): Promise<Resultado> {
  const { espera = 15_000, intentos = 6, pausa = 1000, aLaVez = 3 } = o
  const trozos = archivos.flatMap((a) => a.trozos)
  const total = trozos.reduce((n, t) => n + t.bytes, 0)
  const datos = new Map<string, ArrayBuffer>()
  let hechos = 0, guardado = o.almacen !== null
  const recibir = (t: Archivo['trozos'][number], d: ArrayBuffer) => {
    datos.set(t.nombre, d)
    hechos += t.bytes
    o.alAvanzar?.(hechos, total)
  }

  await Promise.all(trozos.map(async (t) => {
    const d = await o.almacen?.leer(t.nombre).catch(() => null)
    if (d?.byteLength === t.bytes) recibir(t, d)
  }))

  const faltan = trozos.filter((t) => !datos.has(t.nombre))
  let fallos = 0, rendido: ErrorDeDescarga | null = null
  const bajar = async () => {
    for (let t = faltan.shift(); t; t = faltan.shift()) {
      while (!rendido) {
        try {
          const d = await conLimite((s) => o.pedir(t!.nombre, s), espera * (1 + fallos))
          if (d.byteLength !== t.bytes) throw new Error(`llegaron ${d.byteLength} bytes de ${t.bytes}`)
          fallos = 0
          recibir(t, d)
          // Sin espacio se puede jugar igual, pero no quedará para usarlo sin conexión.
          await o.almacen?.guardar(t.nombre, d).catch(() => { guardado = false })
          break
        } catch (e) {
          if (++fallos >= intentos)
            rendido ??= new ErrorDeDescarga(`llegaron ${datos.size} de ${trozos.length} partes; ${(e as Error).message}`)
          else await new Promise((ok) => setTimeout(ok, pausa * fallos))
        }
      }
      if (rendido) throw rendido
    }
  }
  await Promise.all(Array.from({ length: aLaVez }, bajar))

  return {
    guardado,
    archivos: archivos.map((a) => {
      const junto = new Uint8Array(a.trozos.reduce((n, t) => n + t.bytes, 0))
      let i = 0
      for (const t of a.trozos) {
        junto.set(new Uint8Array(datos.get(t.nombre)!), i)
        i += t.bytes
      }
      return junto
    }),
  }
}

/** Corta la petición y además deja de esperarla, por si el navegador ignora el corte. */
function conLimite<T>(f: (s: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const c = new AbortController()
  return new Promise<T>((ok, mal) => {
    const reloj = setTimeout(() => { mal(new Error(`sin respuesta en ${Math.round(ms / 1000)} s`)); c.abort() }, ms)
    f(c.signal).then(ok, mal).finally(() => clearTimeout(reloj))
  })
}
