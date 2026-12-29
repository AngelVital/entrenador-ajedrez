import { useEffect, useState } from 'react'
import { guardarAnalisisReal, type RealGuardada } from '../datos'
import { analizarPartida, incorporarAnalisis } from '../nucleo/analisis'
import type { Motor } from '../nucleo/motor'

export interface AvanceAnalisis {
  /** Partidas por analizar, contando la actual. */
  faltan: number
  porcentaje: number
}

/** Analiza en segundo plano las partidas reales pendientes, de la más reciente a la más antigua. */
export function useAnalizador(activo: boolean, reales: RealGuardada[], motor: Motor, alTerminarUna: () => Promise<void>): AvanceAnalisis | null {
  const [porcentaje, setPorcentaje] = useState(0)
  const pendientes = reales.filter((r) => !r.analizada && r.datos.jugadas.length > 0)
  const actual = activo ? pendientes[0] : undefined
  useEffect(() => {
    if (!actual) return
    let cancelado = false, reloj = 0
    const { datos, id } = actual
    let ultimas = datos.analisis ?? []
    const total = datos.jugadas.length + 1
    const seguir = () => {
      analizarPartida(motor, datos.jugadas, ultimas, (p) => {
        ultimas = p
        if (cancelado) return
        setPorcentaje(Math.floor((p.length / total) * 100))
        if (p.length % 10 === 0) void guardarAnalisisReal(id, { ...datos, analisis: p })
      }, () => cancelado, 2000)
        .then(async (p) => {
          if (!p) return
          await guardarAnalisisReal(id, incorporarAnalisis(datos, p))
          await alTerminarUna()
        })
        // Stockfish puede no estar descargado todavía: se vuelve a intentar.
        .catch(() => { if (!cancelado) reloj = window.setTimeout(seguir, 5000) })
    }
    setPorcentaje(Math.floor((ultimas.length / total) * 100))
    seguir()
    return () => {
      cancelado = true
      clearTimeout(reloj)
      if (ultimas.length && ultimas.length < total) void guardarAnalisisReal(id, { ...datos, analisis: ultimas })
    }
    // Solo se reinicia al cambiar de partida; recargar la lista no debe interrumpir el análisis.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual?.id, motor])
  return actual ? { faltan: pendientes.length, porcentaje } : null
}
