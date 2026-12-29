import { afterAll, expect, it } from 'vitest'
import { Partida, partidaNueva } from '../src/nucleo/partida'
import { azarFijo, motorDePrueba } from './ayuda'

const motor = motorDePrueba()
afterAll(() => motor.cerrar())

const crear = (color: 'w' | 'b', apertura: string, semilla = 1, pausas = true) => {
  const p = new Partida(motor, partidaNueva(color, 950, false, pausas, { apertura }), { azar: azarFijo(semilla), pausaRival: 0 })
  p.empezar()
  return p
}
const hasta = async (p: Partida, n: number) => {
  for (let i = 0; i < 1000; i++) {
    const v = p.leer()
    if (v.fase === 'pensando' && v.datos.jugadas.length >= n) return v
    await new Promise((r) => setTimeout(r, 10))
  }
  throw new Error(`Se quedó en ${p.leer().fase} con ${p.leer().datos.jugadas}`)
}

it('con negras, el rival siempre juega la Italiana', async () => {
  for (const semilla of [1, 2, 3]) {
    const p = crear('b', 'italiana', semilla)
    await hasta(p, 1)
    await p.jugar('e7e5'); await hasta(p, 3)
    await p.jugar('b8c6')
    const v = await hasta(p, 5)
    expect(v.datos.jugadas).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'])
    expect(v.comentarioRival).toContain('f7')
  }
}, 20000)

it('avisa si una buena jugada impide llegar a la apertura, sin guardarla como error', async () => {
  const p = crear('b', 'italiana')
  await hasta(p, 1)
  await p.jugar('c7c5')
  const v = p.leer()
  expect(v.fase).toBe('pausa')
  expect(v.pausa!.motivo).toMatchObject({ tipo: 'apertura' })
  expect(v.pausa!.motivo!.texto).toContain('La línea sigue con e5')
  expect(v.datos.revisiones).toHaveLength(0)
  await p.pedirPista()
  await p.pedirPista(); await p.pedirPista()
  expect(p.leer().pista).toMatchObject({ paso: 3, flecha: 'e7e5' })
}, 20000)

it('después de la base acepta una buena alternativa y la partida sigue', async () => {
  const p = crear('w', 'italiana')
  for (const [n, uci] of ['e2e4', 'g1f3', 'f1c4'].entries()) { await p.jugar(uci); await hasta(p, (n + 1) * 2) }
  await p.jugar('e1g1')
  const v = await hasta(p, 8)
  expect(v.comentarioTuyo).toMatch(/^O-O es una buena jugada, aunque se sale de la Italiana/)
}, 20000)

it('un error grave dentro de la apertura detiene la partida y queda para el repaso', async () => {
  const p = crear('w', 'italiana')
  await p.jugar('e2e4'); await hasta(p, 2)
  await p.jugar('d1h5'); if (p.leer().fase === 'pausa') p.repetir()
  await p.jugar('d1g4')
  expect(p.leer().fase).toBe('pausa')
  expect(p.leer().pausa!.agotada).toBe(true)
  await p.jugarLaMejor()
  expect((await hasta(p, 4)).datos.jugadas[2]).toBe('g1f3')
}, 20000)

it('sigue la línea completa y lo dice', async () => {
  const p = crear('w', 'escandinava')
  let v = p.leer(), dicho = ''
  for (let i = 0; i < 12 && !dicho.includes('Completaste'); i++) {
    await p.pedirPista(); await p.pedirPista(); await p.pedirPista()
    const n = p.leer().datos.jugadas.length
    await p.jugar(p.leer().pista!.flecha!)
    v = await hasta(p, n + 2)
    dicho = v.comentarioTuyo ?? ''
    if (!v.comentarioTuyo) break
  }
  expect(v.datos.jugadas.length).toBeGreaterThan(8)
}, 30000)

it('empieza desde una posición de otra partida', async () => {
  const jugadas = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']
  const p = new Partida(motor, partidaNueva('w', 950, false, true, { jugadas, desde: 6 }), { azar: azarFijo(1), pausaRival: 0 })
  p.empezar()
  await p.jugar('d2d3')
  expect((await hasta(p, 8)).datos.desde).toBe(6)
}, 20000)
