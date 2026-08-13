import db from '@/lib/db';
import { aNumero, limitesSql, type RangoUtc } from '@/lib/dashboard-rango';
import {
  LIMITE_FILAS_DETALLE,
  type ColumnaDetalle,
  type RespuestaDetalle,
  type ResumenDetalle,
  type ValorCelda,
} from '@/lib/dashboard-detalle';

/**
 * Piezas compartidas por las consultas de drill-down del dashboard: contexto
 * del rango, acceso a datos con tope de renglones y armado de la respuesta.
 */

// Catálogo fijo tblEstadosPago: 1 Pendiente, 2 Pagado, 3 Parcial, 4 Cancelado.
export const ESTADO_PAGO_PAGADO = 2;
export const ESTADOS_PAGO_PENDIENTES = [1, 3];

export const DIAS_VENTANA_REFUERZOS = 30;

export type ParamSql = string | number;
export type FilaCruda = Record<string, unknown>;

/**
 * Rango ya resuelto: límites UTC (series por día) y límites SQL (consultas).
 * `clave` identifica el renglón abierto en los detalles de segundo nivel y
 * viene vacía en los de primer nivel.
 */
export interface ContextoDetalle extends RangoUtc {
  inicio: string;
  fin: string;
  clave: string;
}

export function contextoDetalle(rango: RangoUtc, clave = ''): ContextoDetalle {
  return { ...rango, ...limitesSql(rango), clave };
}

/**
 * Ejecuta un listado pidiendo un renglón extra: si llega, el resultado se
 * recorta al límite y se marca como truncado para avisarlo en el modal.
 */
export async function listar(
  sql: string,
  params: ParamSql[] = []
): Promise<{ filas: FilaCruda[]; truncado: boolean }> {
  const [rows] = await db.query(`${sql} LIMIT ${LIMITE_FILAS_DETALLE + 1}`, params);
  const filas = rows as FilaCruda[];
  return filas.length > LIMITE_FILAS_DETALLE
    ? { filas: filas.slice(0, LIMITE_FILAS_DETALLE), truncado: true }
    : { filas, truncado: false };
}

/** Ejecuta una consulta de agregados y devuelve su único renglón. */
export async function agregado(sql: string, params: ParamSql[] = []): Promise<FilaCruda> {
  const [rows] = await db.query(sql, params);
  return (rows as FilaCruda[])[0] ?? {};
}

/** Consulta agrupada por día: devuelve el monto por fecha 'YYYY-MM-DD'. */
export async function totalesPorFecha(sql: string, params: ParamSql[]): Promise<Map<string, number>> {
  const [rows] = await db.query(sql, params);
  const totales = new Map<string, number>();
  for (const fila of rows as FilaCruda[]) {
    totales.set(String(fila.fecha), aNumero(fila.total));
  }
  return totales;
}

/**
 * Convierte los renglones crudos de MySQL al contrato del modal: las columnas
 * numéricas se fuerzan a número (DECIMAL llega como string) y el resto a texto.
 */
function normalizar(filas: FilaCruda[], columnas: ColumnaDetalle[]): Record<string, ValorCelda>[] {
  const esNumerica = (tipo?: string) => tipo === 'moneda' || tipo === 'numero' || tipo === 'porcentaje';
  return filas.map((fila) => {
    const salida: Record<string, ValorCelda> = {};
    for (const columna of columnas) {
      const valor = fila[columna.clave];
      salida[columna.clave] = esNumerica(columna.tipo)
        ? aNumero(valor)
        : valor == null ? null : String(valor);
    }
    return salida;
  });
}

/** Arma la respuesta ya normalizada de un listado. */
export function respuesta(
  columnas: ColumnaDetalle[],
  filas: FilaCruda[],
  resumen: ResumenDetalle[],
  truncado = false
): RespuestaDetalle {
  return { columnas, filas: normalizar(filas, columnas), resumen, totalFilas: filas.length, truncado };
}

/** Agrega la columna de participación (%) sobre el gran total del período. */
export function conParticipacion(filas: FilaCruda[], claveMonto: string, granTotal: number): FilaCruda[] {
  return filas.map((fila) => ({
    ...fila,
    Participacion: granTotal > 0 ? (aNumero(fila[claveMonto]) / granTotal) * 100 : 0,
  }));
}
