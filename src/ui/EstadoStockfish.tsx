import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Motor } from '../nucleo/motor'

const url = (archivo: string) => new URL(`${import.meta.env.BASE_URL}motor/${archivo}`, document.baseURI).href
const ARCHIVO = url('stockfish-19-lite-single.wasm')
const RESPALDO = url('stockfish-19-asm.js')
/** Lo que puede tardar el navegador en empezar la descarga antes de darla por fallida. */
const MS_REGISTRO = 10_000

type Descarga = 'buscando' | 'descargando' | 'descargado' | 'falta'

const puedeGuardar = () => 'serviceWorker' in navigator && 'caches' in window

/** Mira el almacén sin conexión, no lo que la app cree haber descargado. */
async function mirar(desde: number): Promise<Descarga> {
  if (!puedeGuardar()) return 'falta'
  const registro = await navigator.serviceWorker.getRegistration()
  const guardado = await caches.match(ARCHIVO, { ignoreSearch: true })
  if (guardado && (registro?.active || registro?.waiting)) return 'descargado'
  return registro?.installing || Date.now() - desde < MS_REGISTRO ? 'descargando' : 'falta'
}

/** La versión compatible pesa más y casi nunca hace falta: se guarda aparte para que no pueda estropear la descarga. */
async function guardarRespaldo() {
  const c = await caches.open('respaldo')
  if (!(await c.match(RESPALDO))) await c.add(RESPALDO)
}

/** Repite la descarga a mano para averiguar por qué falló. */
async function averiguar(errorDeRegistro: string | null): Promise<string> {
  if (!puedeGuardar())
    return 'Este navegador no permite guardar la aplicación. Suele pasar al abrirla dentro de otra aplicación o en una pestaña privada. Ábrela en Safari y añádela a la pantalla de inicio.'
  if (errorDeRegistro) return `El navegador rechazó la instalación: ${errorDeRegistro}`
  try {
    const r = await fetch(ARCHIVO, { cache: 'reload' })
    if (!r.ok) return `El servidor respondió con el error ${r.status}.`
    const c = await caches.open('prueba')
    await c.put(ARCHIVO, r)
    await caches.delete('prueba')
    return 'La descarga se interrumpió. Reintenta con buena conexión y sin cerrar la aplicación.'
  } catch (e) {
    return `No se pudo descargar o guardar: ${(e as Error).name}, ${(e as Error).message}`
  }
}

function useDescarga(): Descarga {
  const [descarga, setDescarga] = useState<Descarga>('buscando')
  useEffect(() => {
    const desde = Date.now()
    let reloj = 0, vivo = true
    const paso = async () => {
      const d = await mirar(desde).catch((): Descarga => 'falta')
      if (!vivo) return
      setDescarga(d)
      if (d === 'descargado') guardarRespaldo().catch(() => {})
      // Después de tenerlo se sigue mirando de vez en cuando: iOS puede borrar lo guardado.
      reloj = window.setTimeout(paso, d === 'descargado' ? 30_000 : 1000)
    }
    void paso()
    return () => { vivo = false; clearTimeout(reloj) }
  }, [])
  return descarga
}

/** Indicador para las pruebas de la primera entrega. Para quitarlo, basta con no usarlo en App. */
export function EstadoStockfish({ motor, errorDeRegistro }: { motor: Motor; errorDeRegistro: string | null }) {
  const descarga = useDescarga()
  const { fase, problema } = useSyncExternalStore(motor.suscribir, motor.leer)
  const [abierto, setAbierto] = useState(false)
  const [causa, setCausa] = useState<string | null>(null)
  useEffect(() => {
    if (!abierto || descarga !== 'falta') return
    let vivo = true
    void averiguar(errorDeRegistro).then((c) => { if (vivo) setCausa(c) })
    return () => { vivo = false }
  }, [abierto, descarga, errorDeRegistro])
  if (descarga === 'buscando') return <p className="estado">&nbsp;</p>
  const mal = descarga === 'falta' || fase === 'fallo'
  const bien = descarga === 'descargado' && fase === 'listo'
  const texto =
    descarga === 'descargando' ? 'Descargando Stockfish…'
    : descarga === 'falta' ? 'Stockfish no descargado'
    : fase === 'listo' ? 'Stockfish descargado'
    : fase === 'arrancando' ? 'Stockfish descargado, arrancando…'
    : 'Stockfish descargado, pero no arranca'
  return (
    <>
      <p className={`estado ${mal ? 'mal' : bien ? 'bien' : ''}`} role="status">
        {texto}
        {mal && <button type="button" className="plano" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>¿Por qué?</button>}
      </p>
      {mal && abierto && (
        <div className="nota causa">
          {descarga === 'falta' && <p>{causa ?? 'Buscando la causa…'}</p>}
          {fase === 'listo' && <p>Stockfish funciona ahora mismo, pero solo con internet.</p>}
          {fase === 'fallo' && <p>Stockfish no arranca. {problema}</p>}
          <button type="button" onClick={() => location.reload()}>Reintentar</button>
        </div>
      )}
    </>
  )
}
