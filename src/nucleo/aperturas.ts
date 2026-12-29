import { Chess, type Color } from 'chess.js'

/**
 * Aperturas para practicar. Cada línea empieza con las jugadas que definen la apertura y sigue con una
 * variante habitual. Entre llaves va la idea de la jugada, que el maestro dice al jugarla.
 * test/aperturas.test.ts comprueba que son legales; las evaluaciones se revisaron con Stockfish.
 */
export interface Apertura {
  id: string
  nombre: string
  /** Con artículo, para las frases del maestro. */
  la: string
  /** Quién la elige: blancas o negras. */
  de: Color
  resumen: string
  base: string
  variantes: { nombre: string; jugadas: string }[]
}

export const APERTURAS: Apertura[] = [
  {
    id: 'italiana', nombre: 'Italiana', la: 'la Italiana', de: 'w',
    resumen: 'Las blancas apuntan pronto al punto f7 y se enrocan rápido.',
    base: 'e4 {Ocupa el centro y abre paso a la dama y al alfil.} e5 {Reclama su parte del centro.} Nf3 {Desarrolla y ataca el peón de e5.} Nc6 {Defiende el peón de e5 desarrollando.} Bc4 {El alfil apunta a f7, el punto que solo defiende el rey.}',
    variantes: [
      { nombre: 'Giuoco Pianissimo', jugadas: 'Bc5 {El alfil negro apunta a f2.} c3 {Prepara d4 y da una salida al alfil.} Nf6 {Desarrolla y ataca el peón de e4.} d3 {Defiende e4 sin abrir el centro todavía.} d6 {Sostiene e5 y abre paso al alfil de c8.} O-O O-O Re1 {Refuerza e4 y prepara d4.} a6 {Da una casilla segura al alfil en a7.} Bb3 {Aparta el alfil antes de que lo ataquen.} Ba7' },
      { nombre: 'Giuoco Piano con d4', jugadas: 'Bc5 {El alfil negro apunta a f2.} c3 {Prepara d4.} Nf6 {Ataca el peón de e4.} d4 {Abre el centro ganando tiempo sobre el alfil.} exd4 cxd4 Bb4+ {El jaque evita perder un tiempo.} Bd2 {Cubre el jaque y ofrece el cambio.} Bxd2+ Nbxd2 d5 {Golpea el centro antes de que las blancas lo consoliden.} exd5 Nxd5 O-O O-O' },
      { nombre: 'Dos caballos con d3', jugadas: 'Nf6 {Ataca e4 en vez de sacar el alfil.} d3 {Defiende e4 con calma.} Be7 {Desarrolla y prepara el enroque.} O-O O-O Re1 {Refuerza e4.} d6 {Sostiene e5.} c3 {Da una salida al alfil y prepara d4.}' },
      { nombre: 'Dos caballos con Cg5', jugadas: 'Nf6 {Ataca e4, pero deja f7 sin más defensa.} Ng5 {Caballo y alfil atacan f7 a la vez.} d5 {Corta la diagonal del alfil.} exd5 Na5 {Ataca el alfil. Tomar en d5 permite Cxf7.} Bb5+ c6 {Entrega un peón a cambio de desarrollo.} dxc6 bxc6 Be2 h6 {Echa al caballo.} Nf3 e4 {Gana espacio y vuelve a echar al caballo.} Ne5' },
    ],
  },
  {
    id: 'espanola', nombre: 'Española', la: 'la Española', de: 'w',
    resumen: 'Las blancas presionan al caballo que defiende e5.',
    base: 'e4 {Ocupa el centro.} e5 {Reclama su parte del centro.} Nf3 {Desarrolla y ataca e5.} Nc6 {Defiende e5.} Bb5 {Presiona al caballo que defiende e5.}',
    variantes: [
      { nombre: 'Cerrada', jugadas: 'a6 {Pregunta al alfil qué va a hacer.} Ba4 {Mantiene la presión.} Nf6 {Ataca e4.} O-O {El rey queda seguro. El peón de e4 se puede recuperar.} Be7 {Prepara el enroque.} Re1 {Defiende e4.} b5 {Echa al alfil, porque ahora e5 sí estaba amenazado.} Bb3 d6 {Sostiene e5.} c3 {Prepara d4 y guarda el alfil en c2.} O-O h3 {Evita que un alfil clave el caballo de f3.}' },
      { nombre: 'Del cambio', jugadas: 'a6 Bxc6 {Dobla los peones negros.} dxc6 {Abre líneas para la dama y el alfil.} O-O f6 {Defiende e5.} d4 {Abre el centro.} exd4 Nxd4 c5 {Echa al caballo del centro.}' },
      { nombre: 'Berlinesa', jugadas: 'Nf6 {Ataca e4 de inmediato.} O-O Nxe4 {Toma el peón, pero deja e5 y el rey en la columna abierta.} d4 {Abre el centro contra el rey sin enrocar.} Nd6 {Ataca el alfil.} Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8 {Final sin damas: las blancas tienen mejores peones; las negras, los dos alfiles.}' },
      { nombre: 'Berlinesa con d3', jugadas: 'Nf6 {Ataca e4.} d3 {Defiende e4 y mantiene las damas.} Bc5 c3 {Prepara d4.} O-O O-O d6 {Sostiene e5.}' },
    ],
  },
  {
    id: 'escocesa', nombre: 'Escocesa', la: 'la Escocesa', de: 'w',
    resumen: 'Las blancas abren el centro en la tercera jugada.',
    base: 'e4 {Ocupa el centro.} e5 Nf3 {Ataca e5.} Nc6 {Defiende e5.} d4 {Abre el centro de inmediato.} exd4 {Lo normal es tomar: el peón de e5 estaba atacado dos veces.} Nxd4 {El caballo queda fuerte en el centro.}',
    variantes: [
      { nombre: 'Clásica', jugadas: 'Bc5 {Ataca el caballo de d4.} Be3 {Lo defiende y prepara un descubierto.} Qf6 {Suma otro atacante sobre d4.} c3 {Sostiene el caballo.} Nge7 {Desarrolla sin tapar a la dama.} Bc4 {Apunta a f7.}' },
      { nombre: 'Mieses', jugadas: 'Nf6 {Ataca e4.} Nxc6 bxc6 e5 {Echa al caballo.} Qe7 {Clava el peón de e5 contra el rey.} Qe2 {Lo defiende y deshace la clavada.} Nd5 c4 {Vuelve a atacar al caballo.}' },
      { nombre: 'Cuatro caballos', jugadas: 'Nf6 {Ataca e4.} Nc3 {Lo defiende desarrollando.} Bb4 {Clava al defensor de e4.} Nxc6 bxc6 Bd3 {Defiende e4.} d5 {Golpea el centro.} exd5 cxd5 O-O O-O' },
    ],
  },
  {
    id: 'gambito-dama', nombre: 'Gambito de dama', la: 'el Gambito de dama', de: 'w',
    resumen: 'Las blancas ofrecen un peón lateral para dominar el centro.',
    base: 'd4 {Ocupa el centro con un peón ya defendido por la dama.} d5 {Impide e4.} c4 {Ataca d5. El peón se puede recuperar si lo toman.}',
    variantes: [
      { nombre: 'Rehusado', jugadas: 'e6 {Sostiene d5, aunque encierra al alfil de c8.} Nc3 {Aumenta la presión sobre d5.} Nf6 {Vuelve a defender d5.} Bg5 {Clava al defensor.} Be7 {Deshace la clavada.} e3 {Abre paso al alfil de f1.} O-O Nf3 h6 {Pregunta al alfil.} Bh4 b6 {Busca otra salida para el alfil de c8.}' },
      { nombre: 'Aceptado', jugadas: 'dxc4 {Toma el peón, pero cede el centro.} Nf3 {Evita ...e5 antes de recuperar el peón.} Nf6 {Impide e4.} e3 {Ataca el peón de c4.} e6 {Defenderlo con ...b5 debilitaría a las negras.} Bxc4 c5 {Golpea el centro.} O-O a6 {Prepara ...b5.}' },
      { nombre: 'Eslava', jugadas: 'c6 {Sostiene d5 sin encerrar al alfil de c8.} Nf3 Nf6 Nc3 dxc4 {Toma ahora que puede apoyarlo con ...b5.} a4 {Impide ...b5.} Bf5 {El alfil sale antes de jugar ...e6.} e3 e6 Bxc4 Bb4 {Clava el caballo.} O-O' },
    ],
  },
  {
    id: 'londres', nombre: 'Sistema Londres', la: 'el Sistema Londres', de: 'w',
    resumen: 'Las blancas usan casi el mismo esquema contra todo.',
    base: 'd4 {Ocupa el centro.} d5 {Impide e4.} Bf4 {El alfil sale antes de cerrar la cadena con e3.}',
    variantes: [
      { nombre: 'Con ...c5', jugadas: 'Nf6 e3 {Sostiene d4.} c5 {Ataca el centro.} c3 {Refuerza d4: es la cadena típica del Londres.} Nc6 Nd2 {Controla e4 y c4.} e6 Ngf3 Bd6 {Ofrece el cambio de alfiles.} Bg3 {Mantiene la tensión.} O-O Bd3 {Apunta a h7.}' },
      { nombre: 'Con ...e6', jugadas: 'Nf6 e3 {Sostiene d4.} e6 Nf3 Bd6 {Ofrece el cambio de alfiles.} Bg3 O-O Bd3 {Apunta a h7.} c5 {Ataca el centro.} c3 {Refuerza d4.}' },
      { nombre: 'Con ...Db6', jugadas: 'c5 {Ataca d4 de inmediato.} e3 Nc6 Nf3 Nf6 c3 {Refuerza d4.} Qb6 {Ataca b2, que el alfil dejó sin defensa.} Qb3 {Defiende b2 y ofrece el cambio de damas.}' },
    ],
  },
  {
    id: 'siciliana', nombre: 'Siciliana', la: 'la Siciliana', de: 'b',
    resumen: 'Las negras luchan por d4 con un peón lateral y buscan juego desigual.',
    base: 'e4 {Ocupa el centro.} c5 {Controla d4 sin copiar a las blancas.}',
    variantes: [
      { nombre: 'Najdorf', jugadas: 'Nf3 d6 {Controla e5 y prepara ...Cf6.} d4 {Abre el centro.} cxd4 {Cambia un peón lateral por uno central.} Nxd4 Nf6 {Ataca e4.} Nc3 {Defiende e4.} a6 {Quita la casilla b5 a las piezas blancas.} Be2 {Desarrolla y prepara el enroque.} e5 {Echa al caballo del centro.} Nb3 Be7 O-O O-O' },
      { nombre: 'Dragón', jugadas: 'Nf3 d6 {Controla e5.} d4 cxd4 Nxd4 Nf6 {Ataca e4.} Nc3 g6 {El alfil irá a la diagonal larga.} Be3 Bg7 {Presiona d4 y b2.} f3 {Refuerza e4 y evita ...Cg4.} O-O Qd2 {Prepara enrocar largo y cambiar el alfil con Ah6.} Nc6' },
      { nombre: 'Alapin', jugadas: 'c3 {Prepara d4 para retomar con peón.} Nf6 {Ataca e4, que ya no puede defender el caballo desde c3.} e5 {Echa al caballo.} Nd5 {El caballo se instala en el centro.} d4 cxd4 Nf3 Nc6 cxd4 d6 {Ataca el peón avanzado.}' },
      { nombre: 'Cerrada', jugadas: 'Nc3 {Renuncia a d4 por ahora.} Nc6 {Refuerza el control de d4.} g3 g6 Bg2 Bg7 {Domina la diagonal que pasa por d4.} d3 d6' },
    ],
  },
  {
    id: 'francesa', nombre: 'Francesa', la: 'la Francesa', de: 'b',
    resumen: 'Las negras cierran el centro y luego lo atacan con ...c5.',
    base: 'e4 {Ocupa el centro.} e6 {Prepara ...d5.} d4 {Forma el centro completo.} d5 {Ataca e4.}',
    variantes: [
      { nombre: 'Del avance', jugadas: 'e5 {Gana espacio y cierra el centro.} c5 {Ataca la base de la cadena de peones.} c3 {Sostiene d4.} Nc6 {Suma presión sobre d4.} Nf3 Qb6 {Presiona d4 y b2 a la vez.} a3 {Prepara b4.} Nh6 {El caballo busca f5 para atacar d4.}' },
      { nombre: 'Del cambio', jugadas: 'exd5 {Abre la posición y libera al alfil negro.} exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O' },
      { nombre: 'Clásica', jugadas: 'Nc3 {Defiende e4.} Nf6 {Vuelve a atacar e4.} Bg5 {Clava el caballo.} Be7 {Deshace la clavada.} e5 {Echa al caballo.} Nfd7 Bxe7 Qxe7 f4 {Sostiene e5.} O-O Nf3 c5 {Ataca la base de la cadena.}' },
      { nombre: 'Tarrasch', jugadas: 'Nd2 {Defiende e4 sin permitir la clavada con ...Ab4.} c5 {Ataca d4.} exd5 exd5 Ngf3 Nc6 Bb5 {Clava el caballo.} Bd6' },
    ],
  },
  {
    id: 'caro-kann', nombre: 'Caro-Kann', la: 'la Caro-Kann', de: 'b',
    resumen: 'Las negras apoyan ...d5 sin encerrar a su alfil de c8.',
    base: 'e4 {Ocupa el centro.} c6 {Prepara ...d5.} d4 {Forma el centro completo.} d5 {Ataca e4.}',
    variantes: [
      { nombre: 'Clásica', jugadas: 'Nc3 {Defiende e4.} dxe4 Nxe4 Bf5 {Ataca al caballo y saca el alfil antes de ...e6.} Ng3 {Ataca al alfil.} Bg6 h4 {Amenaza encerrarlo con h5.} h6 {Le abre una salida en h7.} Nf3 Nd7 {Impide Ce5.} h5 Bh7' },
      { nombre: 'Del avance', jugadas: 'e5 {Gana espacio.} Bf5 {El alfil sale antes de cerrar con ...e6.} Nf3 e6 Be2 c5 {Ataca la base de la cadena.} O-O Nc6 {Suma presión sobre d4.}' },
      { nombre: 'Del cambio', jugadas: 'exd5 cxd5 Bd3 {Impide ...Af5.} Nc6 {Ataca d4.} c3 {Lo defiende.} Nf6 Bf4 Bg4 {Saca el alfil antes de ...e6.} Qb3 {Ataca b7, que el alfil dejó sin defensa.}' },
    ],
  },
  {
    id: 'eslava', nombre: 'Eslava', la: 'la Eslava', de: 'b',
    resumen: 'Las negras sostienen d5 y dejan libre a su alfil de c8.',
    base: 'd4 {Ocupa el centro.} d5 {Impide e4.} c4 {Ataca d5.} c6 {Sostiene d5 sin encerrar al alfil de c8.}',
    variantes: [
      { nombre: 'Clásica', jugadas: 'Nf3 Nf6 Nc3 {Presiona d5.} dxc4 {Toma ahora que puede apoyarlo con ...b5.} a4 {Impide ...b5.} Bf5 {El alfil sale antes de ...e6 y controla e4.} e3 {Ataca c4.} e6 Bxc4 Bb4 {Clava el caballo.} O-O O-O' },
      { nombre: 'Tranquila', jugadas: 'Nf3 Nf6 e3 {Defiende c4, pero encierra a su alfil de c1.} Bf5 {El alfil negro sí queda fuera.} Nc3 e6 Nh4 {Persigue al alfil.} Bg6 Nxg6 hxg6 {Abre la columna h para la torre.}' },
      { nombre: 'Del cambio', jugadas: 'cxd5 {Lleva a una posición simétrica.} cxd5 Nc3 Nf6 Nf3 Nc6 Bf4 Bf5 {El alfil sale antes de ...e6.} e3 e6' },
    ],
  },
  {
    id: 'escandinava', nombre: 'Escandinava', la: 'la Escandinava', de: 'b',
    resumen: 'Las negras atacan e4 desde la primera jugada.',
    base: 'e4 {Ocupa el centro.} d5 {Ataca e4 de inmediato.}',
    variantes: [
      { nombre: 'Principal', jugadas: 'exd5 Qxd5 {Recupera el peón, pero la dama sale pronto.} Nc3 {Desarrolla atacando a la dama.} Qa5 {La dama queda activa y no la atacan fácilmente.} d4 {Ocupa el centro.} Nf6 Nf3 c6 {Da una salida a la dama.} Bc4 Bf5 {El alfil sale antes de ...e6.} Bd2 {Prepara un descubierto contra la dama.} e6' },
      { nombre: 'Moderna', jugadas: 'exd5 Nf6 {Retrasa la recaptura para no exponer a la dama.} d4 Nxd5 Nf3 g6 {El alfil presionará d4 desde g7.} c4 {Echa al caballo.} Nb6 Nc3 Bg7' },
    ],
  },
]

export interface Nodo {
  idea: string | null
  /** Última variante a la que pertenece, si ya se distingue de las demás. */
  variante: string | null
  /** Si todavía se están jugando las jugadas que definen la apertura. */
  base: boolean
  hijos: Map<string, Nodo>
}

const arboles = new Map<string, Nodo>()

function leer(texto: string): [san: string, idea: string | null][] {
  return [...texto.matchAll(/([^\s{}]+)(?:\s*\{([^}]*)\})?/g)].map((m) => [m[1], m[2] ?? null])
}

export function arbol(a: Apertura): Nodo {
  const hecho = arboles.get(a.id)
  if (hecho) return hecho
  const raiz: Nodo = { idea: null, variante: null, base: true, hijos: new Map() }
  const base = leer(a.base)
  for (const v of a.variantes) {
    let n = raiz
    const jugadas = [...base, ...leer(v.jugadas)]
    jugadas.forEach(([san, idea], i) => {
      let h = n.hijos.get(san)
      if (!h) n.hijos.set(san, (h = { idea, variante: v.nombre, base: i < base.length - 1, hijos: new Map() }))
      else if (h.variante !== v.nombre) h.variante = null
      h.idea ??= idea
      n = h
    })
  }
  arboles.set(a.id, raiz)
  return raiz
}

export const buscarApertura = (id: string | undefined) => APERTURAS.find((a) => a.id === id) ?? null

/** Dónde está la partida dentro de la apertura, o null si ya se salió. */
export function situar(a: Apertura, sanes: string[]): Nodo | null {
  let n: Nodo | undefined = arbol(a)
  for (const san of sanes) if (!(n = n.hijos.get(san))) return null
  return n
}

/** Posición y jugadas que definen la apertura, para mostrarla antes de elegirla. */
export function presentar(a: Apertura): { fen: string; sanes: string[]; ultima: string } {
  const juego = new Chess()
  const sanes = leer(a.base).map(([san]) => juego.move(san).san)
  return { fen: juego.fen(), sanes, ultima: juego.history({ verbose: true }).at(-1)!.lan }
}
