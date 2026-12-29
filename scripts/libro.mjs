// Crea src/nucleo/libro.json, el árbol de aperturas que usa el rival.
// Uso: node scripts/libro.mjs <carpeta con a.tsv … e.tsv de lichess-org/chess-openings (CC0)>
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const MAX_JUGADAS = 10
const raiz = {}
for (const letra of 'abcde') {
  const filas = readFileSync(join(process.argv[2], `${letra}.tsv`), 'utf8').trim().split('\n').slice(1)
  for (const fila of filas) {
    const jugadas = fila.split('\t')[2].trim().split(/\s+/).filter((t) => !/^\d+\.+$/.test(t))
    let nodo = raiz
    for (const san of jugadas.slice(0, MAX_JUGADAS)) {
      nodo[san] ??= [0, {}]
      nodo[san][0]++
      nodo = nodo[san][1]
    }
  }
}
// Se descartan las ramas con un solo nombre: suelen ser rarezas.
const podar = (nodo) =>
  Object.fromEntries(
    Object.entries(nodo)
      .filter(([, [n]]) => n >= 2)
      .map(([san, [n, hijos]]) => {
        const h = podar(hijos)
        return [san, Object.keys(h).length ? [n, h] : [n]]
      }),
  )
writeFileSync(new URL('../src/nucleo/libro.json', import.meta.url), JSON.stringify(podar(raiz)))
