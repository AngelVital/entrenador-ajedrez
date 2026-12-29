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
  cerrar(): void
}

export interface Limites {
  nodos: number
  lineas?: number
}

/** Tope de tiempo por análisis, para que un teléfono lento no deje la partida esperando. */
const MS_MAXIMO = 4000

export class Motor {
  private cola: Promise<unknown> = Promise.resolve()
  private oyente: (linea: string) => void = () => {}
  readonly listo: Promise<void>

  constructor(private transporte: Transporte) {
    transporte.alRecibir((l) => this.oyente(l))
    this.listo = this.esperar('uci', 'uciok').then(async () => {
      transporte.enviar('setoption name Hash value 16')
      await this.esperar('isready', 'readyok')
    })
    this.cola = this.listo
  }

  private esperar(comando: string, respuesta: string): Promise<void> {
    return new Promise((ok) => {
      this.oyente = (l) => {
        if (l.trim() === respuesta) ok()
      }
      this.transporte.enviar(comando)
    })
  }

  analizar(fen: string, { nodos, lineas = 1 }: Limites): Promise<Linea[]> {
    const tarea = this.cola.then(() => this.ejecutar(fen, nodos, lineas))
    this.cola = tarea.catch(() => {})
    return tarea
  }

  private ejecutar(fen: string, nodos: number, lineas: number): Promise<Linea[]> {
    return new Promise((ok) => {
      const res: Linea[] = []
      this.oyente = (l) => {
        if (l.startsWith('bestmove')) return ok(res.filter(Boolean))
        const m = /multipv (\d+) score (cp|mate) (-?\d+)( lowerbound| upperbound)?.* pv (.+)$/.exec(l)
        if (!m || m[4]) return
        const n = Number(m[3])
        const mate = m[2] === 'mate' ? n : null
        res[Number(m[1]) - 1] = {
          cp: mate === null ? n : mate > 0 ? 10000 : -10000,
          mate,
          pv: m[5].trim().split(/\s+/),
        }
      }
      this.transporte.enviar(`setoption name MultiPV value ${lineas}`)
      this.transporte.enviar(`position fen ${fen}`)
      this.transporte.enviar(`go nodes ${nodos} movetime ${MS_MAXIMO}`)
    })
  }

  cerrar() {
    this.transporte.cerrar()
  }
}

export function motorDelNavegador(alFallar: () => void): Motor {
  const w = new Worker(`${import.meta.env.BASE_URL}motor/stockfish-19-lite-single.js`)
  w.onerror = alFallar
  return new Motor({
    enviar: (c) => w.postMessage(c),
    alRecibir: (f) => {
      w.onmessage = (e) => f(String(e.data))
    },
    cerrar: () => w.terminate(),
  })
}
