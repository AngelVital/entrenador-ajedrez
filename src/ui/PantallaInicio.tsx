import type { Ajustes, PartidaGuardada } from '../datos'
import { NIVEL_MAX, NIVEL_MIN } from '../nucleo/rival'
import { Cabecera, Interruptor, Opciones } from './controles'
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
}

const instalada = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const esIOS = () => /iPhone|iPad/.test(navigator.userAgent)

const dia = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function PantallaInicio({ ajustes, partidas, cambiar, empezar, sinConexion, actualizar, abrir, abrirAjustes }: Props) {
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
        <section aria-labelledby="nueva">
          <h2 id="nueva">Nueva partida con el maestro</h2>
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
        </section>
        {terminadas.length > 0 && (
          <section aria-labelledby="anteriores">
            <h2 id="anteriores">Partidas anteriores</h2>
            <ul className="lista">
              {terminadas.map((p) => (
                <li key={p.id}>
                  <button type="button" className="fila-partida" onClick={() => abrir(p)}>
                    <b>{resultadoCorto(p.datos.resultado!)}</b>
                    <span>{dia.format(new Date(p.fecha))}, rival de {p.datos.nivel}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {sinConexion && <p className="pie">Todo está descargado. Ya puedes jugar sin internet.</p>}
      </main>
    </>
  )
}
