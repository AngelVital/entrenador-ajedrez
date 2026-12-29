/** Umbrales de los requerimientos, en puntos de probabilidad de ganar. */
export const ERROR_GRAVE = 20
export const ERROR_MENOR = 10
export const BUENA = 5

/** Convierte centipeones en probabilidad de ganar, de 0 a 100. */
export const probabilidad = (cp: number) => 100 / (1 + Math.exp(-0.00368208 * cp))
