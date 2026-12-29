import { describe, expect, it } from 'vitest'
import { leerPgn } from '../src/nucleo/importar'
import { juzgar, mirarPosicion, pendientes, prefijo, programar } from '../src/nucleo/repaso'
import { motorDePrueba } from './ayuda'

const pgn = (n: number, extra = '', tiempo = '300') => `[Event "Live Chess"]
[Site "Chess.com"]
[White "${n % 2 ? 'Ana' : 'Rival' + n}"]
[Black "${n % 2 ? 'Rival' + n : 'Ana'}"]
[Result "1-0"]
${extra}[UTCDate "2026.10.${String(n).padStart(2, '0')}"]
[UTCTime "10:00:00"]
[TimeControl "${tiempo}"]
[Link "https://www.chess.com/game/live/${n}"]

1. e4 {[%clk 0:04:59]} 1... e5 {[%clk 0:04:59]} 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 1-0
`

describe('importar', () => {
  const texto = [pgn(1), pgn(2), pgn(3, '', '60'), pgn(4, '[FEN "8/8/8/8/8/8/8/K1k5 w - - 0 1"]\n'), pgn(5)].join('\n\n')
  it('lee las nuevas, de la más reciente a la más antigua, sin las muy rápidas ni las variantes', () => {
    const r = leerPgn(texto, 'ana', new Set(['chesscom-5']), 10)
    expect(r.map((x) => [x.id, x.color, x.puntos, x.rival])).toEqual([['chesscom-2', 'b', 0, 'Rival2'], ['chesscom-1', 'w', 1, 'Rival1']])
    expect(r[0].jugadas.slice(0, 3)).toEqual(['e2e4', 'e7e5', 'g1f3'])
    expect(r[0].fecha).toBe('2026-10-02T10:00:00.000Z')
  })
  it('sin usuario, deduce quién es', () => expect(leerPgn(texto, null, new Set(), 1)[0]).toMatchObject({ id: 'chesscom-5', color: 'w' }))
})

describe('repaso', () => {
  const hoy = new Date(2026, 11, 28, 21)
  it('aleja los aciertos, devuelve los fallos a mañana y domina con cuatro', () => {
    let r = programar(null, false, hoy)
    expect(r).toEqual({ aciertos: 0, proxima: '2026-12-29' })
    const fechas = []
    for (let i = 0; i < 4; i++) { r = programar(r, true, hoy); fechas.push(r.proxima) }
    expect(fechas).toEqual(['2026-12-31', '2027-01-04', '2027-01-18', null])
  })
  it('pone primero lo que toca', () => {
    const p = (id: string, fecha: string, repaso: any) => ({ id, fecha, repaso })
    expect(pendientes([
      p('nueva', '2026-01', null), p('reciente', '2026-05', null), p('luego', '2026-01', { aciertos: 1, proxima: '2027-01-01' }),
      p('toca', '2026-01', { aciertos: 1, proxima: '2026-12-20' }), p('dominada', '2026-01', { aciertos: 4, proxima: null }),
    ], '2026-12-28').map((x) => x.id)).toEqual(['toca', 'reciente', 'nueva'])
  })
  it('juzga la respuesta', async () => {
    const motor = motorDePrueba()
    // 3…Cf6 permite el mate del pastor.
    const jugadas = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3'
    expect(prefijo(jugadas, fen)).toHaveLength(5)
    const mejor = await mirarPosicion(motor, fen)
    const mala = await juzgar(motor, fen, 'g8f6', mejor)
    expect(mala.correcta).toBe(false)
    expect(mala.motivo?.tipo).toBe('mate-permitido')
    expect((await juzgar(motor, fen, 'g7g6', mejor)).correcta).toBe(true)
    motor.cerrar()
  }, 20000)
})
