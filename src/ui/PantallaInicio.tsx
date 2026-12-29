import type { ReactNode } from 'react'
import type { Ajustes, PartidaGuardada } from '../datos'
import { APERTURAS, buscarApertura, presentar } from '../nucleo/aperturas'
import { enEspanol } from '../nucleo/piezas'
import { NIVEL_MAX, NIVEL_MIN } from '../nucleo/rival'
import { Cabecera, Interruptor, Opciones } from './controles'
import { Tablero } from './Tablero'
import { resultadoCorto } from './textos'

interface Props {
  ajustes: Ajustes
  partidas: PartidaGuardada[]
  cambiar: (c: Partial<Ajustes>) => void
  empezar: () => void
  sinConexion: boolean
  actualizar: (() => void) | null
  abrir: (p: PartidaGuardada) => void
  abrirAjustes: () => void
  /** Contenido del modo Repasar. */
  repaso: ReactNode
  /** Posiciones que toca repasar hoy. */
  porRepasar: number
}

const instalada = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const esIOS = () => /iPhone|iPad/.test(navigator.userAgent)

const dia = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function PantallaInicio({ ajustes, partidas, cambiar, empezar, sinConexion, actualizar, abrir, abrirAjustes, repaso, porRepasar }: Props) {
  const pendiente = partidas.find((p) => !p.datos.resultado)
  const terminadas = partidas.filter((p) => p.datos.resultado).slice(0, 20)
  return (
    <>
      <Cabecera titulo="Entrenador de ajedrez" accion={<button type="button" className="plano" onClick={abrirAjustes}>Ajustes</button>} />
      <main className="columna">
        {actualizar && <p className="nota">Hay una versión nueva. <button type="button" onClick={actualizar}>Actualizar</button></p>}
        {!instalada() && esIOS() && (
          <p className="nota">Para usarla sin internet, toca <b>Compartir</b> en Safari y luego <b>Añadir a pantalla de inicio</b>.</p>
        )}
        {pendiente && (
          <button type="button" className="fila-partida pendiente" onClick={() => abrir(pendiente)}>
            <b>Continuar la partida</b>
            <span>Jugada {Math.floor(pendiente.datos.jugadas.length / 2) + 1}, con {pendiente.datos.color === 'w' ? 'blancas' : 'negras'}</span>
          </button>
        )}
        <Opciones
          titulo="Qué quieres hacer" valor={ajustes.modo} alCambiar={(modo) => cambiar({ modo })}
          opciones={[['libre', 'Practicar'], ['aperturas', 'Aperturas'], ['repaso', porRepasar ? `Repasar (${porRepasar})` : 'Repasar']]}
        />
        {ajustes.modo === 'repaso' ? repaso : <section aria-labelledby="nueva">
          <h2 id="nueva">{ajustes.modo === 'aperturas' ? 'Practicar una apertura' : 'Nueva partida con el maestro'}</h2>
          {ajustes.modo === 'aperturas' && <ElegirApertura ajustes={ajustes} cambiar={cambiar} />}
          <Opciones
            titulo="Juegas con" valor={ajustes.color} alCambiar={(color) => cambiar({ color })}
            opciones={[['w', 'Blancas'], ['b', 'Negras'], ['azar', 'Al azar']]}
          />
          <div className="campo">
            <label htmlFor="nivel">Nivel del rival <output>{ajustes.nivel}</output></label>
            <input
              id="nivel" type="range" min={NIVEL_MIN} max={NIVEL_MAX} step={10} value={ajustes.nivel}
              onChange={(e) => cambiar({ nivel: Number(e.target.value) })}
            />
          </div>
          <Interruptor
            texto="Ajustar el nivel según mis resultados" activo={!ajustes.nivelFijo} alCambiar={(v) => cambiar({ nivelFijo: !v })}
          />
          <Interruptor texto="Detenerme en errores graves" activo={ajustes.pausas} alCambiar={(pausas) => cambiar({ pausas })} />
          <Interruptor texto="Comentar cada jugada" activo={ajustes.comentarios} alCambiar={(comentarios) => cambiar({ comentarios })} />
          <button type="button" className="principal ancho" onClick={empezar}>Jugar</button>
        </section>}
        {ajustes.modo !== 'repaso' && terminadas.length > 0 && (
          <section aria-labelledby="anteriores">
            <h2 id="anteriores">Partidas anteriores</h2>
            <ul className="lista">
              {terminadas.map((p) => (
                <li key={p.id}>
                  <button type="button" className="fila-partida" onClick={() => abrir(p)}>
                    <b>{resultadoCorto(p.datos.resultado!)}</b>
                    <span>{dia.format(new Date(p.fecha))}, {buscarApertura(p.datos.apertura)?.nombre ?? (p.datos.desde ? 'desde una posición' : `rival de ${p.datos.nivel}`)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {sinConexion && <p className="pie">Ya puedes jugar sin internet.</p>}
      </main>
    </>
  )
}

function ElegirApertura({ ajustes, cambiar }: { ajustes: Ajustes; cambiar: (c: Partial<Ajustes>) => void }) {
  const a = buscarApertura(ajustes.apertura) ?? APERTURAS[0]
  const { fen, sanes, ultima } = presentar(a)
  const jugadas = sanes.map((s, i) => `${i % 2 ? '' : `${i / 2 + 1}. `}${enEspanol(s)}`).join(' ')
  const mia = ajustes.color === a.de
  return (
    <>
      <div className="campo">
        <label htmlFor="apertura">Apertura</label>
        <select id="apertura" value={a.id} onChange={(e) => cambiar({ apertura: e.target.value })}>
          {(['w', 'b'] as const).map((c) => (
            <optgroup key={c} label={c === 'w' ? 'La eligen las blancas' : 'La eligen las negras'}>
              {APERTURAS.filter((x) => x.de === c).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </optgroup>
          ))}
        </select>
      </div>
      <div className="apertura">
        <Tablero fen={fen} ultima={ultima} orientacion={ajustes.color === 'azar' ? a.de : ajustes.color} />
        <div>
          <p><b>{jugadas}</b></p>
          <p>{a.resumen}</p>
        </div>
      </div>
      <p className="tenue">
        {ajustes.color === 'azar' ? `A veces jugarás ${a.la} y a veces la jugará el rival.` : mia ? `Tú juegas ${a.la}.` : `El rival siempre juega ${a.la}.`}
      </p>
    </>
  )
}
