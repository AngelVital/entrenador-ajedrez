import { Chess } from 'chess.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PartidaGuardada } from '../datos'
import { analizarPartida, evaluarJugadas, incorporarAnalisis, type JugadaAnalizada } from '../nucleo/analisis'
import { BUENA, ERROR_GRAVE, ERROR_MENOR } from '../nucleo/evaluacion'
import type { Motor } from '../nucleo/motor'
import type { DatosPartida } from '../nucleo/partida'
import { enEspanol } from '../nucleo/piezas'
import { Cabecera } from './controles'
import { Grafica } from './Grafica'
import { ExplicarMas } from './ExplicarMas'
import { Tablero } from './Tablero'
import { INICIAL, secuencia } from './textos'

const signo = (j?: JugadaAnalizada) => (!j ? '' : j.perdida >= ERROR_GRAVE ? '??' : j.perdida >= ERROR_MENOR ? '?' : '')

export function PantallaAnalisis({ partida, obtenerMotor, alGuardar, alSalir, jugarDesde }: {
  partida: PartidaGuardada; obtenerMotor: () => Motor
  alGuardar: (id: string, d: DatosPartida) => void; alSalir: (p: PartidaGuardada) => void
  jugarDesde: (color: 'w' | 'b', jugadas: string[]) => void
}) {
  const [datos, setDatos] = useState(partida.datos)
  const [fallo, setFallo] = useState(false)
  const [n, setN] = useState(0)
  const total = datos.jugadas.length
  const posiciones = datos.analisis ?? []
  const completo = posiciones.length > total
  const pasos = useMemo(() => secuencia(INICIAL, datos.jugadas), [datos.jugadas])
  const jugadas = useMemo(() => evaluarJugadas(datos.jugadas, posiciones), [datos.jugadas, posiciones])
  const lista = useRef<HTMLOListElement>(null)

  useEffect(() => {
    if (completo) return
    let cancelado = false
    let ultimas = partida.datos.analisis ?? []
    const guardar = (d: DatosPartida) => alGuardar(partida.id, d)
    analizarPartida(
      obtenerMotor(), partida.datos.jugadas, ultimas,
      (p) => {
        ultimas = p
        setDatos((d) => ({ ...d, analisis: p }))
        // Se guarda a ratos para poder continuar si iOS cierra la aplicación.
        if (p.length % 10 === 0) guardar({ ...partida.datos, analisis: p })
      },
      () => cancelado,
    )
      .then((p) => {
        if (!p) return
        const d = incorporarAnalisis(partida.datos, p)
        guardar(d)
        setDatos(d)
      })
      .catch((e) => { console.error(e); if (!cancelado) setFallo(true) })
    return () => {
      if (ultimas.length <= partida.datos.jugadas.length && ultimas.length) guardar({ ...partida.datos, analisis: ultimas })
      cancelado = true
    }
    // El análisis arranca una vez por visita; `partida` no cambia mientras la pantalla está abierta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const el = lista.current?.children[n - 1] as HTMLElement | undefined
    if (el) lista.current!.scrollTo({ left: el.offsetLeft - lista.current!.clientWidth / 2 + el.clientWidth / 2 })
  }, [n])

  const j = n > 0 ? jugadas[n - 1] : undefined
  const errores = jugadas.flatMap((x, i) => (i >= (datos.desde ?? 0) && x.color === datos.color && x.perdida >= ERROR_MENOR ? [i + 1] : []))
  const siguiente = errores.find((i) => i > n) ?? errores[0]
  const aqui = j && j.perdida > BUENA && j.mejor.length > 0 ? n - 1 : n
  const terminada = useMemo(() => new Chess(pasos[aqui].fen).isGameOver(), [pasos, aqui])
  const mala = j && j.perdida > BUENA && j.mejor.length > 0

  return (
    <>
      <Cabecera titulo="Análisis" atras={() => alSalir({ ...partida, datos })} />
      <main className="partida analisis">
        <Tablero
          fen={mala ? j.fen : pasos[n].fen} ultima={mala ? null : pasos[n].uci} orientacion={datos.color}
          flechas={mala ? [{ uci: j.uci, tipo: 'mala' }, { uci: j.mejor[0], tipo: 'mejor' }] : []}
        />
        <div className="lado">
          <ol className="tira tocable" ref={lista} aria-label="Jugadas">
            {pasos.slice(1).map((p, i) => (
              <li key={i}>
                <button type="button" className={i + 1 === n ? 'actual' : ''} aria-current={i + 1 === n || undefined} onClick={() => setN(i + 1)}>
                  {p.texto}{signo(jugadas[i])}
                </button>
              </li>
            ))}
          </ol>
          <div className="maestro" aria-live="polite"><Comentario j={j} n={n} mia={j?.color === datos.color} errores={errores.length} completo={completo} /></div>
          {j && (j.color === datos.color
            ? <ExplicarMas fen={j.fen} yo={datos.color} jugada={{ ...j, mostrarMejor: true }} />
            : !new Chess(pasos[n].fen).isGameOver() && <ExplicarMas fen={pasos[n].fen} yo={datos.color} />)}
          <div className="acciones">
            <button type="button" disabled={n === 0} onClick={() => setN(n - 1)}>Atrás</button>
            <button type="button" disabled={n === total} onClick={() => setN(n + 1)}>Adelante</button>
            <button type="button" className="principal" disabled={!errores.length || (errores.length === 1 && siguiente === n)} onClick={() => setN(siguiente)}>
              Siguiente error mío
            </button>
          </div>
          <button type="button" disabled={terminada} onClick={() => jugarDesde(datos.color, datos.jugadas.slice(0, aqui))}>Jugar desde aquí</button>
          {!completo && (fallo
            ? <p role="alert">Stockfish dejó de responder. Vuelve a abrir la aplicación para continuar el análisis.</p>
            : <label className="progreso">Analizando {posiciones.length} de {total + 1} posiciones<progress max={total + 1} value={posiciones.length} /></label>)}
          <Grafica jugadas={jugadas} total={total} actual={n} color={datos.color} ir={setN} />
        </div>
      </main>
    </>
  )
}

function Comentario({ j, n, mia, errores, completo }: { j?: JugadaAnalizada; n: number; mia: boolean; errores: number; completo: boolean }) {
  if (n === 0) {
    if (!completo) return <p className="tenue">Puedes recorrer la partida mientras se analiza.</p>
    return <p>{errores === 0 ? 'No tuviste errores en esta partida.' : `Tuviste ${errores} ${errores === 1 ? 'error' : 'errores'} en esta partida.`}</p>
  }
  if (!j) return <p className="tenue">Esta jugada todavía no está analizada.</p>
  const san = enEspanol(j.san)
  if (j.perdida <= BUENA) return <p><b>{san}</b> es {j.mejor[0] === j.uci ? 'la mejor jugada' : 'una buena jugada'}.</p>
  const mejor = j.mejor.length ? secuencia(j.fen, j.mejor.slice(0, 1))[1]?.texto.replace(/^\S+ /, '') : null
  const grado = j.perdida >= ERROR_GRAVE ? 'un error grave' : j.perdida >= ERROR_MENOR ? 'un error menor' : 'jugable, aunque había algo mejor'
  return (
    <>
      <p><b>{san}</b> es {grado}{mia ? '' : ' del rival'}.{mejor && ` La mejor era ${mejor}.`}</p>
      {mia && j.perdida >= ERROR_MENOR && <p>{j.motivo?.texto ?? 'No tengo una explicación en palabras. Compara las dos flechas.'}</p>}
    </>
  )
}
