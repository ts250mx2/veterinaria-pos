/**
 * Contrato compartido del drill-down del dashboard: lo consume el endpoint
 * /api/dashboard/detalle (servidor) y el modal de detalle (cliente).
 *
 * Solo contiene tipos y constantes serializables: ningún import de servidor,
 * por lo que puede importarse desde componentes 'use client'.
 */

/** Orígenes de detalle disponibles; cada uno lo resuelve una consulta propia. */
export const TIPOS_DETALLE = [
  'clientes',
  'mascotas',
  'ingresos',
  'gastos',
  'balance',
  'pendientes',
  'refuerzos',
  'citas',
  'citasHoy',
  'ventasCategoria',
  'gastosDia',
  'ingresosServicio',
  'estadosCita',
  // Segundo nivel: abren un renglón del detalle anterior y exigen `clave`.
  'gastosDeDia',
  'ventasDeCategoria',
  'ingresosDeServicio',
  'citasDeEstado',
] as const;

export type TipoDetalle = (typeof TIPOS_DETALLE)[number];

/**
 * Detalles de segundo nivel: necesitan el parámetro `clave` con el renglón que
 * se abrió (una fecha, una categoría, un servicio o un estado de cita).
 */
export const TIPOS_CON_CLAVE = new Set<TipoDetalle>([
  'gastosDeDia',
  'ventasDeCategoria',
  'ingresosDeServicio',
  'citasDeEstado',
]);

/** Tope de longitud de `clave`: ninguna etiqueta legítima lo supera. */
export const LARGO_MAXIMO_CLAVE = 200;

/** Formato de cada columna: define alineación y formateo en el cliente. */
export type TipoColumna = 'texto' | 'numero' | 'moneda' | 'fecha' | 'fechaHora' | 'porcentaje';

export interface ColumnaDetalle {
  clave: string;
  etiqueta: string;
  /** Default: 'texto'. */
  tipo?: TipoColumna;
}

export type ValorCelda = string | number | null;

/** Chip de totales que encabeza el modal (calculado sobre TODO el universo). */
export interface ResumenDetalle {
  etiqueta: string;
  valor: number;
  tipo: 'numero' | 'moneda';
}

export interface RespuestaDetalle {
  columnas: ColumnaDetalle[];
  filas: Record<string, ValorCelda>[];
  resumen: ResumenDetalle[];
  /** Renglones devueltos (ya recortados si se alcanzó el límite). */
  totalFilas: number;
  /** true si el listado se recortó por el límite de renglones. */
  truncado: boolean;
}

/** Tope de renglones por detalle: evita descargar listados completos al modal. */
export const LIMITE_FILAS_DETALLE = 200;

export function esTipoDetalle(valor: string | null): valor is TipoDetalle {
  return valor !== null && (TIPOS_DETALLE as readonly string[]).includes(valor);
}
