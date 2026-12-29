import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Motor } from '../nucleo/motor'

const ARCHIVO = new URL(`${import.meta.env.BASE_URL}motor/stockfish-19-lite-single.wasm`, document.baseURI).href
/** Lo que puede tardar el navegador en empezar la descarga antes de darla por fallida. */
const MS_REGISTRO = 10_000

type Descarga = 'buscando' | 'descargando' | 'descargado' | 'falta'

/** Mira el almacén sin conexión, no lo que la app cree haber descargado. */
async function mirar(desde: number): Promise<Descarga> {
  if (!('serviceWorker' in navigator) || !('caches' in window)) return 'falta'
  const registro = await navigator.serviceWorker.getRegistration()
  const guardado = await caches.match(ARCHIVO, { ignoreSearch: true })
  if (guardado && (registro?.active || registro?.waiting)) return 'descargado'
  return registro?.installing || Date.now() - desde < MS_REGISTRO ? 'descargando' : 'falta'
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
      // Después de tenerlo se sigue mirando de vez en cuando: iOS puede borrar lo guardado.
      reloj = window.setTimeout(paso, d === 'descargado' ? 30_000 : 1000)
    }
    void paso()
    return () => { vivo = false; clearTimeout(reloj) }
  }, [])
  return descarga
}

/** Indicador para las pruebas de la primera entrega. Para quitarlo, basta con no usarlo en App. */
export function EstadoStockfish({ motor }: { motor: Motor }) {
  const descarga = useDescarga()
  const { fase } = useSyncExternalStore(motor.suscribir, motor.leer)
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
    <p className={`estado ${mal ? 'mal' : bien ? 'bien' : ''}`} role="status">
      {texto}
      {mal && <button type="button" className="plano" onClick={() => location.reload()}>Reintentar</button>}
    </p>
  )
}
