import { describe, expect, it } from 'vitest'
import { explicarError, explicarMas, sinSolucion } from '../src/nucleo/explicacion'
import { plan, rasgos } from '../src/nucleo/posicion'
import { adelantar, agenda, cuando, toca } from '../src/nucleo/repaso'

const tipos = (fen: string, yo: 'w' | 'b', lado: 'mio' | 'suyo') => rasgos(fen, yo).filter((r) => r.lado === lado).map((r) => `${r.tipo} ${r.casillas[0]}`)
const linea = (cp: number, pv: string) => ({ cp, pv: pv.split(' ') }) as Parameters<typeof explicarError>[2]

describe('rasgos', () => {
  it('ve una clavada contra el rey', () =>
    expect(tipos('r1bqkbnr/ppp2ppp/2np4/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 4', 'b', 'mio')).toContain('clavada c6'))
  it('ve peones aislados, doblados y pasados', () => {
    const t = tipos('4k3/5pp1/8/8/P7/2P5/2P2PP1/4K3 w - - 0 1', 'w', 'mio').join()
    expect(t).toContain('pasado a4')
    expect(tipos('4k3/1p3pp1/8/8/P7/8/5PP1/4K3 w - - 0 1', 'w', 'mio')).toContain('aislado a4')
    expect(t).toContain('doblado')
  })
  it('ve la debilidad del pasillo', () =>
    expect(tipos('6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1', 'b', 'mio').join()).toContain('pasillo'))
  it('la posición inicial no tiene debilidades y el plan habla de desarrollo', () => {
    const f = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    expect(tipos(f, 'w', 'mio').filter((t) => !t.startsWith('sin-desarrollar'))).toEqual([])
    expect(plan(f, 'w').length).toBeGreaterThan(0)
  })
})

describe('explicarError', () => {
  it('clavada nueva', () => expect(explicarError(
    'r1bqk2r/pppp2pp/2n2n2/2bN4/2BpP3/5N2/PPP3PP/R1BQK2R b KQkq - 1 8', 'f6e4', linea(-59, 'd7d6 e1g1'), linea(389, 'd1e2 c6e7 e2e4'),
  )).toMatchObject({ tipo: 'clavada', texto: expect.stringContaining('caballo de e4') }))
  it('enfilada', () => expect(explicarError(
    '1r6/3R1k2/8/PpB2p1p/1Pp5/2b5/4rPPP/1R4K1 b - - 3 33', 'f7e6', linea(-217, 'f7f6 a5a6'), linea(614, 'd7e7 e6f6 e7e2'),
  )).toMatchObject({ tipo: 'enfilada', texto: expect.stringContaining('torre de e2') }))
  it('jaques seguidos que salvan al rival', () => expect(explicarError(
    '2k2r1r/8/3RR2p/B1p1p3/2P1Pb2/P2P1p2/P4P1n/4K3 b - - 0 33', 'h8g8', linea(207, 'f8f7 e6g6'), linea(0, 'd6c6 c8d7 c6d6 d7c8 d6c6'),
  )?.tipo).toBe('rey-expuesto'))
  it('coronación perdida, y su texto no se enseña antes de la solución', () => {
    const fen = 'r7/1R5P/2p5/p1p2pk1/8/2P5/1P6/2K5 w - - 1 40'
    const m = explicarError(fen, 'c1c2', linea(564, 'b7g7 g5f6 g7g8 a8g8 h7g8r'), linea(0, 'a8h8 b7c7'))!
    expect(m.tipo).toBe('coronacion')
    expect(m.texto).toContain('Tg7+')
    expect(sinSolucion(m, fen, ['b7g7'])).toBe(m.pista)
  })
  it('la explicación larga solo enseña la mejor cuando toca', () => {
    const fen = '1r6/3R1k2/8/PpB2p1p/1Pp5/2b5/4rPPP/1R4K1 b - - 3 33'
    const j = { uci: 'f7e6', perdida: 21, mejor: ['f7f6', 'a5a6'], respuesta: ['d7e7', 'e6f6', 'e7e2'], motivo: null }
    const titulos = (mostrarMejor: boolean) => explicarMas(fen, 'b', { ...j, mostrarMejor }).map((x) => x.titulo)
    expect(titulos(true)).toContain('La mejor, Rf6')
    expect(titulos(false).join()).not.toContain('La mejor')
  })
})

describe('calendario del repaso', () => {
  const con = (proxima: string | null, aciertos = 1) => ({ repaso: { aciertos, proxima } })
  const hoy = '2026-12-29'
  it('agrupa lo que viene y dice cuándo', () => {
    expect(agenda([con('2027-01-01'), con('2026-12-30'), con('2027-01-01'), con(hoy), con(null, 4), { repaso: null }], hoy)).toEqual([['2026-12-30', 1], ['2027-01-01', 2]])
    expect([hoy, '2026-12-30', '2027-01-01'].map((d) => cuando(d, hoy))).toEqual(['hoy', 'mañana', 'en 3 días'])
  })
  it('sabe qué cuenta hoy y qué va primero', () => {
    expect([null, con(hoy).repaso, con('2026-12-30').repaso, con(null, 4).repaso].map((r) => toca(r, hoy))).toEqual([true, true, false, false])
    expect(adelantar([con(null, 4), con('2027-01-01'), con('2026-12-30')]).map((x) => x.repaso.proxima)).toEqual(['2026-12-30', '2027-01-01', null])
  })
})
