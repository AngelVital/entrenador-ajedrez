import { useRef, useState, useSyncExternalStore } from 'react'
import { crearCopia, restaurarCopia, type Ajustes } from '../datos'
import type { Motor } from '../nucleo/motor'
import { Cabecera } from './controles'
import { ElegirTema } from './ElegirTema'
import { Tablero } from './Tablero'

const segundos = new Intl.NumberFormat('es', { maximumFractionDigits: 1 })
const EJEMPLO = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'

export function PantallaAjustes({ motor, ajustes, cambiar, alSalir, alRestaurar }: {
  motor: Motor; ajustes: Ajustes; cambiar: (c: Partial<Ajustes>) => void; alSalir: () => void; alRestaurar: () => Promise<void>
}) {
  const [mensaje, setMensaje] = useState('')
  const estado = useSyncExternalStore(motor.suscribir, motor.leer)
  const archivo = useRef<HTMLInputElement>(null)

  const guardar = async () => {
    const fecha = new Date().toISOString().slice(0, 10)
    const f = new File([await crearCopia()], `entrenador-${fecha}.json`, { type: 'application/json' })
    try {
      if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] })
      else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(f)
        a.download = f.name
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
      }
      cambiar({ ultimaCopia: fecha })
      setMensaje('Copia creada.')
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMensaje('No se pudo crear la copia.')
    }
  }
  const restaurar = async (f: File) => {
    try {
      await restaurarCopia(f)
      await alRestaurar()
      setMensaje('Copia restaurada.')
    } catch {
      setMensaje('Ese archivo no es una copia de esta aplicación.')
    }
  }

  return (
    <>
      <Cabecera titulo="Ajustes" atras={alSalir} />
      <main className="columna">
        <section>
          <div className="previa"><Tablero fen={EJEMPLO} orientacion="w" ultima="f1c4" /></div>
          <ElegirTema tema={ajustes.tema} alCambiar={(tema) => cambiar({ tema })} />
        </section>
        <section>
          <h2>Tus datos</h2>
          <p>Las partidas se guardan solo en este dispositivo. Si borras el icono, pueden perderse.</p>
          <p className="tenue">{ajustes.ultimaCopia ? `Última copia: ${ajustes.ultimaCopia}.` : 'Todavía no has guardado ninguna copia.'}</p>
          <button type="button" className="ancho" onClick={() => void guardar()}>Guardar una copia</button>
          <button type="button" className="ancho" onClick={() => archivo.current?.click()}>Restaurar una copia</button>
          <input
            ref={archivo} type="file" accept="application/json,.json" hidden aria-label="Archivo de copia"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void restaurar(f) }}
          />
          <p role="status">{mensaje}</p>
        </section>
        <section>
          <h2>Stockfish</h2>
          <p>
            {estado.fase === 'listo' ? `Funciona, en modo ${estado.nombre}. Arrancó en ${segundos.format(estado.arranque! / 1000)} s.`
              : estado.fase === 'arrancando' ? 'Está arrancando.' : 'No pudo arrancar en este dispositivo.'}
            {estado.velocidad && ` Calcula ${Math.round(estado.velocidad / 1000)} mil posiciones por segundo.`}
          </p>
          {estado.problema && <p className="tenue">Último problema: {estado.problema}</p>}
        </section>
        <p className="pie">
          Usa Stockfish 19 y piezas de Colin M.L. Burnett. Es software libre con licencia GPL 3.{' '}
          <a href="https://github.com/AngelVital/entrenador-ajedrez">Código fuente</a>
        </p>
      </main>
    </>
  )
}
