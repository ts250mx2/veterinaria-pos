import { NextResponse } from 'next/server';
import db from '@/lib/db';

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
 */

// Catálogo fijo tblEstadosPago: 1 Pendiente, 2 Pagado, 3 Parcial, 4 Cancelado.
const ESTADO_PAGO_PAGADO = 2;
const ESTADOS_PAGO_PENDIENTES = [1, 3];

const DIAS_VENTANA_REFUERZOS = 30;
const DIAS_TOLERANCIA_VENCIDOS = 7;
const TOP_SERVICIOS = 10;
const TOP_REFUERZOS = 5;

const ANIO_MINIMO = 2000;
const ANIO_MAXIMO = 2100;

const REGEX_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const MS_POR_DIA = 86_400_000;
const DIAS_MAXIMOS_RANGO = 366;

interface FilaTotal {
  total: number | string | null;
}

interface FilaCitaDia {
  fecha: string;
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

/** Convierte valores de MySQL (DECIMAL llega como string) a número seguro. */
function aNumero(valor: number | string | null | undefined): number {
  const numero = Number(valor ?? 0);
  return Number.isFinite(numero) ? numero : 0;
}

/**
 * Convierte 'YYYY-MM-DD' a milisegundos UTC de la medianoche de ese día.
 * Devuelve null si el formato es incorrecto o la fecha no existe (ej. 2026-02-30).
 */
function fechaAUtc(fecha: string): number | null {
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
function utcAFecha(utc: number): string {
  const fecha = new Date(utc);
  const anio = fecha.getUTCFullYear();
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getUTCDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/**
 * Resuelve los parámetros de la petición a un rango inclusivo [desde, hasta]
 * expresado en milisegundos UTC, o devuelve el mensaje de error de validación.
 */
function resolverRango(
  searchParams: URLSearchParams
): { utcDesde: number; utcHasta: number } | { error: string } {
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

  // Compatibilidad: ?anio&mes (default: mes actual) → rango del mes completo.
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

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const rango = resolverRango(searchParams);
    if ('error' in rango) {
      return NextResponse.json({ message: rango.error }, { status: 400 });
    }
    const { utcDesde, utcHasta } = rango;

    // Rango semiabierto [inicio, fin) para aprovechar el índice de FechaCita.
    const inicio = `${utcAFecha(utcDesde)} 00:00:00`;
    const fin = `${utcAFecha(utcHasta + MS_POR_DIA)} 00:00:00`;

    // Consultas independientes: se ejecutan en paralelo.
    const [
      [clientesRows],
      [mascotasRows],
      [citasPeriodoRows],
      [ingresosRows],
      [pendientesRows],
      [refuerzosRows],
      [citasHoyRows],
      [citasPorDiaRows],
      [estadosCitaRows],
      [ingresosServicioRows],
      [topRefuerzosRows],
    ] = await Promise.all([
      db.query('SELECT COUNT(*) AS total FROM tblClientes WHERE Status = 1'),
      db.query('SELECT COUNT(*) AS total FROM tblMascotas WHERE Status = 1'),
      db.query(
        'SELECT COUNT(*) AS total FROM tblCitas WHERE Status = 1 AND FechaCita >= ? AND FechaCita < ?',
        [inicio, fin]
      ),
      db.query(
        `SELECT COALESCE(SUM(Costo), 0) AS total
         FROM tblCitas
         WHERE Status = 1 AND IdEstadoPago = ? AND FechaCita >= ? AND FechaCita < ?`,
        [ESTADO_PAGO_PAGADO, inicio, fin]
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
      db.query(
        `SELECT p.Producto AS Servicio, COALESCE(SUM(c.Costo), 0) AS total
         FROM tblCitas c
         JOIN tblProductos p ON p.IdProducto = c.IdServicio
         WHERE c.Status = 1 AND c.IdEstadoPago = ? AND c.FechaCita >= ? AND c.FechaCita < ?
         GROUP BY p.IdProducto, p.Producto
         ORDER BY total DESC
         LIMIT ${TOP_SERVICIOS}`,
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
    ]);

    // Serie diaria completa del rango: incluye con 0 los días sin citas.
    // DATE_FORMAT en SQL entrega la fecha ya como texto 'YYYY-MM-DD', lo que
    // evita desfases de zona horaria al serializar objetos Date del driver.
    const conteoPorFecha = new Map<string, number>();
    for (const fila of citasPorDiaRows as FilaCitaDia[]) {
      conteoPorFecha.set(String(fila.fecha), aNumero(fila.total));
    }
    const citasPorDia: { fecha: string; total: number }[] = [];
    for (let utcDia = utcDesde; utcDia <= utcHasta; utcDia += MS_POR_DIA) {
      const fecha = utcAFecha(utcDia);
      citasPorDia.push({ fecha, total: conteoPorFecha.get(fecha) ?? 0 });
    }

    return NextResponse.json({
      kpis: {
        totalClientes: aNumero((clientesRows as FilaTotal[])[0]?.total),
        totalMascotas: aNumero((mascotasRows as FilaTotal[])[0]?.total),
        citasPeriodo: aNumero((citasPeriodoRows as FilaTotal[])[0]?.total),
        ingresosPeriodo: aNumero((ingresosRows as FilaTotal[])[0]?.total),
        pendientesPago: aNumero((pendientesRows as FilaTotal[])[0]?.total),
        proximosRefuerzos: aNumero((refuerzosRows as FilaTotal[])[0]?.total),
        citasHoy: aNumero((citasHoyRows as FilaTotal[])[0]?.total),
      },
      citasPorDia,
      estadosCita: (estadosCitaRows as FilaEstadoCita[]).map((fila) => ({
        IdEstadoCita: fila.IdEstadoCita,
        EstadoCita: fila.EstadoCita,
        total: aNumero(fila.total),
      })),
      ingresosPorServicio: (ingresosServicioRows as FilaIngresoServicio[]).map((fila) => ({
        Servicio: fila.Servicio,
        total: aNumero(fila.total),
      })),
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
