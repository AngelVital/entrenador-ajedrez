import { useMemo, useRef, useState, type FormEvent } from 'react'
import { guardarReales, type Ajustes, type PosicionGuardada, type RealGuardada } from '../datos'
import { ErrorAlImportar, leerPgn, traerDeChessCom, type PartidaReal } from '../nucleo/importar'
import { adelantar, agenda, cuando, DOMINADA, pendientes } from '../nucleo/repaso'
import { fechaCorta, PUNTOS } from './textos'
import type { AvanceAnalisis } from './useAnalizador'

const POR_VEZ = 20
/** Posiciones por sesión: pocas y a menudo funciona mejor que muchas de golpe. */
const SESION = 10

export function InicioRepaso({ ajustes, cambiar, reales, posiciones, avance, recargar, repasar, abrirReal }: {
  ajustes: Ajustes; cambiar: (c: Partial<Ajustes>) => void
  reales: RealGuardada[]; posiciones: PosicionGuardada[]; avance: AvanceAnalisis | null
  recargar: () => Promise<void>; repasar: (p: PosicionGuardada[]) => void; abrirReal: (r: RealGuardada) => void
}) {
  const [usuario, setUsuario] = useState(ajustes.usuario ?? '')
  const [estado, setEstado] = useState<{ texto: string; mal?: boolean } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const archivo = useRef<HTMLInputElement>(null)
  const cola = useMemo(() => pendientes(posiciones), [posiciones])
  const dias = useMemo(() => agenda(posiciones), [posiciones])
  const dominadas = posiciones.filter((p) => (p.repaso?.aciertos ?? 0) >= DOMINADA).length

  const importar = async (obtener: (conocidas: Set<string>) => Promise<PartidaReal[]>) => {
    setOcupado(true)
    setEstado({ texto: 'Trayendo partidas…' })
    try {
      const nuevas = await obtener(new Set(reales.map((r) => r.id)))
      await guardarReales(nuevas)
      await recargar()
      setEstado({ texto: nuevas.length === 0 ? 'No hay partidas nuevas.' : nuevas.length === 1 ? 'Se añadió 1 partida.' : `Se añadieron ${nuevas.length} partidas.` })
    } catch (e) {
      setEstado({ texto: e instanceof ErrorAlImportar ? e.message : 'No se pudieron leer las partidas.', mal: true })
    } finally {
      setOcupado(false)
    }
  }
  const traer = (e: FormEvent) => {
    e.preventDefault()
    const nombre = usuario.trim()
    if (!nombre) return setEstado({ texto: 'Escribe tu usuario de Chess.com.', mal: true })
    cambiar({ usuario: nombre })
    void importar((c) => traerDeChessCom(nombre, c, POR_VEZ))
  }

  return (
    <>
      {posiciones.length > 0 && (
        <section>
          <p>
            {cola.length === 0 ? 'No tienes posiciones pendientes hoy.' : cola.length === 1 ? 'Tienes 1 posición pendiente.' : `Tienes ${cola.length} posiciones pendientes.`}
            {dominadas > 0 && ` Dominas ${dominadas}.`}
          </p>
          <button type="button" className="principal ancho" onClick={() => repasar((cola.length ? cola : adelantar(posiciones)).slice(0, SESION))}>
            {cola.length > SESION ? `Repasar ${SESION} ahora` : cola.length ? 'Repasar ahora' : 'Repasar de todas formas'}
          </button>
          {dias.length > 0 && (
            <>
              <h2>Próximos repasos</h2>
              <ul className="agenda">
                {dias.slice(0, 5).map(([d, n]) => (
                  <li key={d}><span>{cuando(d).replace(/^./, (c) => c.toUpperCase())}</span><span>{n === 1 ? '1 posición' : `${n} posiciones`}</span></li>
                ))}
              </ul>
            </>
          )}
          <p className="tenue">Encuentra la jugada antes de ver la respuesta. Si aciertas, la posición vuelve a los 3, 7 y 21 días. Si fallas, vuelve mañana.</p>
        </section>
      )}
      {posiciones.length === 0 && (
        <p>Trae tus partidas de Chess.com. La aplicación busca tus errores graves y te pone otra vez en esas posiciones.</p>
      )}
      {avance && (
        <label className="progreso">
          Analizando tus partidas: {avance.faltan === 1 ? 'queda 1' : `quedan ${avance.faltan}`}. Mantén esta pantalla abierta.
          <progress max={100} value={avance.porcentaje} />
        </label>
      )}
      <form onSubmit={traer} className="formulario">
        <div className="campo">
          <label htmlFor="usuario">Tu usuario de Chess.com</label>
          <input
            id="usuario" type="text" value={usuario} onChange={(e) => setUsuario(e.target.value)}
            autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username"
          />
        </div>
        <button type="submit" className={`ancho ${posiciones.length ? '' : 'principal'}`} disabled={ocupado}>
          {reales.length ? 'Traer partidas nuevas' : `Traer mis últimas ${POR_VEZ} partidas`}
        </button>
        <button type="button" className="ancho" disabled={ocupado} onClick={() => archivo.current?.click()}>Importar un archivo PGN</button>
        <input
          ref={archivo} type="file" accept=".pgn,text/plain,application/x-chess-pgn" hidden aria-label="Archivo PGN"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void importar(async (c) => leerPgn(await f.text(), usuario.trim() || null, c, POR_VEZ))
          }}
        />
        <p role={estado?.mal ? 'alert' : 'status'}>{estado?.texto}</p>
      </form>
      {reales.length > 0 && (
        <section aria-labelledby="reales">
          <h2 id="reales">Tus partidas reales</h2>
          <ul className="lista">
            {reales.slice(0, 40).map((r) => (
              <li key={r.id}>
                <button type="button" className="fila-partida" onClick={() => abrirReal(r)}>
                  <b>{PUNTOS[r.puntos]} contra {r.rival}</b>
                  <span>{fechaCorta(r.fecha)}, {r.analizada ? errores(r) : 'sin analizar'}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

const errores = (r: RealGuardada) => {
  const n = r.datos.revisiones.filter((x) => x.perdida >= 20).length
  return n === 0 ? 'sin errores graves' : n === 1 ? '1 error grave' : `${n} errores graves`
}
