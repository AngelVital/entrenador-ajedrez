import { Chess } from 'chess.js'
import { expect, it } from 'vitest'
import { probabilidad } from '../src/nucleo/evaluacion'
import { Partida, partidaNueva } from '../src/nucleo/partida'
import { jugadaDelRival } from '../src/nucleo/rival'
import { azarFijo, motorDePrueba } from './ayuda'

const semilla = Number(process.env.SEMILLA ?? 1)
const medir = Number(process.env.MEDIR ?? 0)

it.skipIf(medir > 0)('juega una partida entera con pausas, pistas y comentarios sin atascarse', async () => {
  const motor = motorDePrueba(), azar = azarFijo(semilla)
  const p = new Partida(motor, partidaNueva(semilla % 2 ? 'w' : 'b', 950, true), { azar, pausaRival: 0 })
  p.empezar()
  let pausas = 0
  for (let i = 0; i < 20000 && p.leer().fase !== 'fin'; i++) {
    const v = p.leer()
    expect(v.fase).not.toBe('fallo')
    if (v.fase === 'pensando') {
      // La "persona" juega como un rival de 600: provoca pausas de sobra.
      const uci = await jugadaDelRival(motor, new Chess(v.fen), 600, azar)
      if (azar() < 0.1) await p.pedirPista()
      await p.jugar(uci)
    } else if (v.fase === 'pausa') {
      pausas++
      if (v.pausa!.agotada) await p.jugarLaMejor()
      else if (azar() < 0.7) p.repetir()
      else await p.mantener()
    } else await new Promise((r) => setTimeout(r, 5))
  }
  const { fase, datos } = p.leer()
  expect(fase).toBe('fin')
  expect(datos.resultado).not.toBeNull()
  const j = new Chess()
  for (const u of datos.jugadas) j.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
  expect(j.isGameOver()).toBe(true)
  console.log(`semilla ${semilla}: ${datos.jugadas.length} jugadas, ${pausas} pausas, ${JSON.stringify(datos.resultado)}`)
  console.log(datos.revisiones.map((r) => `${r.san} -${r.perdida} ${r.motivo?.texto ?? '(sin palabras)'}`).join('\n'))
  motor.cerrar()
}, 180_000)

// Medición opcional: MEDIR=n compara al rival con las partidas reales de su nivel.
it.runIf(medir > 0)('mide cuánto falla el rival', async () => {
  const motor = motorDePrueba(), azar = azarFijo(semilla)
  const perdidas: number[] = []
  while (perdidas.length < medir) {
    const g = new Chess()
    while (!g.isGameOver() && g.moveNumber() < 45 && perdidas.length < medir) {
      const uci = await jugadaDelRival(motor, g, 986, azar)
      const n = g.moveNumber()
      const [a] = await motor.analizar(g.fen(), { nodos: 120_000 })
      const m = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      const antes = probabilidad(a.cp)
      if (n <= 4 || antes < 10 || antes > 90 || g.isGameOver()) continue
      const [b] = await motor.analizar(m.after, { nodos: 120_000 })
      perdidas.push(Math.max(0, antes - 100 + probabilidad(b.cp)))
    }
  }
  console.log(`MEDIDA graves ${perdidas.filter((x) => x >= 20).length} menores ${perdidas.filter((x) => x >= 10 && x < 20).length} de ${perdidas.length}`)
  motor.cerrar()
}, 180_000)
