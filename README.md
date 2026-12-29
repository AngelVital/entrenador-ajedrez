# Entrenador de ajedrez

Aplicación web para iPhone y Windows. Juegas contra un rival de tu nivel y un maestro te detiene
cuando cometes un error grave, antes de que el rival responda. Funciona sin internet después de la
primera carga y guarda las partidas solo en el dispositivo.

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

GPL 3 o posterior. Incluye [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL 3), piezas de
Colin M.L. Burnett (GPL 2 o posterior) y la tipografía Rubik (OFL 1.1).
