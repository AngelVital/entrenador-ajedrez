import { useCallback, useEffect, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import {
  guardarAjustes, guardarAnalisisReal, guardarPartida, leerAjustes, leerPartidas, leerPosiciones, leerReales,
  type Ajustes, type PartidaGuardada, type PosicionGuardada, type RealGuardada,
} from '../datos'
import type { Motor } from '../nucleo/motor'
import { nuevoNivel, partidaNueva, type DatosPartida } from '../nucleo/partida'
import { pendientes } from '../nucleo/repaso'
import { EstadoStockfish } from './EstadoStockfish'
import { PantallaAjustes } from './PantallaAjustes'
import { motorDelNavegador } from './motorDelNavegador'
import { PantallaAnalisis } from './PantallaAnalisis'
import { PantallaInicio } from './PantallaInicio'
import { PantallaPartida } from './PantallaPartida'
import { InicioRepaso } from './InicioRepaso'
import { PantallaRepaso } from './PantallaRepaso'
import { useAnalizador } from './useAnalizador'
import { PantallaResumen } from './PantallaResumen'

type Pantalla = { tipo: 'inicio' } | { tipo: 'ajustes' } 
  | { tipo: 'partida' | 'resumen' | 'analisis' | 'real'; partida: PartidaGuardada }
  | { tipo: 'repaso'; posiciones: PosicionGuardada[] }

export function App() {
  const [ajustes, setAjustes] = useState<Ajustes | null>(null)
  const [partidas, setPartidas] = useState<PartidaGuardada[]>([])
  const [pantalla, setPantalla] = useState<Pantalla>({ tipo: 'inicio' })
  const [aviso, setAviso] = useState<string | null>(null)
  const motor = useRef<Motor | null>(null)
  const { offlineReady: [sinConexion], needRefresh: [hayVersion], updateServiceWorker } = useRegisterSW({ immediate: true })

  const [reales, setReales] = useState<RealGuardada[]>([])
  const [posiciones, setPosiciones] = useState<PosicionGuardada[]>([])
  const recargar = useCallback(async () => {
    const [p, r, x] = await Promise.all([leerPartidas(), leerReales(), leerPosiciones()])
    setPartidas(p); setReales(r); setPosiciones(x)
  }, [])
  useEffect(() => {
    leerAjustes()
      .then(async (a) => { setAjustes(a); await recargar() })
      .catch(() => setAviso('No se pueden guardar datos en este navegador. Prueba fuera del modo privado.'))
    // iOS suele concederlo cuando la app está en la pantalla de inicio.
    void navigator.storage?.persist?.()
  }, [recargar])

  const cambiar = (c: Partial<Ajustes>) => {
    if (!ajustes) return
    const a = { ...ajustes, ...c }
    setAjustes(a)
    guardarAjustes(a).catch(() => setAviso('No se pudieron guardar los ajustes.'))
  }
  const obtenerMotor = useCallback(() => (motor.current ??= motorDelNavegador()), [])
  // Arranca desde el inicio para que esté listo al empezar la partida.
  useEffect(() => void obtenerMotor(), [obtenerMotor])

  const alGuardar = useCallback((id: string, d: DatosPartida) => {
    guardarPartida(id, d).catch(() => setAviso('No se pudo guardar la partida. Puede faltar espacio en el dispositivo.'))
  }, [])

  useEffect(() => { scrollTo(0, 0) }, [pantalla])
  const alGuardarReal = useCallback((id: string, d: DatosPartida) => {
    guardarAnalisisReal(id, d).catch(() => setAviso('No se pudo guardar el análisis. Puede faltar espacio en el dispositivo.'))
  }, [])
  const avance = useAnalizador(
    pantalla.tipo === 'repaso' || (pantalla.tipo === 'inicio' && ajustes?.modo === 'repaso'), reales, obtenerMotor(), recargar,
  )

  if (!ajustes) return aviso ? <p className="aviso" role="alert">{aviso}</p> : null

  const abrirPartida = (datos: DatosPartida) =>
    setPantalla({ tipo: 'partida', partida: { id: crypto.randomUUID(), fecha: new Date().toISOString(), datos } })
  const jugarDesde = (color: 'w' | 'b', jugadas: string[]) =>
    abrirPartida(partidaNueva(color, ajustes.nivel, ajustes.comentarios, ajustes.pausas, { jugadas, desde: jugadas.length || undefined }))
  const empezar = () => {
    const color = ajustes.color === 'azar' ? (Math.random() < 0.5 ? 'w' : 'b') : ajustes.color
    abrirPartida(partidaNueva(color, ajustes.nivel, ajustes.comentarios, ajustes.pausas, ajustes.modo === 'aperturas' ? { apertura: ajustes.apertura } : {}))
  }
  const volver = () => {
    void recargar()
    setPantalla({ tipo: 'inicio' })
  }
  const terminar = (partida: PartidaGuardada) => {
    if (!ajustes.nivelFijo) cambiar({ nivel: nuevoNivel(ajustes.nivel, partida.datos) })
    setPantalla({ tipo: 'resumen', partida })
  }

  return (
    <div className="app" data-tema={ajustes.tema}>
      <EstadoStockfish motor={obtenerMotor()} />
      {aviso && <p className="aviso" role="alert">{aviso} <button type="button" onClick={() => setAviso(null)}>Cerrar</button></p>}
      {pantalla.tipo === 'inicio' && (
        <PantallaInicio
          ajustes={ajustes} partidas={partidas} cambiar={cambiar} empezar={empezar} sinConexion={sinConexion}
          actualizar={hayVersion ? () => void updateServiceWorker(true) : null}
          abrir={(p) => setPantalla({ tipo: p.datos.resultado ? 'resumen' : 'partida', partida: p })}
          abrirAjustes={() => setPantalla({ tipo: 'ajustes' })}
          porRepasar={pendientes(posiciones).length}
          repaso={
            <InicioRepaso
              ajustes={ajustes} cambiar={cambiar} reales={reales} posiciones={posiciones} avance={avance} recargar={recargar}
              repasar={(p) => setPantalla({ tipo: 'repaso', posiciones: p })}
              abrirReal={(r) => setPantalla({ tipo: 'real', partida: r })}
            />
          }
        />
      )}
      {pantalla.tipo === 'partida' && (
        <PantallaPartida
          key={pantalla.partida.id} partida={pantalla.partida} obtenerMotor={obtenerMotor} ajustes={ajustes} cambiar={cambiar}
          alGuardar={alGuardar} alSalir={volver} alTerminar={terminar}
        />
      )}
      {pantalla.tipo === 'resumen' && (
        <PantallaResumen
          key={pantalla.partida.id} partida={pantalla.partida} alSalir={volver} otra={empezar}
          analizar={() => setPantalla({ tipo: 'analisis', partida: pantalla.partida })}
        />
      )}
      {pantalla.tipo === 'analisis' && (
        <PantallaAnalisis
          key={pantalla.partida.id} partida={pantalla.partida} obtenerMotor={obtenerMotor} alGuardar={alGuardar}
          alSalir={(partida) => setPantalla({ tipo: 'resumen', partida })} jugarDesde={jugarDesde}
        />
      )}
      {pantalla.tipo === 'real' && (
        <PantallaAnalisis
          key={pantalla.partida.id} partida={pantalla.partida} obtenerMotor={obtenerMotor} alGuardar={alGuardarReal}
          alSalir={volver} jugarDesde={jugarDesde}
        />
      )}
      {pantalla.tipo === 'repaso' && (
        <PantallaRepaso posiciones={pantalla.posiciones} motor={obtenerMotor()} alSalir={volver} jugarDesde={jugarDesde} />
      )}
      {pantalla.tipo === 'ajustes' && (
        <PantallaAjustes motor={obtenerMotor()} ajustes={ajustes} cambiar={cambiar} alSalir={volver} alRestaurar={recargar} />
      )}
    </div>
  )
}
