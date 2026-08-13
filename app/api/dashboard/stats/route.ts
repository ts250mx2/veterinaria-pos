import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { aNumero, limitesSql, MS_POR_DIA, resolverRango, utcAFecha } from '@/lib/dashboard-rango';

/**
 * Estadísticas del dashboard ejecutivo veterinario.
 *
 * GET /api/dashboard/stats?desde=YYYY-MM-DD&hasta=YYYY-MM-DD
 * Ambas fechas son INCLUSIVAS y el rango máximo permitido es de 366 días.
 *
 * Compatibilidad: si no llegan desde/hasta se aceptan los parámetros
 * ?anio=YYYY&mes=1..12 (default: año y mes actuales) y se usa el mes
 * completo como rango. Todas las citas consideradas excluyen registros
 * con Status = 0 (eliminados).
 *
 * Ingresos del período = ventas POS no canceladas + citas pagadas SIN venta
 * ligada (IdVenta IS NULL). Una cita cobrada por el POS ya vive en tblVentas,
 * por lo que excluirla del lado de citas evita el doble conteo.
 * Gastos del período = suma de tblGastos activos (Status = 1) en el rango.
 *
 * Series diarias (citasPorDia, ventasPorDia, gastosPorDia): cubren el rango
 * completo con 0 en los días sin registros. ventasPorCategoria agrupa los
 * renglones vendidos por categoría de producto ('Sin categoría' si no tiene).
 */

// Catálogo fijo tblEstadosPago: 1 Pendiente, 2 Pagado, 3 Parcial, 4 Cancelado.
const ESTADO_PAGO_PAGADO = 2;
const ESTADOS_PAGO_PENDIENTES = [1, 3];

const DIAS_VENTANA_REFUERZOS = 30;
const DIAS_TOLERANCIA_VENCIDOS = 7;
const TOP_SERVICIOS = 10;
const TOP_REFUERZOS = 5;

interface FilaTotal {
  total: number | string | null;
}

/** Fila genérica de serie diaria: citas, ventas o gastos agrupados por fecha. */
interface FilaSerieDia {
  fecha: string;
  total: number | string;
}

interface FilaVentaCategoria {
  Categoria: string;
  total: number | string;
}

interface FilaEstadoCita {
  IdEstadoCita: number;
  EstadoCita: string;
  total: number | string;
}

interface FilaIngresoServicio {
  Servicio: string;
  total: number | string;
}

interface FilaRefuerzo {
  IdMascota: number;
  NombreMascota: string;
  NombreCliente: string;
  ProximoRefuerzo: string;
  diasFaltantes: number | string;
}

/**
 * Construye la serie diaria completa del rango [utcDesde, utcHasta] a partir
 * de filas agregadas por SQL, incluyendo con 0 los días sin registros.
 * DATE_FORMAT en SQL entrega la fecha ya como texto 'YYYY-MM-DD', lo que
 * evita desfases de zona horaria al serializar objetos Date del driver.
 */
function serieDiariaCompleta(
  filas: FilaSerieDia[],
  utcDesde: number,
  utcHasta: number
): { fecha: string; total: number }[] {
  const totalPorFecha = new Map<string, number>();
  for (const fila of filas) {
    totalPorFecha.set(String(fila.fecha), aNumero(fila.total));
  }
  const serie: { fecha: string; total: number }[] = [];
  for (let utcDia = utcDesde; utcDia <= utcHasta; utcDia += MS_POR_DIA) {
    const fecha = utcAFecha(utcDia);
    serie.push({ fecha, total: totalPorFecha.get(fecha) ?? 0 });
  }
  return serie;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const rango = resolverRango(searchParams);
    if ('error' in rango) {
      return NextResponse.json({ message: rango.error }, { status: 400 });
    }
    const { utcDesde, utcHasta } = rango;

    // Rango semiabierto [inicio, fin) para aprovechar el índice de FechaCita.
    const { inicio, fin } = limitesSql(rango);

    // Consultas independientes: se ejecutan en paralelo.
    const [
      [clientesRows],
      [mascotasRows],
      [citasPeriodoRows],
      [ventasPeriodoRows],
      [citasCobradasFueraPosRows],
      [gastosRows],
      [pendientesRows],
      [refuerzosRows],
      [citasHoyRows],
      [citasPorDiaRows],
      [estadosCitaRows],
      [serviciosVentasRows],
      [serviciosCitasRows],
      [topRefuerzosRows],
      [ventasPorDiaRows],
      [ventasPorCategoriaRows],
      [gastosPorDiaRows],
    ] = await Promise.all([
      db.query('SELECT COUNT(*) AS total FROM tblClientes WHERE Status = 1'),
      db.query('SELECT COUNT(*) AS total FROM tblMascotas WHERE Status = 1'),
      db.query(
        'SELECT COUNT(*) AS total FROM tblCitas WHERE Status = 1 AND FechaCita >= ? AND FechaCita < ?',
        [inicio, fin]
      ),
      // Ingresos parte 1: ventas del POS no canceladas dentro del rango.
      db.query(
        `SELECT COALESCE(SUM(Total), 0) AS total
         FROM tblVentas
         WHERE Cancelada = 0 AND FechaVenta >= ? AND FechaVenta < ?`,
        [inicio, fin]
      ),
      // Ingresos parte 2: citas pagadas SIN venta ligada (evita doble conteo
      // con las citas que ya se cobraron por el POS).
      db.query(
        `SELECT COALESCE(SUM(Costo), 0) AS total
         FROM tblCitas
         WHERE Status = 1 AND IdEstadoPago = ? AND IdVenta IS NULL
           AND FechaCita >= ? AND FechaCita < ?`,
        [ESTADO_PAGO_PAGADO, inicio, fin]
      ),
      // Gastos activos del período.
      db.query(
        `SELECT COALESCE(SUM(Monto), 0) AS total
         FROM tblGastos
         WHERE Status = 1 AND FechaGasto >= ? AND FechaGasto < ?`,
        [inicio, fin]
      ),
      db.query(
        `SELECT COALESCE(SUM(Costo), 0) AS total
         FROM tblCitas
         WHERE Status = 1 AND IdEstadoPago IN (?, ?) AND FechaCita >= ? AND FechaCita < ?`,
        [...ESTADOS_PAGO_PENDIENTES, inicio, fin]
      ),
      db.query(
        `SELECT COUNT(*) AS total
         FROM tblHistorialClinico h
         JOIN tblMascotas m ON m.IdMascota = h.IdMascota AND m.Status = 1
         WHERE h.Status = 1
           AND h.ProximoRefuerzo BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)`,
        [DIAS_VENTANA_REFUERZOS]
      ),
      db.query(
        'SELECT COUNT(*) AS total FROM tblCitas WHERE Status = 1 AND DATE(FechaCita) = CURDATE()'
      ),
      db.query(
        `SELECT DATE_FORMAT(FechaCita, '%Y-%m-%d') AS fecha, COUNT(*) AS total
         FROM tblCitas
         WHERE Status = 1 AND FechaCita >= ? AND FechaCita < ?
         GROUP BY fecha
         ORDER BY fecha ASC`,
        [inicio, fin]
      ),
      db.query(
        `SELECT e.IdEstadoCita, e.EstadoCita, COUNT(c.IdCita) AS total
         FROM tblEstadosCita e
         LEFT JOIN tblCitas c
           ON c.IdEstadoCita = e.IdEstadoCita
          AND c.Status = 1
          AND c.FechaCita >= ? AND c.FechaCita < ?
         WHERE e.Status = 1
         GROUP BY e.IdEstadoCita, e.EstadoCita
         ORDER BY e.IdEstadoCita ASC`,
        [inicio, fin]
      ),
      // Ingresos por servicio parte 1: renglones de servicio vendidos en el POS.
      db.query(
        `SELECT p.Producto AS Servicio, COALESCE(SUM(d.Cantidad * d.Precio), 0) AS total
         FROM tblDetalleVentas d
         JOIN tblVentas v
           ON v.IdVenta = d.IdVenta
          AND v.Cancelada = 0
          AND v.FechaVenta >= ? AND v.FechaVenta < ?
         JOIN tblProductos p ON p.IdProducto = d.IdProducto
         WHERE p.EsServicio = 1
         GROUP BY p.IdProducto, p.Producto`,
        [inicio, fin]
      ),
      // Ingresos por servicio parte 2: citas pagadas sin venta ligada,
      // agrupadas por su servicio (misma regla anti doble conteo del KPI).
      db.query(
        `SELECT p.Producto AS Servicio, COALESCE(SUM(c.Costo), 0) AS total
         FROM tblCitas c
         JOIN tblProductos p ON p.IdProducto = c.IdServicio
         WHERE c.Status = 1 AND c.IdEstadoPago = ? AND c.IdVenta IS NULL
           AND c.FechaCita >= ? AND c.FechaCita < ?
         GROUP BY p.IdProducto, p.Producto`,
        [ESTADO_PAGO_PAGADO, inicio, fin]
      ),
      db.query(
        `SELECT h.IdMascota, m.NombreMascota, cl.NombreCliente,
                DATE_FORMAT(h.ProximoRefuerzo, '%Y-%m-%d') AS ProximoRefuerzo,
                DATEDIFF(h.ProximoRefuerzo, CURDATE()) AS diasFaltantes
         FROM tblHistorialClinico h
         JOIN tblMascotas m ON m.IdMascota = h.IdMascota AND m.Status = 1
         JOIN tblClientes cl ON cl.IdCliente = m.IdCliente
         WHERE h.Status = 1
           AND h.ProximoRefuerzo IS NOT NULL
           AND h.ProximoRefuerzo >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
         ORDER BY h.ProximoRefuerzo ASC
         LIMIT ${TOP_REFUERZOS}`,
        [DIAS_TOLERANCIA_VENCIDOS]
      ),
      // Ventas por día: monto de ventas POS no canceladas agrupado por fecha.
      db.query(
        `SELECT DATE_FORMAT(FechaVenta, '%Y-%m-%d') AS fecha,
                COALESCE(SUM(Total), 0) AS total
         FROM tblVentas
         WHERE Cancelada = 0 AND FechaVenta >= ? AND FechaVenta < ?
         GROUP BY fecha
         ORDER BY fecha ASC`,
        [inicio, fin]
      ),
      // Ventas por categoría: renglones vendidos agrupados por la categoría
      // del producto; sin categoría o sin match cae en 'Sin categoría'.
      db.query(
        `SELECT COALESCE(c.Categoria, 'Sin categoría') AS Categoria,
                COALESCE(SUM(d.Cantidad * d.Precio), 0) AS total
         FROM tblDetalleVentas d
         JOIN tblVentas v
           ON v.IdVenta = d.IdVenta
          AND v.Cancelada = 0
          AND v.FechaVenta >= ? AND v.FechaVenta < ?
         JOIN tblProductos p ON p.IdProducto = d.IdProducto
         LEFT JOIN tblCategorias c ON c.IdCategoria = p.IdCategoria
         GROUP BY COALESCE(c.Categoria, 'Sin categoría')
         ORDER BY total DESC`,
        [inicio, fin]
      ),
      // Gastos por día: gastos activos agrupados por fecha.
      db.query(
        `SELECT DATE_FORMAT(FechaGasto, '%Y-%m-%d') AS fecha,
                COALESCE(SUM(Monto), 0) AS total
         FROM tblGastos
         WHERE Status = 1 AND FechaGasto >= ? AND FechaGasto < ?
         GROUP BY fecha
         ORDER BY fecha ASC`,
        [inicio, fin]
      ),
    ]);

    // Series diarias completas del rango: incluyen con 0 los días sin datos.
    const citasPorDia = serieDiariaCompleta(citasPorDiaRows as FilaSerieDia[], utcDesde, utcHasta);
    const ventasPorDia = serieDiariaCompleta(ventasPorDiaRows as FilaSerieDia[], utcDesde, utcHasta);
    const gastosPorDia = serieDiariaCompleta(gastosPorDiaRows as FilaSerieDia[], utcDesde, utcHasta);

    // Fusión de las dos fuentes de ingresos por servicio (POS + citas sin
    // venta ligada): se suma por nombre de servicio, orden descendente, top 10.
    const totalPorServicio = new Map<string, number>();
    const filasServicio = [
      ...(serviciosVentasRows as FilaIngresoServicio[]),
      ...(serviciosCitasRows as FilaIngresoServicio[]),
    ];
    for (const fila of filasServicio) {
      const acumulado = totalPorServicio.get(fila.Servicio) ?? 0;
      totalPorServicio.set(fila.Servicio, acumulado + aNumero(fila.total));
    }
    const ingresosPorServicio = [...totalPorServicio.entries()]
      .map(([Servicio, total]) => ({ Servicio, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, TOP_SERVICIOS);

    // KPIs financieros: ingresos (ventas POS + citas pagadas sin venta),
    // gastos activos y balance del período.
    const ingresosPeriodo =
      aNumero((ventasPeriodoRows as FilaTotal[])[0]?.total) +
      aNumero((citasCobradasFueraPosRows as FilaTotal[])[0]?.total);
    const gastosPeriodo = aNumero((gastosRows as FilaTotal[])[0]?.total);

    return NextResponse.json({
      kpis: {
        totalClientes: aNumero((clientesRows as FilaTotal[])[0]?.total),
        totalMascotas: aNumero((mascotasRows as FilaTotal[])[0]?.total),
        citasPeriodo: aNumero((citasPeriodoRows as FilaTotal[])[0]?.total),
        ingresosPeriodo,
        gastosPeriodo,
        balancePeriodo: ingresosPeriodo - gastosPeriodo,
        pendientesPago: aNumero((pendientesRows as FilaTotal[])[0]?.total),
        proximosRefuerzos: aNumero((refuerzosRows as FilaTotal[])[0]?.total),
        citasHoy: aNumero((citasHoyRows as FilaTotal[])[0]?.total),
      },
      citasPorDia,
      ventasPorDia,
      gastosPorDia,
      ventasPorCategoria: (ventasPorCategoriaRows as FilaVentaCategoria[]).map((fila) => ({
        Categoria: fila.Categoria,
        total: aNumero(fila.total),
      })),
      estadosCita: (estadosCitaRows as FilaEstadoCita[]).map((fila) => ({
        IdEstadoCita: fila.IdEstadoCita,
        EstadoCita: fila.EstadoCita,
        total: aNumero(fila.total),
      })),
      ingresosPorServicio,
      topRefuerzos: (topRefuerzosRows as FilaRefuerzo[]).map((fila) => ({
        IdMascota: fila.IdMascota,
        NombreMascota: fila.NombreMascota,
        NombreCliente: fila.NombreCliente,
        ProximoRefuerzo: fila.ProximoRefuerzo,
        diasFaltantes: aNumero(fila.diasFaltantes),
      })),
    });
  } catch (error) {
    console.error('Dashboard stats GET error:', error);
    return NextResponse.json(
      { message: 'Error al obtener estadísticas del dashboard' },
      { status: 500 }
    );
  }
}
