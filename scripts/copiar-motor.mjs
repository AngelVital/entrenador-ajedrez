// Copia Stockfish a public/motor para que la app lo sirva y lo guarde sin conexión.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const origen = new URL('../node_modules/stockfish/bin/', import.meta.url)
const destino = new URL('../public/motor/', import.meta.url)
mkdirSync(destino, { recursive: true })
// La versión asm no usa WebAssembly: es el respaldo si la ligera no arranca.
copyFileSync(new URL('stockfish-19-asm.js', origen), new URL('stockfish-19-asm.js', destino))

// Si el WebAssembly no carga, el original solo lo escribe en la consola y Safari no avisa a la página.
// Con este cambio lo comunica, para pasar al respaldo sin esperar.
const js = readFileSync(new URL('stockfish-19-lite-single.js', origen), 'utf8')
const consola = 'throw console.error("WASM streaming failed:",e),e'
if (js.split(consola).length !== 2) throw new Error('El arranque de Stockfish cambió: revisa scripts/copiar-motor.mjs')
writeFileSync(new URL('stockfish-19-lite-single.js', destino), js.replace(consola, 'throw postMessage("fallo: "+e),e'))

// El original reserva 128 MB y declara un máximo de 2 GB, que iOS puede negar. Usa unos 54 MB,
// así que se cambia la sección de memoria a 64 MB iniciales y 256 MB como máximo.
const wasm = readFileSync(new URL('stockfish-19-lite-single.wasm', origen))
const original = Buffer.from([5, 7, 1, 1, 0x80, 0x10, 0x80, 0x80, 0x02])
const i = wasm.indexOf(original)
if (i < 0 || wasm.indexOf(original, i + 1) >= 0) throw new Error('La memoria de Stockfish cambió: revisa scripts/copiar-motor.mjs')
Buffer.from([5, 7, 1, 1, 0x80, 0x08, 0x80, 0xa0, 0x00]).copy(wasm, i)
writeFileSync(new URL('stockfish-19-lite-single.wasm', destino), wasm)
