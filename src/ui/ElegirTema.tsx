import type { Tema } from '../datos'
import { Opciones } from './controles'

const TEMAS: [Tema, string][] = [['rojo', 'Rojo'], ['verde', 'Verde'], ['azul', 'Azul'], ['madera', 'Madera']]

export const ElegirTema = ({ tema, alCambiar }: { tema: Tema; alCambiar: (t: Tema) => void }) => (
  <Opciones
    titulo="Tablero" valor={tema} alCambiar={alCambiar}
    opciones={TEMAS.map(([t, nombre]) => [t, <><span className="muestra" data-tema={t} aria-hidden="true" />{nombre}</>])}
  />
)
