/**
 * Resolución y validación del rango de fechas que comparten los endpoints del
 * dashboard (/api/dashboard/stats y /api/dashboard/detalle).
 *
 * El rango es INCLUSIVO en ambos extremos y se expresa en milisegundos UTC de
 * la medianoche de cada día; para SQL se traduce a un intervalo semiabierto
 * [inicio, fin) que aprovecha los índices de fecha.
 */

export const MS_POR_DIA = 86_400_000;
export const DIAS_MAXIMOS_RANGO = 366;

const REGEX_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const ANIO_MINIMO = 2000;
const ANIO_MAXIMO = 2100;

export interface RangoUtc {
  utcDesde: number;
  utcHasta: number;
}

/** Límites SQL del rango: intervalo semiabierto [inicio, fin). */
export interface LimitesSql {
  inicio: string;
  fin: string;
}

/** Convierte valores de MySQL (DECIMAL llega como string) a número seguro. */
export function aNumero(valor: unknown): number {
  const numero = Number(valor ?? 0);
  return Number.isFinite(numero) ? numero : 0;
}

/**
 * Convierte 'YYYY-MM-DD' a milisegundos UTC de la medianoche de ese día.
 * Devuelve null si el formato es incorrecto o la fecha no existe (ej. 2026-02-30).
 */
export function fechaAUtc(fecha: string): number | null {
  if (!REGEX_FECHA.test(fecha)) return null;
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const utc = Date.UTC(anio, mes - 1, dia);
  const verificacion = new Date(utc);
  const esFechaReal =
    verificacion.getUTCFullYear() === anio &&
    verificacion.getUTCMonth() === mes - 1 &&
    verificacion.getUTCDate() === dia;
  return esFechaReal ? utc : null;
}

/** Formatea milisegundos UTC como 'YYYY-MM-DD'. */
export function utcAFecha(utc: number): string {
  const fecha = new Date(utc);
  const anio = fecha.getUTCFullYear();
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getUTCDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/**
 * Resuelve los parámetros de la petición a un rango inclusivo [desde, hasta]
 * expresado en milisegundos UTC, o devuelve el mensaje de error de validación.
 *
 * Compatibilidad: si no llegan desde/hasta se aceptan ?anio=YYYY&mes=1..12
 * (default: año y mes actuales) y se usa el mes completo como rango.
 */
export function resolverRango(searchParams: URLSearchParams): RangoUtc | { error: string } {
  const paramDesde = searchParams.get('desde');
  const paramHasta = searchParams.get('hasta');

  if (paramDesde !== null || paramHasta !== null) {
    if (paramDesde === null || paramHasta === null) {
      return { error: 'Se requieren ambos parámetros: desde y hasta (YYYY-MM-DD)' };
    }
    const utcDesde = fechaAUtc(paramDesde);
    if (utcDesde === null) {
      return { error: 'Parámetro desde inválido: se espera una fecha real con formato YYYY-MM-DD' };
    }
    const utcHasta = fechaAUtc(paramHasta);
    if (utcHasta === null) {
      return { error: 'Parámetro hasta inválido: se espera una fecha real con formato YYYY-MM-DD' };
    }
    if (utcDesde > utcHasta) {
      return { error: 'El parámetro desde debe ser menor o igual que hasta' };
    }
    const diasDelRango = (utcHasta - utcDesde) / MS_POR_DIA + 1;
    if (diasDelRango > DIAS_MAXIMOS_RANGO) {
      return { error: `El rango solicitado supera el máximo permitido de ${DIAS_MAXIMOS_RANGO} días` };
    }
    return { utcDesde, utcHasta };
  }

  const hoy = new Date();
  const anio = parseInt(searchParams.get('anio') ?? String(hoy.getFullYear()), 10);
  const mes = parseInt(searchParams.get('mes') ?? String(hoy.getMonth() + 1), 10);

  if (!Number.isInteger(anio) || anio < ANIO_MINIMO || anio > ANIO_MAXIMO) {
    return { error: 'Parámetro anio inválido' };
  }
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
    return { error: 'Parámetro mes inválido (1..12)' };
  }
  // Date.UTC(anio, mes, 0) = último día del mes solicitado.
  return { utcDesde: Date.UTC(anio, mes - 1, 1), utcHasta: Date.UTC(anio, mes, 0) };
}

/** Traduce el rango inclusivo a los límites SQL semiabiertos [inicio, fin). */
export function limitesSql({ utcDesde, utcHasta }: RangoUtc): LimitesSql {
  return {
    inicio: `${utcAFecha(utcDesde)} 00:00:00`,
    fin: `${utcAFecha(utcHasta + MS_POR_DIA)} 00:00:00`,
  };
}
