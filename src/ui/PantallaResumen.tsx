import { useMemo, useState } from 'react'
import type { PartidaGuardada } from '../datos'
import { analisisCompleto } from '../nucleo/analisis'
import { momentosClave } from '../nucleo/partida'
import { enEspanol } from '../nucleo/piezas'
import { Cabecera, Opciones } from './controles'
import { ExplicarMas } from './ExplicarMas'
import { Tablero } from './Tablero'
import { resultadoLargo, secuencia } from './textos'

export function PantallaResumen({ partida: { datos }, alSalir, otra, analizar }: {
  partida: PartidaGuardada; alSalir: () => void; otra: () => void; analizar: () => void
}) {
  const momentos = useMemo(() => momentosClave(datos), [datos])
  const [n, setN] = useState(0)
  const [linea, setLinea] = useState<'tuya' | 'mejor'>('tuya')
  const [paso, setPaso] = useState(0)
  const m = momentos[n]
  const pasos = useMemo(() => (m ? secuencia(m.fen, linea === 'tuya' ? [m.uci, ...m.respuesta] : m.mejor) : []), [m, linea])
  const ir = (i: number) => { setN(i); setLinea('tuya'); setPaso(0) }
  const analizada = analisisCompleto(datos)
  const textoAnalizar = analizada ? 'Ver la partida analizada' : datos.analisis?.length ? 'Continuar el análisis' : 'Analizar la partida'
  const graves = datos.revisiones.filter((r) => r.perdida >= 20).length

  return (
    <>
      <Cabecera titulo={resultadoLargo(datos.resultado!)} atras={alSalir} />
      {!m ? (
        <main className="columna">
          <p>
            {analizada || (datos.pausas && datos.jugadas.length > 0)
              ? 'No hubo errores que comentar en esta partida.'
              : 'Analiza la partida para ver tus errores y las mejores jugadas.'}
          </p>
          {datos.jugadas.length > 0 && <button type="button" className="principal ancho" onClick={analizar}>{textoAnalizar}</button>}
          <button type="button" className="ancho" onClick={otra}>Jugar otra partida</button>
        </main>
      ) : (
        <main className="partida">
          <Tablero
            fen={pasos[paso].fen} ultima={pasos[paso].uci} orientacion={datos.color}
            flechas={paso === 0 ? [{ uci: m.uci, tipo: 'mala' }, { uci: m.mejor[0], tipo: 'mejor' }] : []}
          />
          <div className="lado">
            <h2>Momento {n + 1} de {momentos.length}</h2>
            <div className="maestro">
              <p>
                <b>Jugaste {enEspanol(m.san)}</b> y tu probabilidad de ganar bajó de {Math.round(m.antes)} % a {Math.max(0, Math.round(m.antes - m.perdida))} %.
                {m.corregida && ' Lo corregiste en la pausa.'}
              </p>
              <p>{m.motivo?.texto ?? 'No tengo una explicación en palabras. Recorre la secuencia para ver qué pasa.'}</p>
            </div>
            <ExplicarMas fen={m.fen} yo={datos.color} jugada={{ ...m, mostrarMejor: true }} />
            <Opciones
              titulo="Secuencia" valor={linea} alCambiar={(l) => { setLinea(l); setPaso(0) }}
              opciones={[['tuya', 'Tu jugada'], ['mejor', 'La mejor']]}
            />
            <ol className="tira">{pasos.slice(1).map((p, i) => <li key={i} className={i + 1 === paso ? 'actual' : ''}>{p.texto}</li>)}</ol>
            <div className="acciones">
              <button type="button" disabled={paso === 0} onClick={() => setPaso(paso - 1)}>Atrás</button>
              <button type="button" disabled={paso >= pasos.length - 1} onClick={() => setPaso(paso + 1)}>Adelante</button>
              {n + 1 < momentos.length
                ? <button type="button" className="principal" onClick={() => ir(n + 1)}>Siguiente momento</button>
                : <button type="button" className="principal" onClick={otra}>Jugar otra partida</button>}
            </div>
            {datos.jugadas.length > 0 && <button type="button" className="ancho" onClick={analizar}>{textoAnalizar}</button>}
            <p className="tenue">
              {graves === 0 ? 'No hubo errores graves.' : `${graves === 1 ? 'Un error grave guardado' : `${graves} errores graves guardados`} para el repaso.`}
            </p>
          </div>
        </main>
      )}
    </>
  )
}
