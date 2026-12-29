import { afterAll, expect, it } from 'vitest'
import { analizarPartida, evaluarJugadas, incorporarAnalisis } from '../src/nucleo/analisis'
import { Partida, partidaNueva } from '../src/nucleo/partida'
import { azarFijo, motorDePrueba } from './ayuda'

const motor = motorDePrueba()
afterAll(() => motor.cerrar())

// Mate del pastor: 3…Cf6 es el error grave de las negras.
const PASTOR = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']

it('sin pausas, un error grave no detiene la partida', async () => {
  const d = { ...partidaNueva('w', 950, false, false), jugadas: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6'] }
  const fases: string[] = []
  const p = new Partida(motor, d, { azar: azarFijo(1), pausaRival: 0 })
  p.suscribir(() => fases.push(p.leer().fase))
  p.empezar()
  await p.jugar('c4f7')
  expect(p.leer().datos.jugadas.length).toBe(8)
  expect(fases).not.toContain('pausa')
  expect(fases).not.toContain('revisando')
  // La pista sigue disponible aunque no se calcule por adelantado.
  await p.pedirPista()
  expect(p.leer().pista?.paso).toBe(1)
}, 30000)

it('sin pausas y con comentarios, avisa del error y sigue', async () => {
  const d = { ...partidaNueva('w', 950, true, false), jugadas: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6'] }
  const p = new Partida(motor, d, { azar: azarFijo(1), pausaRival: 0 })
  p.empezar()
  await p.jugar('c4f7')
  expect(p.leer().fase).toBe('pensando')
  expect(p.leer().comentarioTuyo).toContain('error grave')
  expect(p.leer().datos.revisiones[0].perdida).toBeGreaterThanOrEqual(20)
}, 30000)

it('analiza la partida entera y guarda los errores de la persona', async () => {
  const p = (await analizarPartida(motor, PASTOR, [], () => {}, () => false))!
  expect(p.length).toBe(PASTOR.length + 1)
  const j = evaluarJugadas(PASTOR, p)
  expect(j[5].perdida).toBeGreaterThanOrEqual(20)
  expect(j[5].motivo?.tipo).toBe('mate-permitido')
  expect(j[6].perdida).toBe(0)
  expect(j[6].blancas).toBeCloseTo(100)
  const d = incorporarAnalisis({ ...partidaNueva('b', 950, false, false), jugadas: PASTOR }, p)
  expect(d.revisiones.map((r) => r.san)).toContain('Nf6')
  // Repetirlo no duplica errores.
  expect(incorporarAnalisis(d, p).revisiones.length).toBe(d.revisiones.length)
}, 30000)

it('continúa un análisis interrumpido', async () => {
  let parcial: Awaited<ReturnType<typeof analizarPartida>> = []
  expect(await analizarPartida(motor, PASTOR, [], (x) => { parcial = x }, () => parcial!.length >= 3)).toBeNull()
  let avances = 0
  const p = await analizarPartida(motor, PASTOR, parcial!, () => avances++, () => false)
  expect(p!.length).toBe(PASTOR.length + 1)
  expect(avances).toBe(PASTOR.length + 1 - parcial!.length)
}, 30000)
