import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { guardarRepaso, type PosicionGuardada } from '../datos'
import type { Linea, Motor } from '../nucleo/motor'
import { enEspanol } from '../nucleo/piezas'
import { sinSolucion } from '../nucleo/explicacion'
import { cuando, juzgar, mirarPosicion, prefijo, programar, toca, type Juicio } from '../nucleo/repaso'
import { Cabecera } from './controles'
import { ExplicarMas } from './ExplicarMas'
import { Tablero } from './Tablero'
import { esperaDelMotor, fechaCorta, secuencia } from './textos'

type Fase = 'pensar' | 'revisando' | 'bien' | 'mal' | 'solucion' | 'fallo'

export function PantallaRepaso({ posiciones, motor, alSalir, jugarDesde }: {
  posiciones: PosicionGuardada[]; motor: Motor; alSalir: () => void; jugarDesde: (color: 'w' | 'b', jugadas: string[]) => void
}) {
  const [n, setN] = useState(0)
  const [fase, setFase] = useState<Fase>('pensar')
  const [juicio, setJuicio] = useState<Juicio | null>(null)
  /** Lo que falló en la partida, para la solución. */
  const [suya, setSuya] = useState<Juicio | null>(null)
  const [mejor, setMejor] = useState<string[]>([])
  const [aciertos, setAciertos] = useState(0)
  // Las falladas vuelven a salir una vez al final, sin cambiar su próxima fecha.
  const [falladas, setFalladas] = useState<PosicionGuardada[]>([])
  const [vuelve, setVuelve] = useState('')
  const total = posiciones.length
  const repetida = n >= total
  const estado = useSyncExternalStore(motor.suscribir, motor.leer)
  const contada = useRef(false)
  const linea = useRef<Promise<Linea> | null>(null)
  const vigente = useRef(0)
  const p = (repetida ? falladas[n - total] : posiciones[n]) as PosicionGuardada | undefined

  const mirar = () => (linea.current ??= mirarPosicion(motor, p!.fen).catch((e) => { linea.current = null; throw e }))
  useEffect(() => {
    vigente.current++
    contada.current = false
    linea.current = null
    setFase('pensar'); setJuicio(null); setSuya(null); setVuelve('')
    if (p) mirar().catch(() => {})
    return () => void vigente.current++
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n])

  const antes = useMemo(() => (p ? prefijo(p.jugadas, p.fen) : null), [p])
  const original = useMemo(() => (p ? enEspanol(secuencia(p.fen, [p.jugada])[1]?.texto.replace(/^\S+ /, '') ?? '') : ''), [p])

  // Solo cuenta la primera respuesta: acertar al segundo intento no aleja la posición.
  const contar = (acierto: boolean) => {
    if (contada.current) return
    contada.current = true
    if (repetida) return
    if (acierto) setAciertos((a) => a + 1)
    else setFalladas((f) => [...f, p!])
    // Acertar antes de tiempo no adelanta el calendario.
    const cuenta = !acierto || toca(p!.repaso)
    const { proxima } = cuenta ? programar(p!.repaso, acierto) : p!.repaso!
    setVuelve(proxima ? `Esta posición volverá ${cuando(proxima)}.` : 'Ya dominas esta posición.')
    if (cuenta) void guardarRepaso(p!.id, acierto)
  }
  const hacer = async (tarea: (m: Linea) => Promise<void>) => {
    const v = vigente.current
    setFase('revisando')
    try {
      const m = await mirar()
      if (v !== vigente.current) return
      setMejor(m.pv)
      await tarea(m)
    } catch (e) {
      console.error(e)
      if (v === vigente.current) setFase('fallo')
    }
  }
  const responder = (uci: string) => hacer(async (m) => {
    const v = vigente.current
    const j = await juzgar(motor, p!.fen, uci, m)
    if (v !== vigente.current) return
    contar(j.correcta)
    setJuicio(j)
    setFase(j.correcta ? 'bien' : 'mal')
  })
  const resolver = () => hacer(async (m) => {
    const v = vigente.current
    // Sin esto la solución se enseña igual, solo que sin el motivo.
    const j = juicio?.uci === p!.jugada ? juicio : await juzgar(motor, p!.fen, p!.jugada, m).catch(() => null)
    if (v !== vigente.current) return
    contar(false)
    setSuya(j)
    setFase('solucion')
  })

  if (!p)
    return (
      <>
        <Cabecera titulo="Repaso" atras={alSalir} />
        <main className="columna">
          <p>Terminaste. Acertaste {aciertos} de {total} a la primera.</p>
          <p className="tenue">{falladas.length === 0 ? 'Volverán más adelante para comprobar que las recuerdas.' : 'Las que fallaste vuelven mañana. Las que acertaste, más adelante.'}</p>
          <button type="button" className="principal ancho" onClick={alSalir}>Volver</button>
        </main>
      </>
    )

  const san = (uci: string) => secuencia(p.fen, [uci])[1]?.texto.replace(/^\S+ /, '') ?? ''
  const resuelta = fase === 'bien' || fase === 'solucion'
  const vista = juicio && (fase === 'bien' || fase === 'mal') ? secuencia(p.fen, [juicio.uci])[1] : null
  return (
    <>
      <Cabecera titulo={repetida ? `Otra vez ${n - total + 1} de ${falladas.length}` : `Repaso ${n + 1} de ${total}`} atras={alSalir} />
      <main className="partida">
        <Tablero
          fen={fase === 'solucion' ? p.fen : vista?.fen ?? p.fen} ultima={vista?.uci ?? (fase === 'solucion' ? null : antes?.at(-1))}
          orientacion={p.color} mueve={fase === 'pensar' ? p.color : null} alMover={(uci) => void responder(uci)}
          flechas={fase === 'solucion' ? [
            { uci: p.jugada, tipo: 'mala' as const }, ...(mejor[0] ? [{ uci: mejor[0], tipo: 'mejor' as const }] : []),
          ] : []}
        />
        <div className="lado">
          <p className="tenue">{p.rival ? `Contra ${p.rival}` : 'Con el maestro'}, {fechaCorta(p.fecha)}. Jugada {antes ? Math.floor(antes.length / 2) + 1 : ''}.</p>
          <div className={`maestro ${fase === 'mal' ? 'alerta' : ''}`} aria-live="polite">
            {fase === 'pensar' && <p>Juegas con {p.color === 'w' ? 'blancas' : 'negras'}. {repetida ? 'Antes la fallaste. ¿Qué juegas ahora?' : '¿Cuál es tu jugada?'}</p>}
            {fase === 'revisando' && <p className="tenue">{esperaDelMotor(estado) ?? 'El maestro revisa tu jugada…'}</p>}
            {fase === 'fallo' && <p><b>Stockfish no respondió.</b> Vuelve a intentarlo.</p>}
            {fase === 'bien' && juicio && (
              <>
                <p><b>{enEspanol(juicio.san)} es {juicio.esLaMejor ? 'la mejor jugada' : 'una buena jugada'}.</b>{!juicio.esLaMejor && ` También servía ${san(juicio.mejor[0])}.`}</p>
                {juicio.uci !== p.jugada && <p>En la partida jugaste {original}, que perdía {Math.round(p.perdida)} puntos de probabilidad de ganar.</p>}
              </>
            )}
            {fase === 'mal' && juicio && (
              <p><b>{enEspanol(juicio.san)} pierde {Math.round(juicio.perdida)} puntos{juicio.uci === p.jugada ? ' y es lo que jugaste en la partida' : ''}.</b> {juicio.motivo ? sinSolucion(juicio.motivo, p.fen, juicio.mejor) : 'No tengo una explicación en palabras.'}</p>
            )}
            {fase === 'solucion' && <p><b>La mejor es {san(mejor[0])}.</b> En la partida jugaste {original}, que perdía {Math.round(p.perdida)} puntos de probabilidad de ganar.{suya?.motivo && ` ${suya.motivo.texto}`}</p>}
            {resuelta && vuelve && <p>{vuelve}</p>}
          </div>
          <div className="acciones">
            {fase === 'mal' && <button type="button" className="principal" onClick={() => setFase('pensar')}>Pensar otra vez</button>}
            {(fase === 'pensar' || fase === 'mal') && <button type="button" onClick={() => void resolver()}>Ver la solución</button>}
            {fase === 'fallo' && <button type="button" className="principal" onClick={() => setFase('pensar')}>Reintentar</button>}
            {resuelta && <button type="button" className="principal" onClick={() => setN(n + 1)}>Siguiente</button>}
            {resuelta && antes && <button type="button" onClick={() => jugarDesde(p.color, antes)}>Jugar desde aquí</button>}
            {(resuelta || fase === 'mal') && (
              <ExplicarMas fen={p.fen} yo={p.color} jugada={{
                ...(juicio && fase !== 'solucion' ? juicio : suya ?? { uci: p.jugada, perdida: p.perdida, respuesta: [], motivo: null }),
                mejor, mostrarMejor: resuelta,
              }} />
            )}
          </div>
        </div>
      </main>
    </>
  )
}
