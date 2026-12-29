# Entrenador de ajedrez

**Juega ahora:** <https://angelvital.github.io/entrenador-ajedrez/>

Un solo error grave puede decidir una partida. Este proyecto te entrena para detectarlo a tiempo:
juegas contra un rival de tu nivel y, cuando cometes un error grave, un maestro detiene la partida
antes de que el rival responda. Puedes pensar otra vez, en la misma posición y en el momento en que
ocurrió.

Es una aplicación web para iPhone y Windows. Usa Stockfish dentro del navegador, funciona sin
internet después de la primera carga y no necesita cuenta.

## Qué hace hoy

- **Pausa en errores graves.** Avisa de que hay un problema sin decir cuál es la solución. Se puede desactivar
  para jugar sin interrupciones.
- **Practicar aperturas.** Eliges una de diez y el rival la sigue siempre. El maestro explica la idea de cada
  jugada y avisa si te sales de la línea.
- **Repasar tus partidas reales.** Trae tus partidas de Chess.com o de un archivo PGN, busca tus errores graves y
  te pone otra vez en esas posiciones para que encuentres la jugada. Lo que fallas sale otra vez al final de la
  sesión y al día siguiente; lo que aciertas, a los 3, 7 y 21 días.
- **«Explícame más».** Describe con palabras tu jugada, la mejor, las debilidades de los dos lados y qué buscar,
  y señala cada idea en el tablero.
- **Jugar desde cualquier posición** de una partida analizada.
- **Pistas en tres pasos.** Qué mirar, qué pieza mover y, solo al final, cuál es la jugada.
- **Dos intentos por turno.** Después compara tu jugada con la mejor en el tablero.
- **Comentarios opcionales** en cada jugada, escritos con reglas fijas.
- **Resumen** con uno a tres momentos clave y la secuencia de cada uno.
- **Análisis de la partida completa** al terminar, con tu probabilidad de ganar jugada a jugada.
- **Nivel ajustable** entre 400 y 2000, fijo o según tus resultados.
- **Cuatro temas de tablero** y movimiento arrastrando o tocando.
- **Copia de tus datos** en un archivo.

## En qué se diferencia de un entrenador convencional

Lo convencional es jugar primero y revisar después. En Lichess, por ejemplo, pides el análisis al
terminar y luego [buscas una jugada mejor en cada error](https://lichess.org/blog/WFvLpiQAACMA8e9D/learn-from-your-mistakes).
También hay entrenadores que acompañan durante la partida, como
[Play Coach de Chess.com](https://www.chess.com/news/view/announcing-play-coach), que comenta tus
jugadas, da pistas y deja retroceder.

Este proyecto combina decisiones distintas:

| Decisión | Cómo funciona aquí |
| --- | --- |
| Corregir en el momento | Si la dejas activa, la pausa llega antes de la respuesta rival, no en un análisis posterior |
| Hablar poco | Si no activas los comentarios ni pides una pista, el maestro solo interviene en errores graves. Nunca muestra la evaluación mientras piensas |
| Dejarte buscar | El aviso no revela la solución, y las pistas avanzan de qué mirar a qué jugar |
| Un rival que falla como una persona | Se equivoca con la frecuencia medida en 271 partidas reales de 5 minutos, contra rivales de unos 986 puntos |
| Tus datos, contigo | Todo corre y se guarda en tu dispositivo, sin cuenta y sin conexión |
| Código abierto | Puedes leer y cambiar las reglas del maestro |

**Limitaciones.** Los niveles del rival alejados de 986 son una aproximación. Las explicaciones cubren casos
concretos, como piezas sin defensa, clavadas, reyes expuestos o peones débiles; en el resto, la aplicación muestra la
secuencia y reconoce que no tiene una explicación en palabras.

## Qué está planeado

Nada de esto está disponible todavía:

1. Sincronizar entre dispositivos.
2. Medir tu avance con tus partidas reales.
3. Calibrar el rival con las partidas analizadas.

## Usarla en el iPhone

1. Abre la página en Safari.
2. Toca **Compartir** y luego **Añadir a pantalla de inicio**.
3. Ábrela desde el icono una vez con internet.

## Desarrollo

Requiere Node 22.

```bash
npm install
npm run dev     # servidor local
npm test        # reglas del maestro, rival y una partida entera
npm run build   # versión para publicar, en dist/
```

Cada cambio en `main` se prueba y se publica en GitHub Pages.

## Cómo está hecho

| Carpeta | Contenido |
| --- | --- |
| `src/nucleo` | Maestro, rival, explicaciones y conversación con Stockfish. No depende de la interfaz. |
| `src/datos.ts` | Única puerta a los datos (IndexedDB). |
| `src/ui` | Pantallas y tablero. |

- **Error grave:** jugada que baja 20 puntos o más la probabilidad de ganar.
- **Rival:** Stockfish no baja de 1320 de Elo, así que `src/nucleo/rival.ts` sortea cuánto falla cada
  jugada con frecuencias medidas en partidas reales.
- **Libro de aperturas:** `node scripts/libro.mjs <carpeta>` lo regenera a partir de
  [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).

## Licencia

GPL 3 o posterior. Incluye [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL 3), con la memoria
reservada reducida y dividido en partes por `scripts/copiar-motor.mjs` para que arranque en iPhone, piezas de
Colin M.L. Burnett (GPL 2 o posterior) y la tipografía Rubik (OFL 1.1).
