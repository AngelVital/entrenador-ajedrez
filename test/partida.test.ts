import { Chess } from 'chess.js'
import { afterAll, describe, expect, it } from 'vitest'
import { explicarError, saldo } from '../src/nucleo/explicacion'
import { momentosClave, nuevoNivel, Partida, partidaNueva } from '../src/nucleo/partida'
import { elegir, frecuencias } from '../src/nucleo/rival'
import { azarFijo, motorDePrueba } from './ayuda'

const motor = motorDePrueba()
afterAll(() => motor.cerrar())

const hasta = async (p: Partida, ...fases: string[]) => {
  for (let i = 0; i < 1500; i++) {
    if (fases.includes(p.leer().fase)) return p.leer()
    await new Promise((r) => setTimeout(r, 10))
  }
  throw new Error(`Se quedó en ${p.leer().fase}, se esperaba ${fases}`)
}
const crear = (jugadas: string[], extra = {}) => {
  const p = new Partida(motor, { ...partidaNueva('w', 950, false), jugadas, ...extra }, { azar: azarFijo(1), pausaRival: 0 })
  p.empezar()
  return p
}
// Defensa de los dos caballos: 4.Axf7+ y Cxe5 regalan material.
const INICIO = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']

describe('maestro', () => {
  it('se detiene en un error grave antes de que responda el rival, sin decir la solución', async () => {
    const p = crear(INICIO)
    await p.jugar('f3g5').then(() => hasta(p, 'pensando'))
    const n = p.leer().datos.jugadas.length
    // Regala la dama.
    await p.jugar('d1h5')
    const v = p.leer()
    expect(v.fase).toBe('pausa')
    expect(v.datos.jugadas.length).toBe(n)
    expect(v.pausa!.perdida).toBeGreaterThanOrEqual(20)
    expect(v.pausa!.respuestaVisible).toBe(false)
    expect(v.pausa!.motivo?.tipo).toBe('sin-defensa')
    expect(v.pausa!.motivo?.texto).toContain('la captura con')
  }, 30000)

  it('repetir devuelve la pieza, y al segundo fallo muestra la mejor jugada', async () => {
    const p = crear(INICIO)
    const fen = p.leer().fen
    await p.jugar('c4f7')
    expect(p.leer().fase).toBe('pausa')
    p.repetir()
    expect(p.leer()).toMatchObject({ fase: 'pensando', fen })
    await p.jugar('f3e5')
    if (p.leer().fase !== 'pausa') return
    expect(p.leer().pausa!.agotada).toBe(true)
    await p.jugarLaMejor()
    const v = await hasta(p, 'pensando')
    expect(v.datos.jugadas.length).toBe(INICIO.length + 2)
    expect(v.datos.revisiones.length).toBe(2)
  }, 30000)

  it('mantener la jugada deja seguir la partida', async () => {
    const p = crear(INICIO)
    await p.jugar('c4f7')
    await p.mantener()
    const v = await hasta(p, 'pensando')
    expect(v.datos.jugadas[INICIO.length]).toBe('c4f7')
    expect(v.datos.revisiones[0].corregida).toBe(false)
  }, 30000)

  it('marca como corregido el error que se arregla y lo conserva para el repaso', async () => {
    const p = crear(INICIO)
    await p.jugar('c4f7')
    p.repetir()
    await p.jugar('d2d3')
    expect(p.leer().datos.revisiones[0].corregida).toBe(true)
  }, 30000)

  it('no interrumpe una jugada buena y da pistas en tres pasos', async () => {
    const p = crear(INICIO, { comentarios: true })
    for (const paso of [1, 2, 3]) {
      await p.pedirPista()
      expect(p.leer().pista!.paso).toBe(paso)
    }
    expect(p.leer().pista!.flecha).toMatch(/^[a-h][1-8][a-h][1-8]/)
    await p.jugar('d2d3')
    expect(p.leer().comentarioTuyo).toMatch(/d3/)
    expect((await hasta(p, 'pensando')).datos.revisiones).toEqual([])
  }, 30000)

  it('reanuda, termina en mate y calcula el resultado', async () => {
    const p = crear(['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6'])
    await p.jugar('h5f7')
    expect(p.leer()).toMatchObject({ fase: 'fin', datos: { resultado: { puntos: 1, motivo: 'mate' } } })
  }, 30000)

  it('abandonar durante una pausa descarta la jugada pendiente', async () => {
    const p = crear(INICIO)
    await p.jugar('c4f7')
    p.abandonar()
    expect(p.leer().fase).toBe('fin')
    expect(p.leer().datos.jugadas).toEqual(INICIO)
    expect(momentosClave(p.leer().datos).length).toBe(1)
  }, 30000)
})

describe('explicaciones', () => {
  it('cuenta el material hasta que se acaban las capturas', () => {
    expect(saldo('4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1', ['e4d5'])).toBe(9)
  })
  it('reconoce el mate permitido', () => {
    const j = new Chess()
    j.move('f3'); j.move('e5')
    const m = explicarError(j.fen(), 'g2g4', { cp: -50, mate: null, pv: ['e2e4'] }, { cp: 10000, mate: 1, pv: ['d8h4'] })
    expect(m?.texto).toBe('Permites mate en una jugada.')
  })
  it('reconoce un ataque doble del rival', () => {
    // El caballo de e4 salta a d2 y ataca las dos torres.
    const fen = '6k1/8/8/8/4n3/8/5PPP/1R3RK1 w - - 0 1'
    const m = explicarError(fen, 'h2h3', { cp: 400, mate: null, pv: ['f2f3'] }, { cp: -100, mate: null, pv: ['e4d2', 'f1d1', 'd2b1', 'd1b1'] })
    expect(m?.tipo).toBe('doble')
  })
  it('calla cuando ninguna regla aplica', () => {
    const j = new Chess()
    expect(explicarError(j.fen(), 'a2a3', { cp: 30, mate: null, pv: ['h2h3'] }, { cp: 0, mate: null, pv: ['e7e5', 'e2e4'] })).toBeNull()
    expect(explicarError(j.fen(), 'a2a3', { cp: 30, mate: null, pv: ['e2e4'] }, null)?.texto).toContain('dejaste pasar e4. Ocupa el centro.')
  })
})

describe('rival', () => {
  it('falla más cuanto menor es el nivel', () => {
    const graves = (n: number) => frecuencias(n, false).slice(5).reduce((a, b) => a + b)
    expect(graves(986)).toBeCloseTo(0.052, 2)
    expect(graves(600)).toBeGreaterThan(graves(986))
    expect(graves(1500)).toBeLessThan(graves(986))
    for (const n of [400, 950, 2000]) expect(frecuencias(n, false).reduce((a, b) => a + b)).toBeCloseTo(1)
  })
  it('solo elige jugadas legales', () => {
    const j = new Chess()
    const lineas = j.moves({ verbose: true }).map((m, i) => ({ cp: 40 - i * 20, mate: null, pv: [m.lan] }))
    const azar = azarFijo(3)
    const legales = lineas.map((l) => l.pv[0])
    for (let i = 0; i < 200; i++) expect(legales).toContain(elegir(j, lineas, 950, azar))
  })
  it('ajusta el nivel según el resultado', () => {
    const d = { ...partidaNueva('w' as const, 950, false) }
    expect(nuevoNivel(950, { ...d, resultado: { puntos: 1, motivo: 'mate' } })).toBe(990)
    expect(nuevoNivel(950, { ...d, resultado: { puntos: 0, motivo: 'mate' } })).toBe(910)
  })
})
