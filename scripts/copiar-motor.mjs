// Copia la versión ligera de Stockfish a public/motor para que la app la sirva y la guarde sin conexión.
import { copyFileSync, mkdirSync } from 'node:fs'

const origen = new URL('../node_modules/stockfish/', import.meta.url)
const destino = new URL('../public/motor/', import.meta.url)
mkdirSync(destino, { recursive: true })
for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'])
  copyFileSync(new URL(`bin/${f}`, origen), new URL(f, destino))
