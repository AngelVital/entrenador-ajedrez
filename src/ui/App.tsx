import { useCallback, useEffect, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { guardarAjustes, guardarPartida, leerAjustes, leerPartidas, type Ajustes, type PartidaGuardada } from '../datos'
import { motorDelNavegador, type Motor } from '../nucleo/motor'
import { nuevoNivel, partidaNueva, type DatosPartida } from '../nucleo/partida'
import { EstadoStockfish } from './EstadoStockfish'
import { PantallaAjustes } from './PantallaAjustes'
import { PantallaAnalisis } from './PantallaAnalisis'
import { PantallaInicio } from './PantallaInicio'
import { PantallaPartida } from './PantallaPartida'
import { PantallaResumen } from './PantallaResumen'

type Pantalla = { tipo: 'inicio' } | { tipo: 'ajustes' } | { tipo: 'partida' | 'resumen' | 'analisis'; partida: PartidaGuardada }

export function App() {
  const [ajustes, setAjustes] = useState<Ajustes | null>(null)
  const [partidas, setPartidas] = useState<PartidaGuardada[]>([])
  const [pantalla, setPantalla] = useState<Pantalla>({ tipo: 'inicio' })
  const [aviso, setAviso] = useState<string | null>(null)
  const [errorDeRegistro, setErrorDeRegistro] = useState<string | null>(null)
  const motor = useRef<Motor | null>(null)
  const { offlineReady: [sinConexion], needRefresh: [hayVersion], updateServiceWorker } = useRegisterSW({ onRegisterError: (e: Error) => setErrorDeRegistro(`${e?.name}, ${e?.message}`) })

  const recargar = useCallback(async () => setPartidas(await leerPartidas()), [])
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

  if (!ajustes) return aviso ? <p className="aviso" role="alert">{aviso}</p> : null

  const empezar = () => {
    const color = ajustes.color === 'azar' ? (Math.random() < 0.5 ? 'w' : 'b') : ajustes.color
    const datos = partidaNueva(color, ajustes.nivel, ajustes.comentarios, ajustes.pausas)
    setPantalla({ tipo: 'partida', partida: { id: crypto.randomUUID(), fecha: new Date().toISOString(), datos } })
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
      <EstadoStockfish motor={obtenerMotor()} errorDeRegistro={errorDeRegistro} />
      {aviso && <p className="aviso" role="alert">{aviso} <button type="button" onClick={() => setAviso(null)}>Cerrar</button></p>}
      {pantalla.tipo === 'inicio' && (
        <PantallaInicio
          ajustes={ajustes} partidas={partidas} cambiar={cambiar} empezar={empezar} sinConexion={sinConexion}
          actualizar={hayVersion ? () => void updateServiceWorker(true) : null}
          abrir={(p) => setPantalla({ tipo: p.datos.resultado ? 'resumen' : 'partida', partida: p })}
          abrirAjustes={() => setPantalla({ tipo: 'ajustes' })}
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
          alSalir={(partida) => setPantalla({ tipo: 'resumen', partida })}
        />
      )}
      {pantalla.tipo === 'ajustes' && (
        <PantallaAjustes motor={obtenerMotor()} ajustes={ajustes} cambiar={cambiar} alSalir={volver} alRestaurar={recargar} />
      )}
    </div>
  )
}
