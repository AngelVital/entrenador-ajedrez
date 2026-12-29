import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { NOMBRE } from '../nucleo/piezas'
import { Pieza } from './Pieza'

interface Props {
  fen: string
  orientacion: Color
  /** Color que puede mover, o null si el tablero solo se mira. */
  mueve?: Color | null
  ultima?: string | null
  casillas?: string[]
  flechas?: { uci: string; tipo: 'mejor' | 'mala' }[]
  alMover?: (uci: string) => void
}

const COLUMNAS = 'abcdefgh'
const UMBRAL_ARRASTRE = 6

export function Tablero({ fen, orientacion, mueve = null, ultima, casillas = [], flechas = [], alMover }: Props) {
  const juego = useMemo(() => new Chess(fen), [fen])
  const [elegida, setElegida] = useState<Square | null>(null)
  const [arrastre, setArrastre] = useState<{ de: Square; x: number; y: number; sobre: Square | null } | null>(null)
  const [corona, setCorona] = useState<{ de: Square; a: Square } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const gesto = useRef<{ de: Square; x: number; y: number; yaElegida: boolean; movido: boolean } | null>(null)

  useEffect(() => {
    setElegida(null); setArrastre(null); setCorona(null); gesto.current = null
  }, [fen, mueve])

  const activa = arrastre?.de ?? elegida
  const destinos = useMemo(
    () => new Set(activa ? juego.moves({ square: activa, verbose: true }).map((m) => m.to as string) : []),
    [activa, juego],
  )
  const enJaque = juego.isCheck() ? juego.findPiece({ type: 'k', color: juego.turn() })[0] : null
  const filas = orientacion === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8]
  const cols = orientacion === 'w' ? [...COLUMNAS] : [...COLUMNAS].reverse()

  const casillaEn = (x: number, y: number): Square | null => {
    const r = ref.current!.getBoundingClientRect()
    const c = Math.floor(((x - r.left) / r.width) * 8)
    const f = Math.floor(((y - r.top) / r.height) * 8)
    return c < 0 || c > 7 || f < 0 || f > 7 ? null : (`${cols[c]}${filas[f]}` as Square)
  }
  const mia = (s: Square | null) => s !== null && mueve !== null && juego.get(s)?.color === mueve

  const intentar = (de: Square, a: Square) => {
    const m = juego.moves({ square: de, verbose: true }).filter((x) => x.to === a)
    if (!m.length) return false
    if (m[0].promotion) setCorona({ de, a })
    else alMover?.(de + a)
    setElegida(null)
    return true
  }

  const alBajar = (e: PointerEvent) => {
    if (!mueve || corona || !e.isPrimary || e.button !== 0) return
    const s = casillaEn(e.clientX, e.clientY)
    if (!s) return
    if (elegida && s !== elegida && intentar(elegida, s)) return
    if (!mia(s)) return setElegida(null)
    ref.current!.setPointerCapture(e.pointerId)
    gesto.current = { de: s, x: e.clientX, y: e.clientY, yaElegida: s === elegida, movido: false }
    setElegida(s)
  }
  const alArrastrar = (e: PointerEvent) => {
    const g = gesto.current
    if (!g || !e.isPrimary) return
    if (!g.movido && Math.hypot(e.clientX - g.x, e.clientY - g.y) < UMBRAL_ARRASTRE) return
    g.movido = true
    const r = ref.current!.getBoundingClientRect()
    setArrastre({ de: g.de, x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100, sobre: casillaEn(e.clientX, e.clientY) })
  }
  const alSoltar = (e: PointerEvent) => {
    const g = gesto.current
    gesto.current = null
    setArrastre(null)
    if (!g) return
    const s = casillaEn(e.clientX, e.clientY)
    if (g.movido) {
      if (s) intentar(g.de, s)
      setElegida(null)
    } else if (g.yaElegida) setElegida(null)
  }
  const cancelar = () => {
    gesto.current = null
    setArrastre(null); setElegida(null)
  }
  // Teclado: Enter o espacio hacen lo mismo que tocar.
  const alActivar = (s: Square) => {
    if (elegida && intentar(elegida, s)) return
    setElegida(mia(s) && s !== elegida ? s : null)
  }

  const centro = (s: string) => ({ x: cols.indexOf(s[0]) * 12.5 + 6.25, y: filas.indexOf(Number(s[1])) * 12.5 + 6.25 })

  return (
    <div
      className="tablero" ref={ref} role="group" aria-label="Tablero"
      onPointerDown={alBajar} onPointerMove={alArrastrar} onPointerUp={alSoltar} onPointerCancel={cancelar}
    >
      {filas.map((f, y) =>
        cols.map((c, x) => {
          const s = `${c}${f}` as Square
          const p = juego.get(s)
          const clases = [
            'casilla', (x + y) % 2 ? 'oscura' : 'clara',
            ultima && (ultima.startsWith(s) || ultima.slice(2, 4) === s) && 'ultima',
            casillas.includes(s) && 'marcada', activa === s && 'elegida',
            destinos.has(s) && (p ? 'captura' : 'destino'), arrastre?.sobre === s && destinos.has(s) && 'encima',
            enJaque === s && 'jaque',
          ].filter(Boolean).join(' ')
          return (
            <button
              key={s} type="button" className={clases} data-casilla={s} tabIndex={mueve ? 0 : -1}
              aria-label={`${s}${p ? `, ${NOMBRE[p.type]} ${p.color === 'w' ? 'blanco' : 'negro'}` : ''}`}
              onKeyDown={(e) => {
                if (mueve && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); alActivar(s) }
              }}
            >
              {x === 0 && <i className="num">{f}</i>}
              {y === 7 && <i className="letra">{c}</i>}
              {p && arrastre?.de !== s && <Pieza tipo={p.type} color={p.color} />}
            </button>
          )
        }),
      )}
      {flechas.length > 0 && (
        <svg className="flechas" viewBox="0 0 100 100" aria-hidden="true">
          {flechas.map(({ uci, tipo }) => {
            const a = centro(uci.slice(0, 2)), b = centro(uci.slice(2, 4))
            const largo = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / largo, uy = (b.y - a.y) / largo
            const px = b.x - ux * 5, py = b.y - uy * 5
            return (
              <g key={uci + tipo} className={`flecha ${tipo}`}>
                <line x1={a.x + ux * 3} y1={a.y + uy * 3} x2={px} y2={py} />
                <path d={`M${b.x} ${b.y}L${px - uy * 3.2} ${py + ux * 3.2}L${px + uy * 3.2} ${py - ux * 3.2}z`} />
              </g>
            )
          })}
        </svg>
      )}
      {arrastre && (
        <div className="llevada" style={{ left: `${arrastre.x}%`, top: `${arrastre.y}%` }}>
          <Pieza tipo={juego.get(arrastre.de)!.type} color={juego.get(arrastre.de)!.color} />
        </div>
      )}
      {corona && (
        <div className="corona" role="dialog" aria-label="Elige la pieza" onPointerDown={(e) => e.stopPropagation()}>
          {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((t) => (
            <button key={t} type="button" aria-label={NOMBRE[t]} onClick={() => alMover?.(corona.de + corona.a + t)}>
              <Pieza tipo={t} color={mueve!} />
            </button>
          ))}
          <button type="button" className="cancelar" onClick={() => setCorona(null)}>Cancelar</button>
        </div>
      )}
    </div>
  )
}
