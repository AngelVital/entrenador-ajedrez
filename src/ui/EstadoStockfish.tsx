import { useState, useSyncExternalStore } from 'react'
import type { Motor } from '../nucleo/motor'
import { esperaDelMotor } from './textos'

/** Indicador para las pruebas de la primera entrega. Para quitarlo, basta con no usarlo en App. */
export function EstadoStockfish({ motor }: { motor: Motor }) {
  const estado = useSyncExternalStore(motor.suscribir, motor.leer)
  const [abierto, setAbierto] = useState(false)
  const { fase, guardado, problema } = estado
  const espera = esperaDelMotor(estado)
  const mal = !espera && (fase === 'fallo' || !guardado)
  const texto = espera ?? (!guardado ? 'Stockfish no descargado' : fase === 'fallo' ? 'Stockfish descargado, pero no arranca' : 'Stockfish descargado')
  return (
    <>
      <p className={`estado ${mal ? 'mal' : espera ? '' : 'bien'}`} role="status">
        {texto}
        {mal && <button type="button" className="plano" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>¿Por qué?</button>}
      </p>
      {mal && abierto && (
        <div className="nota causa">
          {fase === 'listo'
            ? <p>Stockfish funciona, pero este navegador no lo guardó. Suele pasar en una pestaña privada, dentro de otra aplicación o si falta espacio.</p>
            : <p>{problema?.startsWith('descarga') ? 'La descarga no terminó. Lo que ya llegó no se vuelve a descargar.' : 'Stockfish no arranca en este dispositivo.'}</p>}
          {problema && <p className="tenue">Detalle: {problema}</p>}
          {fase === 'fallo' && <button type="button" onClick={motor.reintentar}>Reintentar</button>}
        </div>
      )}
    </>
  )
}
