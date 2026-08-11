import { NextResponse } from 'next/server';
import db from '@/lib/db';

/**
 * Historial unificado de movimientos con filtro de período.
 *
 * GET /api/movements/history?desde=YYYY-MM-DD&hasta=YYYY-MM-DD
 * - Ambas fechas son INCLUSIVAS; se envían las dos o ninguna
 *   (sin parámetros se usa el mes actual).
 * - Une: aperturas de caja (fondo inicial), ventas no canceladas (con
 *   IdVenta como Referencia para abrir el detalle del ticket), gastos
 *   activos (monto negativo para su visualización) y las entradas/salidas
 *   históricas de tblMovimientos (datos viejos).
 * - Respuesta: { rows, totales: { totalVentas, totalGastos, balance } }.
 */

const REGEX_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const MS_POR_DIA = 86_400_000;

interface FilaTotal {
  total: number | string | null;
}

/** Convierte valores de MySQL (DECIMAL llega como string) a número seguro. */
function aNumero(valor: number | string | null | undefined): number {
  const numero = Number(valor ?? 0);
  return Number.isFinite(numero) ? numero : 0;
}

/** Formatea una fecha en horario LOCAL como 'YYYY-MM-DD' (sin toISOString, que desfasa el día). */
function aFechaLocal(fecha: Date): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/** Valida que 'YYYY-MM-DD' sea una fecha real (rechaza p. ej. 2026-02-30). */
function esFechaValida(fecha: string): boolean {
  if (!REGEX_FECHA.test(fecha)) return false;
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const verificacion = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    verificacion.getUTCFullYear() === anio &&
    verificacion.getUTCMonth() === mes - 1 &&
    verificacion.getUTCDate() === dia
  );
}

/** Día siguiente a 'YYYY-MM-DD' (para el límite exclusivo del rango). */
function diaSiguiente(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const siguiente = new Date(Date.UTC(anio, mes - 1, dia) + MS_POR_DIA);
  const mesTexto = String(siguiente.getUTCMonth() + 1).padStart(2, '0');
  const diaTexto = String(siguiente.getUTCDate()).padStart(2, '0');
  return `${siguiente.getUTCFullYear()}-${mesTexto}-${diaTexto}`;
}

/** Resuelve los parámetros a un rango inclusivo [desde, hasta] o a un error de validación. */
function resolverRango(
  searchParams: URLSearchParams
): { desde: string; hasta: string } | { error: string } {
  const desde = searchParams.get('desde');
  const hasta = searchParams.get('hasta');

  if (desde !== null || hasta !== null) {
    if (desde === null || hasta === null) {
      return { error: 'Se requieren ambos parámetros: desde y hasta (YYYY-MM-DD)' };
    }
    if (!esFechaValida(desde)) {
      return { error: 'Parámetro desde inválido: se espera una fecha real con formato YYYY-MM-DD' };
    }
    if (!esFechaValida(hasta)) {
      return { error: 'Parámetro hasta inválido: se espera una fecha real con formato YYYY-MM-DD' };
    }
    if (desde > hasta) {
      return { error: 'El parámetro desde debe ser menor o igual que hasta' };
    }
    return { desde, hasta };
  }

  // Sin parámetros: mes actual completo (horario local del servidor).
  const hoy = new Date();
  const primerDia = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  const ultimoDia = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);
  return { desde: aFechaLocal(primerDia), hasta: aFechaLocal(ultimoDia) };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rango = resolverRango(searchParams);
    if ('error' in rango) {
      return NextResponse.json({ message: rango.error }, { status: 400 });
    }

    // Rango semiabierto [inicio, fin) sobre la columna de fecha de cada fuente.
    const inicio = `${rango.desde} 00:00:00`;
    const fin = `${diaSiguiente(rango.hasta)} 00:00:00`;

    const [[rows], [ventasRows], [gastosRows]] = await Promise.all([
      db.query(
        `
        SELECT CONCAT('A-', a.IdApertura) AS Id,
               a.IdApertura,
               'apertura' AS Tipo,
               'Apertura de caja (fondo inicial)' AS Concepto,
               a.FondoCaja AS Monto,
               a.FechaApertura AS Fecha,
               NULL AS Referencia,
               NULL AS Observaciones
        FROM tblAperturasCierres a
        WHERE a.FechaApertura >= ? AND a.FechaApertura < ?
        UNION ALL
        SELECT CONCAT('V-', v.IdVenta),
               v.IdApertura,
               'venta',
               CONCAT('Venta ', IFNULL(v.Folio, CONCAT('#', v.IdVenta))),
               v.Total,
               v.FechaVenta,
               v.IdVenta,
               NULL
        FROM tblVentas v
        WHERE v.Cancelada = 0 AND v.FechaVenta >= ? AND v.FechaVenta < ?
        UNION ALL
        SELECT CONCAT('G-', g.IdGasto),
               g.IdApertura,
               'gasto',
               g.Concepto,
               -g.Monto,
               g.FechaGasto,
               g.IdGasto,
               g.Observaciones
        FROM tblGastos g
        WHERE g.Status = 1 AND g.FechaGasto >= ? AND g.FechaGasto < ?
        UNION ALL
        SELECT CONCAT('M-', m.IdMovimiento),
               m.IdApertura,
               IF(m.Efectivo >= 0, 'entrada', 'salida'),
               m.Concepto,
               m.Efectivo,
               m.FechaRetiro,
               NULL,
               NULL
        FROM tblMovimientos m
        WHERE m.FechaRetiro >= ? AND m.FechaRetiro < ?
        ORDER BY Fecha DESC
        `,
        [inicio, fin, inicio, fin, inicio, fin, inicio, fin]
      ),
      db.query(
        'SELECT COALESCE(SUM(Total), 0) AS total FROM tblVentas WHERE Cancelada = 0 AND FechaVenta >= ? AND FechaVenta < ?',
        [inicio, fin]
      ),
      db.query(
        'SELECT COALESCE(SUM(Monto), 0) AS total FROM tblGastos WHERE Status = 1 AND FechaGasto >= ? AND FechaGasto < ?',
        [inicio, fin]
      ),
    ]);

    const totalVentas = aNumero((ventasRows as FilaTotal[])[0]?.total);
    const totalGastos = aNumero((gastosRows as FilaTotal[])[0]?.total);
    const balance = Math.round((totalVentas - totalGastos) * 100) / 100;

    return NextResponse.json({ rows, totales: { totalVentas, totalGastos, balance } });
  } catch (error) {
    console.error('Movements history error:', error);
    return NextResponse.json(
      { message: 'Error al consultar el historial de movimientos' },
      { status: 500 }
    );
  }
}
