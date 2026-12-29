import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Ajustes, PartidaGuardada } from '../datos'
import type { Motor } from '../nucleo/motor'
import { buscarApertura } from '../nucleo/aperturas'
import { Partida, type DatosPartida, type Vista } from '../nucleo/partida'
import { sinSolucion } from '../nucleo/explicacion'
import { enEspanol } from '../nucleo/piezas'
import { Cabecera, Interruptor } from './controles'
import { ElegirTema } from './ElegirTema'
import { ExplicarMas } from './ExplicarMas'
import { Tablero } from './Tablero'
import { esperaDelMotor, INICIAL, resultadoLargo, secuencia } from './textos'

interface Props {
  partida: PartidaGuardada
  obtenerMotor: () => Motor
  ajustes: Ajustes
  cambiar: (c: Partial<Ajustes>) => void
  alGuardar: (id: string, d: DatosPartida) => void
  alSalir: () => void
  alTerminar: (p: PartidaGuardada) => void
}

export function PantallaPartida({ partida, obtenerMotor, ajustes, cambiar, alGuardar, alSalir, alTerminar }: Props) {
  const motor = obtenerMotor()
  const estado = useSyncExternalStore(motor.suscribir, motor.leer)
  const [juego] = useState(() => new Partida(motor, partida.datos, { alGuardar: (d) => alGuardar(partida.id, d) }))
  const vista = useSyncExternalStore(juego.suscribir, juego.leer)
  const [confirma, setConfirma] = useState(false)
  const menu = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    juego.empezar()
    return () => juego.cerrar()
  }, [juego])

  const { datos, fase, pausa, pista } = vista
  const [tarda, setTarda] = useState(false)
  useEffect(() => {
    setTarda(false)
    if (fase !== 'revisando') return
    const t = setTimeout(() => setTarda(true), 4000)
    return () => clearTimeout(t)
  }, [fase])
  const jugadas = useMemo(() => secuencia(INICIAL, datos.jugadas).slice(1), [datos.jugadas])
  const tira = useRef<HTMLOListElement>(null)
  useEffect(() => { tira.current?.scrollTo({ left: tira.current.scrollWidth }) }, [jugadas])

  // Con los intentos agotados se vuelve a la posición anterior para comparar las dos jugadas.
  const tablero = pausa?.agotada
    ? { fen: pausa.fen, ultima: null, flechas: [{ uci: pausa.uci, tipo: 'mala' as const }, { uci: pausa.mejor[0], tipo: 'mejor' as const }] }
    : {
        fen: vista.fen, ultima: vista.ultima,
        flechas: pausa?.respuestaVisible && pausa.motivo?.tipo !== 'apertura' && pausa.respuesta[0]
          ? [{ uci: pausa.respuesta[0], tipo: 'mala' as const }]
          : pista?.flecha ? [{ uci: pista.flecha, tipo: 'mejor' as const }] : [],
      }

  return (
    <>
      <Cabecera
        titulo={buscarApertura(datos.apertura)?.nombre ?? `Rival de ${datos.nivel}`} atras={alSalir}
        accion={<button type="button" className="plano" onClick={() => { setConfirma(false); menu.current?.showModal() }}>Opciones</button>}
      />
      <main className="partida">
        <Tablero
          {...tablero} orientacion={datos.color} mueve={fase === 'pensando' ? datos.color : null}
          casillas={pista?.casillas} alMover={(uci) => void juego.jugar(uci)}
        />
        <div className="lado">
          <ol className="tira" ref={tira} hidden={fase === 'pausa'} aria-label="Jugadas">{jugadas.map((j, i) => <li key={i}>{j.texto}</li>)}</ol>
          <div className={`maestro ${fase === 'pausa' ? 'alerta' : ''}`} aria-live="polite"><Mensaje vista={vista} espera={esperaDelMotor(estado)} /></div>
          <div className="acciones">
            {fase === 'pausa' && pausa && !pausa.agotada && (
              <>
                <button type="button" className="principal" onClick={() => juego.repetir()}>Pensar otra vez</button>
                <button type="button" onClick={() => void juego.pedirPista()}>Dame una pista</button>
                {!pausa.respuestaVisible && <button type="button" onClick={() => juego.verRespuesta()}>{pausa.motivo?.tipo === 'apertura' ? 'Ver la línea' : 'Ver qué pasa'}</button>}
                <button type="button" onClick={() => void juego.mantener()}>Mantener jugada</button>
              </>
            )}
            {fase === 'pausa' && pausa?.agotada && (
              <>
                <button type="button" className="principal" onClick={() => void juego.jugarLaMejor()}>Jugar {enEspanol(secuencia(pausa.fen, pausa.mejor)[1].texto.replace(/^\S+ /, ''))}</button>
                <button type="button" onClick={() => void juego.mantener()}>Mantener jugada</button>
              </>
            )}
            {fase === 'pensando' && (!pista || pista.paso < 3) && (
              <button type="button" onClick={() => void juego.pedirPista()}>{pista ? 'Otra pista' : 'Dame una pista'}</button>
            )}
            {fase === 'pensando' && <ExplicarMas fen={vista.fen} yo={datos.color} />}
            {fase === 'pausa' && pausa && (pausa.agotada || pausa.respuestaVisible) && (
              <ExplicarMas fen={pausa.fen} yo={datos.color} jugada={{ ...pausa, mostrarMejor: pausa.agotada }} />
            )}
            {fase === 'fin' && (
              <button type="button" className="principal" onClick={() => alTerminar({ ...partida, datos })}>Ver el resumen</button>
            )}
            {fase === 'fallo' && <button type="button" className="principal" onClick={() => juego.reintentar()}>Reintentar</button>}
            {fase === 'revisando' && tarda && <button type="button" onClick={() => void juego.saltarRevision()}>Seguir sin revisar</button>}
          </div>
        </div>
      </main>
      <dialog ref={menu} className="hoja" aria-labelledby="opciones" onClick={(e) => e.target === menu.current && menu.current?.close()}>
        <div>
          <h2 id="opciones">Opciones</h2>
          <Interruptor
            texto="Comentar cada jugada" activo={datos.comentarios}
            alCambiar={(v) => { juego.ponerComentarios(v); cambiar({ comentarios: v }) }}
          />
          <Interruptor
            texto="Detenerme en errores graves" activo={datos.pausas}
            alCambiar={(v) => { juego.ponerPausas(v); cambiar({ pausas: v }) }}
          />
          <ElegirTema tema={ajustes.tema} alCambiar={(tema) => cambiar({ tema })} />
          {!datos.resultado && (confirma ? (
            <div className="confirmar">
              <p>La partida contará como derrota.</p>
              <button type="button" className="principal" onClick={() => { juego.abandonar(); menu.current?.close() }}>Sí, abandonar</button>
              <button type="button" onClick={() => setConfirma(false)}>Seguir jugando</button>
            </div>
          ) : <button type="button" className="ancho" onClick={() => setConfirma(true)}>Abandonar la partida</button>)}
          <button type="button" className="ancho" onClick={() => menu.current?.close()}>Cerrar</button>
        </div>
      </dialog>
    </>
  )
}

const SIN_PALABRAS = 'No tengo una explicación en palabras. Mira la jugada en el tablero.'

function Mensaje({ vista: { fase, datos, pausa, pista, comentarioTuyo, comentarioRival }, espera }: { vista: Vista; espera: string | null }) {
  if (fase === 'fin') return <p><b>{resultadoLargo(datos.resultado!)}.</b></p>
  if (fase === 'fallo') return <p><b>Stockfish dejó de responder.</b> La partida está guardada.</p>
  if (fase === 'pausa' && pausa) {
    if (pausa.motivo?.tipo === 'apertura') {
      const la = buscarApertura(datos.apertura)?.la ?? 'la línea'
      const grave = pausa.perdida >= 20
      return pausa.agotada || pausa.respuestaVisible
        ? <p><b>{enEspanol(pausa.san)} {grave ? 'es un error grave y se' : 'se'} sale de {la}.</b> {pausa.motivo.texto}</p>
        : <p><b>Espera: {enEspanol(pausa.san)} {grave ? 'es un error grave' : `se sale de ${la}`}.</b> ¿Recuerdas cómo sigue?</p>
    }
    if (pausa.agotada)
      return <p><b>{enEspanol(pausa.san)} también es un error grave.</b> {pausa.motivo?.texto ?? SIN_PALABRAS} La flecha azul marca la mejor jugada.</p>
    if (pausa.respuestaVisible)
      return <p><b>Esto es lo que falla.</b> {pausa.motivo ? sinSolucion(pausa.motivo, pausa.fen, pausa.mejor) : SIN_PALABRAS}</p>
    return <p><b>Espera: {enEspanol(pausa.san)} es un error grave.</b> El rival todavía no ha respondido. ¿Qué se te escapó?</p>
  }
  if (pista) return <p><b>Pista {pista.paso} de 3.</b> {pista.texto}</p>
  if (comentarioTuyo || comentarioRival)
    return <>{comentarioTuyo && <p>{comentarioTuyo}</p>}{comentarioRival && <p>{comentarioRival}</p>}</>
  if (espera && (fase === 'revisando' || fase === 'rival')) return <p className="tenue">{espera}</p>
  if (fase === 'revisando') return <p className="tenue">El maestro revisa tu jugada…</p>
  if (fase === 'rival') return <p className="tenue">El rival está pensando…</p>
  return <p className="tenue">Te toca, con {datos.color === 'w' ? 'blancas' : 'negras'}.</p>
}
