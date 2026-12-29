import { describe, expect, it } from 'vitest'
import { Motor, type Transporte } from '../src/nucleo/motor'
import { Partida, partidaNueva } from '../src/nucleo/partida'

const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** Stockfish de mentira. `calla` decide qué comandos deja sin respuesta. */
function falso(calla: (c: string) => boolean = () => false, error?: string) {
  const t = { cerrado: false }
  const abrir = (): Transporte => {
    let decir: (l: string) => void = () => {}
    return {
      enviar: (c) => {
        if (calla(c)) return
        const r = c === 'uci' ? ['uciok'] : c === 'isready' ? ['readyok']
          : c.startsWith('go') ? ['info depth 1 multipv 1 score cp 20 nodes 30000 nps 500000 pv e2e4', 'bestmove e2e4'] : []
        queueMicrotask(() => r.forEach((l) => decir(l)))
      },
      alRecibir: (f) => { decir = f },
      alFallar: (f) => { if (error) setTimeout(() => f(error), 5) },
      cerrar: () => { t.cerrado = true },
    }
  }
  return Object.assign(t, { abrir })
}
const callado = () => falso(() => true)

describe('motor', () => {
  it('si el primer arranque no responde, usa el siguiente', async () => {
    const a = callado(), b = falso()
    const m = new Motor([{ nombre: 'a', abrir: a.abrir, espera: 20 }, { nombre: 'b', abrir: b.abrir, espera: 20 }])
    expect((await m.analizar(FEN, { nodos: 1 }))[0].pv).toEqual(['e2e4'])
    expect(a.cerrado).toBe(true)
    expect(m.leer()).toMatchObject({ fase: 'listo', nombre: 'b', velocidad: 500000, problema: 'a: sin respuesta en 0 s' })
  })

  it('un error del worker pasa al siguiente sin agotar la espera', async () => {
    const m = new Motor([
      { nombre: 'a', abrir: falso(() => true, 'Out of memory').abrir, espera: 60_000 },
      { nombre: 'b', abrir: falso().abrir, espera: 20 },
    ])
    await m.analizar(FEN, { nodos: 1 })
    expect(m.leer().problema).toContain('Out of memory')
  })

  it('si se cuelga en un análisis, lo rechaza y abre otro Stockfish', async () => {
    let veces = 0
    const m = new Motor([{ nombre: 'a', abrir: falso((c) => c.startsWith('go') && ++veces === 1).abrir, espera: 20 }], 20)
    await expect(m.analizar(FEN, { nodos: 1, ms: 10 })).rejects.toThrow()
    expect(await m.analizar(FEN, { nodos: 1, ms: 10 })).toHaveLength(1)
  })

  it('si nada arranca, falla y el siguiente análisis lo vuelve a intentar', async () => {
    let calla = true
    const m = new Motor([{ nombre: 'a', abrir: falso(() => calla).abrir, espera: 20 }])
    await expect(m.analizar(FEN, { nodos: 1 })).rejects.toThrow('no pudo arrancar')
    expect(m.leer().fase).toBe('fallo')
    calla = false
    expect(await m.analizar(FEN, { nodos: 1 })).toHaveLength(1)
  })
})

describe('partida sin Stockfish', () => {
  it('la jugada pasa sin revisar y el rival responde del libro', async () => {
    const m = new Motor([{ nombre: 'a', abrir: callado().abrir, espera: 20 }])
    const p = new Partida(m, partidaNueva('w', 950, false), { azar: () => 0.1, pausaRival: 0 })
    p.empezar()
    await p.jugar('e2e4')
    expect(p.leer().fase).toBe('pensando')
    expect(p.leer().datos.jugadas).toHaveLength(2)
    expect(p.leer().comentarioTuyo).toBe('Esta jugada pasó sin revisión.')
  })

  it('se puede seguir sin esperar la revisión, y la jugada cuenta una sola vez', async () => {
    const m = new Motor([{ nombre: 'a', abrir: callado().abrir, espera: 60 }])
    const p = new Partida(m, partidaNueva('w', 950, false), { azar: () => 0.1, pausaRival: 0 })
    p.empezar()
    const jugada = p.jugar('e2e4')
    await p.saltarRevision()
    await jugada
    expect(p.leer().fase).toBe('pensando')
    expect(p.leer().datos.jugadas).toHaveLength(2)
  })

  it('si el rival no puede jugar, reintentar continúa la partida', async () => {
    let calla = true
    const m = new Motor([{ nombre: 'a', abrir: falso((c) => calla && c !== 'x').abrir, espera: 20 }])
    const p = new Partida(m, { ...partidaNueva('b', 950, false), jugadas: ['a2a3', 'h7h6', 'h2h3', 'a7a6'] }, { pausaRival: 0 })
    p.empezar()
    while (p.leer().fase !== 'fallo') await new Promise((r) => setTimeout(r, 10))
    calla = false
    p.reintentar()
    while (p.leer().fase !== 'pensando') await new Promise((r) => setTimeout(r, 10))
    expect(p.leer().datos.jugadas).toHaveLength(5)
  })
})
