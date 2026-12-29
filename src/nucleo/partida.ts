import { Chess, type Color, type Move } from 'chess.js'
import { BUENA, ERROR_GRAVE, ERROR_MENOR, probabilidad } from './evaluacion'
import { comentarJugada, explicarAmenaza, explicarError, fenDeAmenaza, jugar, pistaGeneral, type Motivo } from './explicacion'
import type { PosicionAnalizada } from './analisis'
import { buscarApertura, situar, type Nodo } from './aperturas'
import type { Linea, Motor } from './motor'
import { enEspanol, NOMBRE } from './piezas'
import { jugadaDelRival } from './rival'

export type Fase = 'pensando' | 'revisando' | 'pausa' | 'rival' | 'fin' | 'fallo'

export interface Revision {
  fen: string
  uci: string
  san: string
  /** Puntos de probabilidad de ganar que pierde la jugada. */
  perdida: number
  antes: number
  mejor: string[]
  respuesta: string[]
  motivo: Motivo | null
  corregida: boolean
}

export interface Resultado {
  puntos: 0 | 0.5 | 1
  motivo: 'mate' | 'abandono' | 'ahogado' | 'repeticion' | 'material' | 'cincuenta'
}

/** Lo que se guarda. Con esto se puede reanudar una partida a medias. */
export interface DatosPartida {
  color: Color
  nivel: number
  comentarios: boolean
  /** Si es false, el maestro nunca detiene la partida. */
  pausas: boolean
  jugadas: string[]
  revisiones: Revision[]
  pistas: number
  resultado: Resultado | null
  /** Evaluación de cada posición, si se analizó al terminar. Puede estar a medias. */
  analisis?: PosicionAnalizada[]
  /** Apertura que se practica. El rival la sigue mientras tú también. */
  apertura?: string
  /** Jugadas ya puestas al empezar, cuando se parte de una posición de otra partida. */
  desde?: number
}

export interface Pista {
  paso: 1 | 2 | 3
  texto: string
  casillas: string[]
  flecha: string | null
}

export interface Vista {
  fase: Fase
  fen: string
  ultima: string | null
  datos: DatosPartida
  /** Jugada en pausa y, si ya se agotaron los intentos, la solución a la vista. */
  pausa: (Revision & { agotada: boolean; respuestaVisible: boolean }) | null
  pista: Pista | null
  comentarioTuyo: string | null
  comentarioRival: string | null
}

const NODOS = 150_000
/** Los avisos se confirman con más cálculo antes de interrumpir. */
const NODOS_CONFIRMAR = 400_000
const INTENTOS = 2
/** Topes de tiempo por análisis: en un teléfono lento importa más no hacer esperar. */
const MS_TURNO = 2500
const MS_REVISAR = 1500
const MS_CONFIRMAR = 2500

const SIN_REVISAR = 'Esta jugada pasó sin revisión.'

const puntosDe = (l: Linea) => probabilidad(l.cp)

export class Partida {
  private juego = new Chess()
  private oyentes = new Set<() => void>()
  private vista: Vista
  private analisis: Promise<Linea[]> | null = null
  private intentos = 0
  /** Identifica la revisión vigente, para ignorar una que llegue tarde. */
  private revisionActual = 0
  private cerrada = false

  constructor(
    private motor: Motor,
    private datos: DatosPartida,
    private opciones: { alGuardar?: (d: DatosPartida) => void; azar?: () => number; pausaRival?: number } = {},
  ) {
    for (const uci of datos.jugadas) this.mover(uci)
    this.vista = this.crearVista('pensando')
  }

  suscribir = (f: () => void) => {
    this.oyentes.add(f)
    return () => void this.oyentes.delete(f)
  }
  leer = () => this.vista

  empezar() {
    this.cerrada = false
    if (this.datos.resultado) this.poner({ fase: 'fin' })
    else void this.siguienteTurno()
  }

  /** Deja de responder a análisis pendientes. No borra nada. */
  cerrar() {
    this.cerrada = true
  }

  private crearVista(fase: Fase): Vista {
    const ultima = this.juego.history({ verbose: true }).at(-1)
    return {
      fase, fen: this.juego.fen(), ultima: ultima?.lan ?? null, datos: this.datos,
      pausa: null, pista: null, comentarioTuyo: null, comentarioRival: null,
    }
  }

  private poner(cambio: Partial<Vista>) {
    if (this.cerrada) return
    const ultima = this.juego.history({ verbose: true }).at(-1)
    this.vista = { ...this.vista, fen: this.juego.fen(), ultima: ultima?.lan ?? null, datos: this.datos, ...cambio }
    this.oyentes.forEach((f) => f())
  }

  private mover(uci: string): Move {
    return this.juego.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  }

  private guardar(cambio: Partial<DatosPartida>) {
    this.datos = { ...this.datos, ...cambio }
    this.opciones.alGuardar?.(this.datos)
  }

  private async intentar(tarea: () => Promise<void>) {
    try {
      await tarea()
    } catch (e) {
      console.error(e)
      this.poner({ fase: 'fallo' })
    }
  }

  private terminada(): Resultado | null {
    const j = this.juego
    if (j.isCheckmate()) return { puntos: j.turn() === this.datos.color ? 0 : 1, motivo: 'mate' }
    if (j.isStalemate()) return { puntos: 0.5, motivo: 'ahogado' }
    if (j.isInsufficientMaterial()) return { puntos: 0.5, motivo: 'material' }
    if (j.isThreefoldRepetition()) return { puntos: 0.5, motivo: 'repeticion' }
    if (j.isDrawByFiftyMoves()) return { puntos: 0.5, motivo: 'cincuenta' }
    return null
  }

  /** Dónde está la partida dentro de la apertura elegida, o null si no hay o ya se salió. */
  private lugar(): Nodo | null {
    const a = buscarApertura(this.datos.apertura)
    const n = a && situar(a, this.juego.history())
    return n?.hijos.size ? n : null
  }

  private async siguienteTurno() {
    const resultado = this.terminada()
    if (resultado) {
      this.guardar({ resultado })
      return this.poner({ fase: 'fin', pausa: null, pista: null })
    }
    if (this.juego.turn() !== this.datos.color) return this.turnoRival()
    this.intentos = 0
    this.analisis = null
    // Sin pausas ni comentarios no hace falta calcular: se ahorra batería y el rival responde antes.
    if (this.datos.pausas || this.datos.comentarios) void this.analisisDelTurno().catch(() => {})
    this.poner({ fase: 'pensando', pausa: null, pista: null })
  }

  private analisisDelTurno(): Promise<Linea[]> {
    return (this.analisis ??= this.motor.analizar(this.juego.fen(), { nodos: NODOS, lineas: 3, ms: MS_TURNO }))
  }

  private turnoRival() {
    return this.intentar(async () => {
      this.poner({ fase: 'rival', pausa: null, pista: null })
      const linea = [...(this.lugar()?.hijos.keys() ?? [])]
      const azar = this.opciones.azar ?? Math.random
      const san = linea[Math.floor(azar() * linea.length)]
      const deLinea = san && this.juego.moves({ verbose: true }).find((m) => m.san === san)?.lan
      const [uci] = await Promise.all([
        // Un segundo intento cubre el caso de que iOS haya cerrado Stockfish.
        deLinea || jugadaDelRival(this.motor, this.juego, this.datos.nivel, this.opciones.azar)
          .catch(() => jugadaDelRival(this.motor, this.juego, this.datos.nivel, this.opciones.azar)),
        new Promise((ok) => setTimeout(ok, this.opciones.pausaRival ?? 500)),
      ])
      if (this.cerrada || this.datos.resultado) return
      const antes = this.lugar()
      const m = this.mover(uci)
      this.guardar({ jugadas: [...this.datos.jugadas, uci] })
      const idea = deLinea ? antes?.hijos.get(m.san)?.idea : null
      this.poner({ comentarioRival: idea ? `${enEspanol(m.san)}: ${idea}` : null })
      await this.siguienteTurno()
      if (!deLinea && this.datos.comentarios && !this.datos.resultado) void this.comentarRival(m)
    })
  }

  private async comentarRival(m: Move) {
    const fen = m.after
    const decir = (t: string) => {
      if (this.vista.fen === fen && this.vista.fase === 'pensando') this.poner({ comentarioRival: t })
    }
    if (m.san.includes('+')) return decir(`${enEspanol(m.san)} te da jaque.`)
    const amenaza = fenDeAmenaza(fen)
    if (!amenaza) return
    try {
      const [ahora] = await this.analisisDelTurno()
      const [l] = await this.motor.analizar(amenaza, { nodos: 80_000, ms: 1000 })
      if (!ahora || !l || puntosDe(ahora) - (100 - puntosDe(l)) < 15) return
      const texto = explicarAmenaza(amenaza, l)
      if (texto) decir(texto)
    } catch {
      // Un comentario que falla no debe detener la partida.
    }
  }

  /** Juega por la persona. El maestro la revisa antes de que responda el rival. */
  jugar(uci: string) {
    if (this.vista.fase !== 'pensando') return Promise.resolve()
    return this.intentar(async () => {
      const fen = this.juego.fen()
      const lugar = this.lugar()
      if (lugar) {
        const m = this.mover(uci)
        const sigue = lugar.hijos.get(m.san)
        if (sigue) return this.confirmar(uci, this.comentarLinea(m, sigue), true)
        this.juego.undo()
      }
      const revisa = this.datos.pausas || this.datos.comentarios
      const analisis = revisa || lugar ? this.analisisDelTurno() : null
      const m = this.mover(uci)
      if (!analisis) {
        this.poner({ pista: null, comentarioTuyo: null, comentarioRival: null })
        return this.confirmar(uci, '')
      }
      const numero = ++this.revisionActual
      this.poner({ fase: 'revisando', pista: null, comentarioTuyo: null, comentarioRival: null })
      const hecha = await analisis.then((l) => this.revisar(fen, m, l)).catch((e) => { console.error(e); return null })
      if (this.cerrada || this.datos.resultado || numero !== this.revisionActual) return
      // Si Stockfish falla, la jugada pasa sin revisar. La partida nunca se queda esperando al maestro.
      if (!hecha) return this.confirmar(uci, SIN_REVISAR, true)
      const { revision, esLaMejor } = hecha
      if (lugar) return this.salirDeLinea(m, revision, lugar)
      if (revision.perdida >= ERROR_GRAVE && this.datos.pausas) {
        this.intentos++
        // Queda para el repaso aunque después la corrija.
        this.guardar({ revisiones: [...this.datos.revisiones, revision] })
        const agotada = this.intentos >= INTENTOS
        return this.poner({ fase: 'pausa', pausa: { ...revision, agotada, respuestaVisible: agotada } })
      }
      if (this.intentos) this.marcarCorregidas(fen)
      if (revision.perdida >= ERROR_MENOR) this.guardar({ revisiones: [...this.datos.revisiones, revision] })
      await this.confirmar(uci, comentarJugada(m, revision.perdida, esLaMejor, revision.motivo))
    })
  }

  private comentarLinea(m: Move, sigue: Nodo): string {
    if (this.intentos) this.marcarCorregidas(m.before)
    const partes = [`${enEspanol(m.san)}${sigue.idea ? `: ${sigue.idea}` : ' sigue la línea.'}`]
    if (!sigue.hijos.size) partes.push(`Completaste la línea${sigue.variante ? ` (${sigue.variante})` : ''}. La partida sigue contra el rival.`)
    return partes.join(' ')
  }

  /**
   * Jugada fuera de la apertura. Se avisa si impide llegar a ella o si es peor que la línea; una buena
   * alternativa posterior se acepta y la partida sigue por su cuenta.
   */
  private async salirDeLinea(m: Move, r: Revision, lugar: Nodo) {
    const { la } = buscarApertura(this.datos.apertura)!
    const [san] = lugar.hijos.keys()
    const linea = [...lugar.hijos].map(([s]) => enEspanol(s)).join(' o ')
    const mia = enEspanol(m.san)
    const texto = `La línea sigue con ${linea}.${lugar.hijos.get(san)!.idea ? ` ${lugar.hijos.get(san)!.idea}` : ''}`
    const grave = r.perdida >= ERROR_GRAVE
    if (!this.datos.pausas || (!lugar.base && r.perdida <= BUENA)) {
      if (r.perdida >= ERROR_MENOR) this.guardar({ revisiones: [...this.datos.revisiones, r] })
      const juicio = r.perdida <= BUENA ? 'es una buena jugada, aunque se sale de' : grave ? 'es un error grave y se sale de' : 'se sale de'
      return this.confirmar(m.lan, `${mia} ${juicio} ${la}. ${texto}`, true)
    }
    this.intentos++
    const jugadaDeLinea = new Chess(r.fen).move(san).lan
    const revision: Revision = {
      ...r,
      mejor: r.mejor[0] === jugadaDeLinea ? r.mejor : [jugadaDeLinea],
      motivo: {
        tipo: 'apertura',
        texto: grave && r.motivo ? `${r.motivo.texto} ${texto}` : texto,
        pista: lugar.base ? `Recuerda las jugadas que definen ${la}.` : `Piensa cómo sigue ${la} en esta posición.`,
      },
    }
    // Las jugadas malas quedan para el repaso; una alternativa sana no es un fallo.
    if (r.perdida > BUENA) this.guardar({ revisiones: [...this.datos.revisiones, revision] })
    const agotada = this.intentos >= INTENTOS
    this.poner({ fase: 'pausa', pausa: { ...revision, agotada, respuestaVisible: agotada } })
  }

  private marcarCorregidas(fen: string) {
    this.guardar({ revisiones: this.datos.revisiones.map((r) => (r.fen === fen ? { ...r, corregida: true } : r)) })
  }

  /** Para no esperar al maestro: la jugada pasa sin revisar. */
  async saltarRevision() {
    const uci = this.vista.ultima
    if (this.vista.fase !== 'revisando' || !uci) return
    this.revisionActual++
    await this.intentar(() => this.confirmar(uci, SIN_REVISAR, true))
  }

  /** Después de un fallo, vuelve a intentar el turno en curso. */
  reintentar() {
    if (this.vista.fase !== 'fallo') return
    while (this.juego.history().length > this.datos.jugadas.length) this.juego.undo()
    void this.siguienteTurno()
  }

  private async confirmar(uci: string, comentario: string, siempre = false) {
    this.guardar({ jugadas: [...this.datos.jugadas, uci] })
    this.poner({ comentarioTuyo: siempre || this.datos.comentarios ? comentario : null })
    await this.siguienteTurno()
  }

  private async revisar(fen: string, m: Move, lineas: Linea[]): Promise<{ revision: Revision; esLaMejor: boolean }> {
    const final = this.terminada()
    const medir = async (nodos: number, ms: number) => {
      const mejor = lineas[0]
      if (final) return { mejor, respuesta: null, perdida: Math.max(0, puntosDe(mejor) - final.puntos * 100) }
      if (mejor.pv[0] === m.lan) return { mejor, respuesta: null, perdida: 0 }
      const [respuesta] = await this.motor.analizar(m.after, { nodos, ms })
      return { mejor, respuesta, perdida: Math.max(0, puntosDe(mejor) - 100 + puntosDe(respuesta)) }
    }
    let r = await medir(NODOS, MS_REVISAR)
    if (r.perdida >= ERROR_GRAVE - 5 && !final) {
      lineas = await this.motor.analizar(fen, { nodos: NODOS_CONFIRMAR, lineas: 3, ms: MS_CONFIRMAR })
      // Solo si la jugada sigue en el tablero: la revisión pudo saltarse mientras tanto.
      if (this.juego.fen() === m.after) this.analisis = Promise.resolve(lineas)
      r = await medir(NODOS_CONFIRMAR, MS_CONFIRMAR)
    }
    return {
      esLaMejor: r.mejor.pv[0] === m.lan,
      revision: {
        fen, uci: m.lan, san: m.san,
        perdida: Math.round(r.perdida * 10) / 10,
        antes: Math.round(puntosDe(r.mejor) * 10) / 10,
        mejor: r.mejor.pv.slice(0, 7),
        respuesta: r.respuesta?.pv.slice(0, 7) ?? [],
        motivo: r.perdida > BUENA ? explicarError(fen, m.lan, r.mejor, r.respuesta) : null,
        corregida: false,
      },
    }
  }

  /** Devuelve la pieza para que la persona piense otra vez. */
  repetir() {
    if (this.vista.fase !== 'pausa') return
    this.juego.undo()
    this.poner({ fase: 'pensando', pausa: null })
  }

  async mantener() {
    const p = this.vista.pausa
    if (this.vista.fase !== 'pausa' || !p) return
    await this.intentar(() => this.confirmar(p.uci, `Mantuviste ${enEspanol(p.san)}. ${p.motivo?.texto ?? ''}`.trim()))
  }

  async jugarLaMejor() {
    const p = this.vista.pausa
    if (this.vista.fase !== 'pausa' || !p?.agotada) return
    this.juego.undo()
    const m = this.mover(p.mejor[0])
    await this.intentar(() => this.confirmar(m.lan, `Seguimos con ${enEspanol(m.san)}, la mejor jugada.`))
  }

  verRespuesta() {
    const p = this.vista.pausa
    if (p) this.poner({ pausa: { ...p, respuestaVisible: true } })
  }

  /** Tres pasos: qué mirar, qué pieza mover y cuál es la jugada. */
  async pedirPista() {
    const enPausa = this.vista.pausa
    if (enPausa) this.repetir()
    if (this.vista.fase !== 'pensando') return
    await this.intentar(async () => {
      const fen = this.juego.fen()
      const paso = Math.min(3, (this.vista.pista?.paso ?? 0) + 1) as 1 | 2 | 3
      const deLinea = this.lugar()?.hijos.keys().next().value
      const [mejor] = deLinea
        ? [{ cp: 0, mate: null, pv: [new Chess(fen).move(deLinea).lan] }]
        : await this.analisisDelTurno().catch(() => {
            this.analisis = null
            return this.analisisDelTurno()
          })
      if (this.juego.fen() !== fen || this.vista.fase !== 'pensando') return
      const m = jugar(fen, mejor.pv[0])!.jugada
      const pista: Pista =
        paso === 1
          ? { paso, texto: enPausa?.motivo?.pista ?? (deLinea ? 'Todavía estás en la apertura: recuerda la línea.' : pistaGeneral(fen, mejor)), casillas: [], flecha: null }
          : paso === 2
            ? { paso, texto: `Mueve tu ${NOMBRE[m.piece]} de ${m.from}.`, casillas: [m.from], flecha: null }
            : { paso, texto: `La jugada es ${enEspanol(m.san)}.`, casillas: [m.from, m.to], flecha: m.lan }
      this.guardar({ pistas: this.datos.pistas + 1 })
      this.poner({ pista })
    })
  }

  ponerComentarios(comentarios: boolean) {
    this.guardar({ comentarios })
    this.poner(comentarios ? {} : { comentarioTuyo: null, comentarioRival: null })
  }

  ponerPausas(pausas: boolean) {
    this.guardar({ pausas })
    this.poner({})
  }

  abandonar() {
    if (this.datos.resultado) return
    // Una jugada en revisión o en pausa no llegó a contar.
    while (this.juego.history().length > this.datos.jugadas.length) this.juego.undo()
    this.guardar({ resultado: { puntos: 0, motivo: 'abandono' } })
    this.poner({ fase: 'fin', pausa: null, pista: null, comentarioTuyo: null, comentarioRival: null })
  }
}

export const partidaNueva = (
  color: Color, nivel: number, comentarios: boolean, pausas = true, extra: Pick<DatosPartida, 'apertura' | 'desde'> & { jugadas?: string[] } = {},
): DatosPartida => ({
  color, nivel, comentarios, pausas, jugadas: [], revisiones: [], pistas: 0, resultado: null, ...extra,
})

/** De uno a tres momentos para el resumen, uno por posición y del más caro al más barato. */
export function momentosClave(d: DatosPartida): Revision[] {
  const porPosicion = new Map<string, Revision>()
  for (const r of d.revisiones) {
    const previa = porPosicion.get(r.fen)
    if (!previa || r.perdida > previa.perdida) porPosicion.set(r.fen, r)
  }
  return [...porPosicion.values()].sort((a, b) => b.perdida - a.perdida).slice(0, 3)
}

/** Ajuste del nivel del rival. Ganar con ayuda sube menos. */
export function nuevoNivel(nivel: number, d: DatosPartida): number {
  // Empezar desde una posición ajena no dice nada de tu nivel.
  if (d.desde) return nivel
  const p = d.resultado?.puntos
  if (p === undefined || p === 0.5) return nivel
  if (p === 0) return Math.max(400, nivel - 40)
  const ayudas = d.pistas + d.revisiones.filter((r) => r.corregida).length
  return Math.min(2000, nivel + (ayudas > 3 ? 10 : 40))
}
