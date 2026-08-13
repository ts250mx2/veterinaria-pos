/** Formateo de moneda, fechas y ejes compartido por el dashboard y su detalle. */

export const fmt = (n: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 }).format(n || 0);

/** Moneda compacta para etiquetas de eje ($1.2 k) sin saturar el espacio. */
export const fmtCompacto = (n: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: 'MXN', notation: 'compact', maximumFractionDigits: 1,
  }).format(n || 0);

export const fmtNumero = (n: number) => new Intl.NumberFormat('es-MX').format(n || 0);

export const fmtFecha = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });

/** Formatea una fecha en horario LOCAL como 'YYYY-MM-DD' (sin toISOString, que desfasa el día). */
export function aFechaLocal(fecha: Date): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/** Convierte 'YYYY-MM-DD' a 'dd/mm/yyyy' legible, sin pasar por objetos Date. */
export function aFechaLegible(iso: string): string {
  const [anio, mes, dia] = iso.slice(0, 10).split('-');
  return `${dia}/${mes}/${anio}`;
}

/** Etiqueta legible del período: una fecha si el rango es de un solo día. */
export function etiquetaDeRango({ desde, hasta }: { desde: string; hasta: string }): string {
  if (desde === '' || hasta === '') return 'rango incompleto';
  return desde === hasta
    ? aFechaLegible(desde)
    : `${aFechaLegible(desde)} – ${aFechaLegible(hasta)}`;
}

/** Convierte 'YYYY-MM-DD HH:mm' a 'dd/mm/yyyy HH:mm' (la hora es opcional). */
export function aFechaHoraLegible(valor: string): string {
  const [fecha, hora] = valor.split(' ');
  return hora ? `${aFechaLegible(fecha)} ${hora.slice(0, 5)}` : aFechaLegible(fecha);
}

// Eje X de las gráficas diarias: umbral de rango corto y control de saturación.
const DIAS_RANGO_CORTO = 31;
const PUNTOS_SIN_ALTERNAR = 16;
const MAX_ETIQUETAS_EJE = 11;

/**
 * Etiquetado del eje X compartido por las gráficas diarias: número de día si el
 * rango es corto y no cruza de mes; dd/mm en caso contrario. `paso` espacia las
 * etiquetas para que no se encimen (~10-12 máx). Requiere data no vacía.
 */
export function ejeXFechas(data: { fecha: string }[]): { paso: number; etiqueta: (fecha: string) => string } {
  const cruzaMes = data[0].fecha.slice(0, 7) !== data[data.length - 1].fecha.slice(0, 7);
  const esRangoCorto = data.length <= DIAS_RANGO_CORTO;
  const paso = esRangoCorto
    ? (data.length > PUNTOS_SIN_ALTERNAR ? 2 : 1)
    : Math.ceil(data.length / MAX_ETIQUETAS_EJE);
  const etiqueta = (fecha: string): string => {
    const [, mesTexto, diaTexto] = fecha.split('-');
    if (esRangoCorto && !cruzaMes) return String(Number(diaTexto));
    return `${diaTexto}/${mesTexto}`;
  };
  return { paso, etiqueta };
}
