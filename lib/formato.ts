/**
 * Formateo compartido de moneda y fechas para la interfaz.
 *
 * Las fechas que llegan del API son DATETIME serializados por el driver como
 * ISO en UTC; `new Date(...)` las devuelve al horario local del navegador.
 * Las fechas puras ('YYYY-MM-DD', como ProximoRefuerzo) no pasan por Date
 * para evitar el desfase de un día que introduce la interpretación UTC.
 */

const MONEDA = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 2,
});

/** Moneda en pesos; acepta los DECIMAL que MySQL puede entregar como string. */
export function fmtMoneda(valor: number | string | null | undefined): string {
  const numero = Number(valor ?? 0);
  return MONEDA.format(Number.isFinite(numero) ? numero : 0);
}

/** Fecha y hora locales legibles: '12/08/2026, 10:30'. */
export function fmtFechaHora(valor: string | null | undefined): string {
  if (!valor) return '—';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return '—';
  return fecha.toLocaleString('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Solo la fecha local: '12/08/2026'. */
export function fmtFechaCorta(valor: string | null | undefined): string {
  if (!valor) return '—';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return '—';
  return fecha.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Convierte 'YYYY-MM-DD' a 'dd/mm/yyyy' sin pasar por Date (no desfasa el día). */
export function fmtFechaIso(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [anio, mes, dia] = iso.slice(0, 10).split('-');
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : '—';
}

/** Cantidad legible: entera cuando no tiene decimales significativos. */
export function fmtCantidad(valor: number | string | null | undefined): string {
  const numero = Number(valor ?? 0);
  if (!Number.isFinite(numero)) return '0';
  return Number.isInteger(numero) ? String(numero) : numero.toFixed(2);
}
