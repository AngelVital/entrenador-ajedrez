import { createRequire } from 'node:module'
import { Motor } from '../src/nucleo/motor'

/** El mismo Stockfish de la app, dentro de Node. */
export function motorDePrueba(): Motor {
  let oyente: (l: string) => void = () => {}
  let abierto: () => void
  const abriendo = new Promise<void>((ok) => (abierto = ok))
  const e = createRequire(import.meta.url)('stockfish')('lite-single', (l: string) => l.split('\n').forEach((x) => oyente(x)))
  Promise.resolve(e).then(() => setTimeout(() => abierto(), 1500))
  return new Motor([{ nombre: 'prueba', espera: 20_000, abrir: () => ({
    enviar: (c) => void abriendo.then(() => e.processCommand(c)),
    alRecibir: (f) => { oyente = f },
    alFallar: () => {},
    cerrar: () => e.terminate(),
  }) }])
}

export function azarFijo(semilla: number) {
  return () => {
    semilla = (semilla + 0x6d2b79f5) | 0
    let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
