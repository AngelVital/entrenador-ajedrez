import archivos from '../motor-archivos.json'
import { descargar, type Almacen, type Archivo } from '../nucleo/descarga'
import { Motor, type Avance, type Transporte } from '../nucleo/motor'

const CACHE = 'motor-1'
const url = (nombre: string) => new URL(`${import.meta.env.BASE_URL}motor/${nombre}`, document.baseURI).href

const almacen: Almacen | null = 'caches' in window
  ? {
      leer: async (n) => (await (await caches.open(CACHE)).match(url(n)))?.arrayBuffer() ?? null,
      guardar: async (n, d) => (await caches.open(CACHE)).put(url(n), new Response(d)),
    }
  : null

async function pedir(nombre: string, signal: AbortSignal) {
  const r = await fetch(url(nombre), { signal, cache: 'no-store' })
  if (!r.ok) throw new Error(`el servidor respondió ${r.status}`)
  return r.arrayBuffer()
}

const descomprimir = async (d: Uint8Array<ArrayBuffer>, type: string) =>
  URL.createObjectURL(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('gzip')), { headers: { 'content-type': type } }).blob())

/** Descarga una vez y conserva las direcciones, para reabrir Stockfish sin repetir nada. */
function preparar(lista: [Archivo, string][]) {
  let hecho: Promise<{ urls: string[]; guardado: boolean }> | null = null
  const urls: string[] = []
  return {
    urls,
    preparar: async (alAvanzar: (a: Avance) => void) => {
      hecho ??= descargar(lista.map(([a]) => a), {
        pedir, almacen, alAvanzar: (hechos, total) => alAvanzar({ hechos, total }),
      }).then(async (r) => ({ guardado: r.guardado, urls: await Promise.all(r.archivos.map((d, i) => descomprimir(d, lista[i][1]))) }))
      try {
        const r = await hecho
        urls.splice(0, urls.length, ...r.urls)
        return r.guardado
      } catch (e) {
        hecho = null
        throw e
      }
    },
  }
}

function enWorker(direccion: string): Transporte {
  const w = new Worker(direccion)
  let recibir: (linea: string) => void = () => {}
  let fallar: (motivo: string) => void = () => {}
  w.onmessage = (e) => {
    const l = String(e.data)
    // Lo añade scripts/copiar-motor.mjs.
    if (l.startsWith('fallo: ')) fallar(l.slice(7))
    else recibir(l)
  }
  w.onerror = (e) => { e.preventDefault(); fallar(e.message || 'error al cargar') }
  return {
    enviar: (c) => w.postMessage(c),
    alRecibir: (f) => { recibir = f },
    alFallar: (f) => { fallar = f },
    cerrar: () => w.terminate(),
  }
}

export function motorDelNavegador(): Motor {
  const js = 'text/javascript'
  const normal = preparar([[archivos.js, js], [archivos.wasm, 'application/wasm']])
  const compatible = preparar([[archivos.asm, js]])
  const motor = new Motor([
    // Stockfish lee de la dirección, después de #, dónde está su WebAssembly.
    { nombre: 'normal', preparar: normal.preparar, abrir: () => enWorker(`${normal.urls[0]}#${encodeURIComponent(normal.urls[1])}`), espera: 20_000 },
    { nombre: 'compatible', preparar: compatible.preparar, abrir: () => enWorker(compatible.urls[0]), espera: 30_000 },
  ])
  // Si se cortó la conexión, continúa solo al volver.
  addEventListener('online', motor.reintentar)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) motor.reintentar() })
  return motor
}
