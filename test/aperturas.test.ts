import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { APERTURAS, arbol, situar, type Nodo } from '../src/nucleo/aperturas'
import { probabilidad } from '../src/nucleo/evaluacion'
import { motorDePrueba } from './ayuda'

const posiciones = (n: Nodo, juego: Chess, ver: (j: Chess, san: string, h: Nodo) => void) => {
  for (const [san, h] of n.hijos) {
    const j = new Chess(juego.fen())
    ver(juego, san, h)
    expect(j.move(san).san).toBe(san)
    posiciones(h, j, ver)
  }
}

describe('aperturas', () => {
  it.each(APERTURAS)('$nombre: las jugadas son legales y están bien escritas', (a) => {
    let n = 0
    posiciones(arbol(a), new Chess(), () => n++)
    expect(n).toBeGreaterThan(10)
  })

  it('distingue la base, las variantes y el final', () => {
    const it = APERTURAS[0]
    expect(situar(it, ['e4', 'e5'])?.base).toBe(true)
    expect(situar(it, ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'])?.base).toBe(false)
    expect(situar(it, ['e4', 'c5'])).toBeNull()
  })

  // Tarda: comprueba con Stockfish que ninguna jugada de las líneas sea mala. Se lanza con REVISAR=todas o el id de una.
  it.skipIf(!process.env.REVISAR)('ninguna jugada pierde más de 9 puntos', async () => {
    const motor = motorDePrueba()
    const malas: string[] = [], vistas = new Map<string, number>()
    const valor = async (fen: string) => {
      if (!vistas.has(fen)) vistas.set(fen, probabilidad((await motor.analizar(fen, { nodos: 100_000, ms: 60_000 }))[0].cp))
      return vistas.get(fen)!
    }
    for (const a of APERTURAS.filter((x) => ['todas', x.id].includes(process.env.REVISAR!))) {
      const lista: [string, string][] = []
      posiciones(arbol(a), new Chess(), (j, san) => lista.push([j.fen(), san]))
      for (const [fen, san] of lista) {
        const j = new Chess(fen); j.move(san)
        const p = await valor(fen) - 100 + await valor(j.fen())
        if (p > 5) malas.push(`${a.nombre} ${j.moveNumber()} ${san} ${p.toFixed(1)}`)
      }
    }
    motor.cerrar()
    console.log(malas.join('\n'))
    expect(malas.filter((m) => Number(m.split(' ').at(-1)) > 9)).toEqual([])
  }, 300_000)
})
