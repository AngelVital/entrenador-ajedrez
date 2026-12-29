import { expect, it } from 'vitest'
import { descargar, type Almacen, type Archivo } from '../src/nucleo/descarga'

const archivo: Archivo = { id: 'x', trozos: [0, 1, 2, 3, 4].map((i) => ({ nombre: `x-${i}`, bytes: 2 })) }
const trozo = (n: string) => new Uint8Array([Number(n.at(-1)), 9]).buffer
const memoria = () => {
  const m = new Map<string, ArrayBuffer>()
  const a: Almacen = { leer: async (n) => m.get(n) ?? null, guardar: async (n, d) => void m.set(n, d) }
  return { m, a }
}
const rapido = { espera: 20, pausa: 1 }

it('junta los trozos en orden aunque algunos se cuelguen o lleguen cortados', async () => {
  const vistos = new Set<string>(), { a, m } = memoria()
  const avances: number[] = []
  const r = await descargar([archivo], {
    ...rapido, almacen: a, alAvanzar: (h) => avances.push(h),
    pedir: (n) => {
      if (vistos.has(n)) return Promise.resolve(trozo(n))
      vistos.add(n)
      return n === 'x-1' ? new Promise(() => {}) : n === 'x-3' ? Promise.resolve(new ArrayBuffer(1)) : Promise.resolve(trozo(n))
    },
  })
  expect([...r.archivos[0]]).toEqual([0, 9, 1, 9, 2, 9, 3, 9, 4, 9])
  expect(r.guardado).toBe(true)
  expect(m.size).toBe(5)
  expect(avances).toEqual([2, 4, 6, 8, 10])
})

it('se rinde sin conexión y después continúa solo con lo que falta', async () => {
  const { a } = memoria()
  let n = 0
  await expect(descargar([archivo], {
    ...rapido, almacen: a, intentos: 3, pedir: async (x) => { if (++n > 2) throw new Error('sin red'); return trozo(x) },
  })).rejects.toThrow('llegaron 2 de 5 partes; sin red')
  const pedidos: string[] = []
  await descargar([archivo], { ...rapido, almacen: a, pedir: async (x) => { pedidos.push(x); return trozo(x) } })
  expect(pedidos).toHaveLength(3)
})

it('si no puede guardar, sirve para jugar y lo dice', async () => {
  const a: Almacen = { leer: async () => null, guardar: async () => { throw new Error('QuotaExceededError') } }
  const r = await descargar([archivo], { ...rapido, almacen: a, pedir: async (x) => trozo(x) })
  expect(r.guardado).toBe(false)
  expect(r.archivos[0]).toHaveLength(10)
})
