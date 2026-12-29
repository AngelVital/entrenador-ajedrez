/** Conversación con Stockfish por UCI. Atiende un análisis a la vez, en orden de llegada. */

export interface Linea {
  /** Centipeones desde el punto de vista de quien mueve. Un mate vale ±10000. */
  cp: number
  /** Jugadas hasta el mate: positivo si lo da quien mueve, negativo si lo recibe. */
  mate: number | null
  pv: string[]
}

export interface Transporte {
  enviar(comando: string): void
  alRecibir(oyente: (linea: string) => void): void
  alFallar(oyente: (motivo: string) => void): void
  cerrar(): void
}

export interface Limites {
  nodos: number
  lineas?: number
  /** Tope de tiempo. Un teléfono lento calcula menos, pero no deja esperando. */
  ms?: number
}

/** Una forma de arrancar Stockfish y cuánto se espera a que responda. */
export interface Arranque {
  nombre: string
  abrir: () => Transporte
  espera: number
}

export interface Estado {
  fase: 'arrancando' | 'listo' | 'fallo'
  /** Cuál de los arranques se está usando. */
  nombre: string
  /** Lo que tardó en arrancar, en milisegundos. */
  arranque: number | null
  /** Posiciones por segundo del último análisis largo. */
  velocidad: number | null
  /** Último problema, para poder diagnosticarlo desde el teléfono. */
  problema: string | null
}

const MS_MAXIMO = 4000

export class Motor {
  private cola: Promise<unknown> = Promise.resolve()
  private transporte: Transporte | null = null
  private abriendo: Promise<Transporte> | null = null
  private oyente: (linea: string) => void = () => {}
  private alCaer: (e: Error) => void = () => {}
  private oyentes = new Set<() => void>()
  private estado: Estado = { fase: 'arrancando', nombre: '', arranque: null, velocidad: null, problema: null }

  /** `margen` es lo que se espera, pasado el tope de tiempo, antes de dar a Stockfish por colgado. */
  constructor(private arranques: Arranque[], private margen = 3000) {
    this.abrir().catch(() => {})
  }

  suscribir = (f: () => void) => {
    this.oyentes.add(f)
    return () => void this.oyentes.delete(f)
  }
  leer = () => this.estado

  private poner(cambio: Partial<Estado>) {
    this.estado = { ...this.estado, ...cambio }
    this.oyentes.forEach((f) => f())
  }

  /** Devuelve el Stockfish abierto o prueba los arranques en orden hasta que uno responda. */
  private abrir(): Promise<Transporte> {
    return (this.abriendo ??= this.probar().catch((e) => {
      this.abriendo = null
      throw e
    }))
  }

  private async probar(): Promise<Transporte> {
    for (const { nombre, abrir, espera } of this.arranques) {
      const inicio = Date.now()
      this.poner({ fase: 'arrancando', nombre })
      try {
        const t = (this.transporte = abrir())
        t.alRecibir((l) => { if (this.transporte === t) this.oyente(l) })
        t.alFallar((motivo) => { if (this.transporte === t) this.soltar(motivo) })
        await this.pedir(['uci'], (l) => l.trim() === 'uciok', espera)
        await this.pedir(['setoption name Hash value 16', 'isready'], (l) => l.trim() === 'readyok', espera)
        this.poner({ fase: 'listo', arranque: Date.now() - inicio })
        return t
      } catch (e) {
        this.soltar(`${nombre}: ${(e as Error).message}`)
      }
    }
    this.poner({ fase: 'fallo' })
    throw new Error('Stockfish no pudo arrancar')
  }

  /** Descarta el Stockfish actual. El siguiente análisis abre otro. */
  private soltar(problema: string) {
    const t = this.transporte
    this.transporte = null
    // Durante un arranque, `probar` sigue a cargo de la promesa.
    if (this.estado.fase === 'listo') this.abriendo = null
    this.poner({ problema })
    t?.cerrar()
    this.alCaer(new Error(problema))
  }

  /** Envía comandos y espera la línea que los termina. Nunca espera más de `ms`. */
  private pedir(comandos: string[], fin: (linea: string) => boolean, ms: number): Promise<void> {
    return new Promise<void>((ok, mal) => {
      const reloj = setTimeout(() => mal(new Error(`sin respuesta en ${Math.round(ms / 1000)} s`)), ms)
      this.alCaer = (e) => { clearTimeout(reloj); mal(e) }
      this.oyente = (l) => { if (fin(l)) { clearTimeout(reloj); ok() } }
      for (const c of comandos) this.transporte?.enviar(c)
    }).finally(() => { this.oyente = () => {}; this.alCaer = () => {} })
  }

  analizar(fen: string, { nodos, lineas = 1, ms = MS_MAXIMO }: Limites): Promise<Linea[]> {
    const tarea = this.cola.then(() => this.ejecutar(fen, nodos, lineas, ms))
    this.cola = tarea.catch(() => {})
    return tarea
  }

  private async ejecutar(fen: string, nodos: number, lineas: number, ms: number): Promise<Linea[]> {
    const t = await this.abrir()
    const res: Linea[] = []
    let velocidad: number | null = null
    const leer = (l: string) => {
      if (l.startsWith('bestmove')) return true
      const m = /multipv (\d+) score (cp|mate) (-?\d+)( lowerbound| upperbound)?.* pv (.+)$/.exec(l)
      if (!m || m[4]) return false
      const v = / nodes (\d+) nps (\d+)/.exec(l)
      if (v && Number(v[1]) > 20_000) velocidad = Number(v[2])
      const n = Number(m[3])
      const mate = m[2] === 'mate' ? n : null
      res[Number(m[1]) - 1] = {
        cp: mate === null ? n : mate > 0 ? 10000 : -10000,
        mate,
        pv: m[5].trim().split(/\s+/),
      }
      return false
    }
    try {
      await this.pedir(
        [`setoption name MultiPV value ${lineas}`, `position fen ${fen}`, `go nodes ${nodos} movetime ${ms}`],
        leer, ms + this.margen,
      )
    } catch (e) {
      if (this.transporte === t) this.soltar(`análisis: ${(e as Error).message}`)
      throw e
    }
    if (velocidad) this.poner({ velocidad })
    return res.filter(Boolean)
  }

  cerrar() {
    this.transporte?.cerrar()
  }
}

function enWorker(archivo: string): Transporte {
  const w = new Worker(`${import.meta.env.BASE_URL}motor/${archivo}`)
  let recibir: (linea: string) => void = () => {}
  let fallar: (motivo: string) => void = () => {}
  w.onmessage = (e) => {
    const l = String(e.data)
    // Lo añade scripts/copiar-motor.mjs.
    if (l.startsWith('fallo: ')) fallar(l.slice(7))
    else recibir(l)
  }
  w.onerror = (e) => { e.preventDefault(); fallar(e.message || 'error al cargar') }
  return {
    enviar: (c) => w.postMessage(c),
    alRecibir: (f) => { recibir = f },
    alFallar: (f) => { fallar = f },
    cerrar: () => w.terminate(),
  }
}

export const motorDelNavegador = () =>
  new Motor([
    { nombre: 'normal', abrir: () => enWorker('stockfish-19-lite-single.js'), espera: 12_000 },
    // Sin WebAssembly. Es más lento, pero arranca donde el otro no puede.
    { nombre: 'compatible', abrir: () => enWorker('stockfish-19-asm.js'), espera: 25_000 },
  ])
