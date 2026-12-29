// Prepara Stockfish para la app: lo comprime y lo parte en trozos pequeños en public/motor.
// Así una conexión lenta o con cortes solo repite el trozo que falló (ver src/nucleo/descarga.ts).
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const TROZO = 64 * 1024
const origen = new URL('../node_modules/stockfish/bin/', import.meta.url)
const destino = new URL('../public/motor/', import.meta.url)
rmSync(destino, { recursive: true, force: true })
mkdirSync(destino, { recursive: true })

function partir(datos) {
  const gz = gzipSync(datos, { level: 9 })
  const id = createHash('sha256').update(datos).digest('hex').slice(0, 12)
  const trozos = []
  for (let i = 0; i < gz.length; i += TROZO) {
    const t = gz.subarray(i, i + TROZO)
    const nombre = `${id}-${String(trozos.length).padStart(2, '0')}.bin`
    writeFileSync(new URL(nombre, destino), t)
    trozos.push({ nombre, bytes: t.length })
  }
  return { id, trozos }
}

// Si el WebAssembly no carga, el original solo lo escribe en la consola y Safari no avisa a la página.
// Con este cambio lo comunica, para pasar al respaldo sin esperar.
const js = readFileSync(new URL('stockfish-19-lite-single.js', origen), 'utf8')
const consola = 'throw console.error("WASM streaming failed:",e),e'
if (js.split(consola).length !== 2) throw new Error('El arranque de Stockfish cambió: revisa scripts/copiar-motor.mjs')

// El original reserva 128 MB y declara un máximo de 2 GB, que iOS puede negar. Usa unos 54 MB,
// así que se cambia la sección de memoria a 64 MB iniciales y 256 MB como máximo.
const wasm = readFileSync(new URL('stockfish-19-lite-single.wasm', origen))
const original = Buffer.from([5, 7, 1, 1, 0x80, 0x10, 0x80, 0x80, 0x02])
const i = wasm.indexOf(original)
if (i < 0 || wasm.indexOf(original, i + 1) >= 0) throw new Error('La memoria de Stockfish cambió: revisa scripts/copiar-motor.mjs')
Buffer.from([5, 7, 1, 1, 0x80, 0x08, 0x80, 0xa0, 0x00]).copy(wasm, i)

writeFileSync(new URL('../src/motor-archivos.json', import.meta.url), JSON.stringify({
  js: partir(js.replace(consola, 'throw postMessage("fallo: "+e),e')),
  wasm: partir(wasm),
  // No usa WebAssembly: es el respaldo si la versión ligera no arranca.
  asm: partir(readFileSync(new URL('stockfish-19-asm.js', origen))),
}, null, 1))
