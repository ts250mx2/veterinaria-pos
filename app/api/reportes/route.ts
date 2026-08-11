import { NextResponse } from 'next/server';
import db from '@/lib/db';

/**
 * API de reportes de la veterinaria.
 *
 * GET /api/reportes?tipo=...&anio=&mes=&dias=&mascota=
 * Cada tipo devuelve { columns, rows } listo para renderizar en una tabla
 * genérica. El campo opcional `format` de cada columna indica al cliente
 * cómo formatear la celda (moneda es-MX, fecha dd/mm/yyyy o número).
 */

interface Columna {
  key: string;
  label: string;
  format?: 'moneda' | 'fecha' | 'numero';
}

interface ResultadoReporte {
  columns: Columna[];
  rows: Record<string, unknown>[];
}

type Fila = Record<string, unknown>;

const TIPOS_VALIDOS = new Set([
  'citas-mes',
  'ingresos-servicio',
  'clientes-frecuentes',
  'vacunas-proximas',
  'historial-mascota',
  'pendientes-pago',
]);

const MESES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const ANIO_MINIMO = 2000;
const ANIO_MAXIMO = 2100;
const DIAS_DEFAULT = 30;
const DIAS_MAXIMO = 365;

/** Año válido o el año actual como respaldo. */
function parseAnio(valor: string | null): number {
  const anio = parseInt(valor ?? '', 10);
  if (Number.isNaN(anio) || anio < ANIO_MINIMO || anio > ANIO_MAXIMO) {
    return new Date().getFullYear();
  }
  return anio;
}

/** Mes 1-12 o null si no se envió / no es válido (se interpreta como "todos"). */
function parseMes(valor: string | null): number | null {
  const mes = parseInt(valor ?? '', 10);
  if (Number.isNaN(mes) || mes < 1 || mes > 12) return null;
  return mes;
}

/** Días del horizonte de vacunas, acotado a 1..365. */
function parseDias(valor: string | null): number {
  const dias = parseInt(valor ?? '', 10);
  if (Number.isNaN(dias) || dias < 1) return DIAS_DEFAULT;
  return Math.min(dias, DIAS_MAXIMO);
}

/** Reporte 1: citas por mes de un año (incluye los 12 meses aunque vayan en cero). */
async function reporteCitasMes(anio: number): Promise<ResultadoReporte> {
  const [rows] = await db.query(
    `SELECT MONTH(c.FechaCita) AS mesNum,
            COUNT(*) AS totalCitas,
            SUM(c.IdEstadoCita = 3) AS completadas,
            SUM(c.IdEstadoCita = 4) AS canceladas,
            SUM(CASE WHEN c.IdEstadoPago = 2 THEN c.Costo ELSE 0 END) AS ingresos
     FROM tblCitas c
     WHERE c.Status = 1 AND YEAR(c.FechaCita) = ?
     GROUP BY MONTH(c.FechaCita)`,
    [anio]
  );

  const porMes = new Map<number, Fila>();
  for (const fila of rows as Fila[]) {
    porMes.set(Number(fila.mesNum), fila);
  }

  const filas: Fila[] = MESES_ES.map((nombre, indice) => {
    const fila = porMes.get(indice + 1);
    return {
      mes: nombre,
      totalCitas: Number(fila?.totalCitas ?? 0),
      completadas: Number(fila?.completadas ?? 0),
      canceladas: Number(fila?.canceladas ?? 0),
      ingresos: Number(fila?.ingresos ?? 0),
    };
  });

  return {
    columns: [
      { key: 'mes', label: 'Mes' },
      { key: 'totalCitas', label: 'Total citas', format: 'numero' },
      { key: 'completadas', label: 'Completadas', format: 'numero' },
      { key: 'canceladas', label: 'Canceladas', format: 'numero' },
      { key: 'ingresos', label: 'Ingresos', format: 'moneda' },
    ],
    rows: filas,
  };
}

/** Reporte 2: ingresos por servicio en un año (mes opcional). */
async function reporteIngresosServicio(anio: number, mes: number | null): Promise<ResultadoReporte> {
  const condiciones = ['c.Status = 1', 'YEAR(c.FechaCita) = ?'];
  const parametros: number[] = [anio];
  if (mes !== null) {
    condiciones.push('MONTH(c.FechaCita) = ?');
    parametros.push(mes);
  }

  const [rows] = await db.query(
    `SELECT p.Producto AS servicio,
            COUNT(*) AS citas,
            SUM(CASE WHEN c.IdEstadoPago = 2 THEN c.Costo ELSE 0 END) AS ingresos,
            SUM(CASE WHEN c.IdEstadoPago IN (1, 3) THEN c.Costo ELSE 0 END) AS pendiente
     FROM tblCitas c
     INNER JOIN tblProductos p ON p.IdProducto = c.IdServicio
     WHERE ${condiciones.join(' AND ')}
     GROUP BY p.IdProducto, p.Producto
     ORDER BY ingresos DESC`,
    parametros
  );

  return {
    columns: [
      { key: 'servicio', label: 'Servicio' },
      { key: 'citas', label: 'Citas', format: 'numero' },
      { key: 'ingresos', label: 'Ingresos', format: 'moneda' },
      { key: 'pendiente', label: 'Pendiente', format: 'moneda' },
    ],
    rows: rows as Fila[],
  };
}

/** Reporte 3: top 20 de clientes por número de citas (mes opcional). */
async function reporteClientesFrecuentes(anio: number, mes: number | null): Promise<ResultadoReporte> {
  const condiciones = ['c.Status = 1', 'cl.Status = 1', 'YEAR(c.FechaCita) = ?'];
  const parametros: number[] = [anio];
  if (mes !== null) {
    condiciones.push('MONTH(c.FechaCita) = ?');
    parametros.push(mes);
  }

  const [rows] = await db.query(
    `SELECT cl.NombreCliente AS cliente,
            cl.Telefono AS telefono,
            COUNT(*) AS citas,
            COUNT(DISTINCT c.IdMascota) AS mascotas,
            SUM(CASE WHEN c.IdEstadoPago = 2 THEN c.Costo ELSE 0 END) AS totalGastado
     FROM tblCitas c
     INNER JOIN tblClientes cl ON cl.IdCliente = c.IdCliente
     WHERE ${condiciones.join(' AND ')}
     GROUP BY c.IdCliente, cl.NombreCliente, cl.Telefono
     ORDER BY citas DESC, totalGastado DESC
     LIMIT 20`,
    parametros
  );

  return {
    columns: [
      { key: 'cliente', label: 'Cliente' },
      { key: 'telefono', label: 'Teléfono' },
      { key: 'citas', label: 'Citas', format: 'numero' },
      { key: 'mascotas', label: 'Mascotas', format: 'numero' },
      { key: 'totalGastado', label: 'Total gastado', format: 'moneda' },
    ],
    rows: rows as Fila[],
  };
}

/** Reporte 4: refuerzos de vacunas entre hoy y hoy + N días. */
async function reporteVacunasProximas(dias: number): Promise<ResultadoReporte> {
  const [rows] = await db.query(
    `SELECT m.NombreMascota AS mascota,
            cl.NombreCliente AS dueno,
            cl.Telefono AS telefono,
            h.Vacunas AS vacunas,
            DATE_FORMAT(h.ProximoRefuerzo, '%Y-%m-%d') AS proximoRefuerzo,
            DATEDIFF(h.ProximoRefuerzo, CURDATE()) AS diasFaltantes
     FROM tblHistorialClinico h
     INNER JOIN tblMascotas m ON m.IdMascota = h.IdMascota
     INNER JOIN tblClientes cl ON cl.IdCliente = m.IdCliente
     WHERE h.Status = 1 AND m.Status = 1 AND cl.Status = 1
       AND h.ProximoRefuerzo IS NOT NULL
       AND h.ProximoRefuerzo BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)
     ORDER BY h.ProximoRefuerzo ASC`,
    [dias]
  );

  return {
    columns: [
      { key: 'mascota', label: 'Mascota' },
      { key: 'dueno', label: 'Dueño' },
      { key: 'telefono', label: 'Teléfono' },
      { key: 'vacunas', label: 'Vacunas' },
      { key: 'proximoRefuerzo', label: 'Próximo refuerzo', format: 'fecha' },
      { key: 'diasFaltantes', label: 'Días faltantes', format: 'numero' },
    ],
    rows: rows as Fila[],
  };
}

/** Reporte 5: historial clínico completo de una mascota. */
async function reporteHistorialMascota(idMascota: number): Promise<ResultadoReporte> {
  const [rows] = await db.query(
    `SELECT DATE_FORMAT(h.FechaVisita, '%Y-%m-%d') AS fecha,
            v.NombreVeterinario AS veterinario,
            h.Peso AS peso,
            h.Diagnostico AS diagnostico,
            h.Tratamiento AS tratamiento,
            h.Vacunas AS vacunas,
            h.Desparasitacion AS desparasitacion,
            DATE_FORMAT(h.ProximoRefuerzo, '%Y-%m-%d') AS proximoRefuerzo
     FROM tblHistorialClinico h
     LEFT JOIN tblVeterinarios v ON v.IdVeterinario = h.IdVeterinario
     WHERE h.Status = 1 AND h.IdMascota = ?
     ORDER BY h.FechaVisita DESC`,
    [idMascota]
  );

  return {
    columns: [
      { key: 'fecha', label: 'Fecha', format: 'fecha' },
      { key: 'veterinario', label: 'Veterinario' },
      { key: 'peso', label: 'Peso (kg)', format: 'numero' },
      { key: 'diagnostico', label: 'Diagnóstico' },
      { key: 'tratamiento', label: 'Tratamiento' },
      { key: 'vacunas', label: 'Vacunas' },
      { key: 'desparasitacion', label: 'Desparasitación' },
      { key: 'proximoRefuerzo', label: 'Próximo refuerzo', format: 'fecha' },
    ],
    rows: rows as Fila[],
  };
}

/** Reporte 6: citas activas con pago pendiente o parcial. */
async function reportePendientesPago(): Promise<ResultadoReporte> {
  const [rows] = await db.query(
    `SELECT DATE_FORMAT(c.FechaCita, '%Y-%m-%d') AS fecha,
            cl.NombreCliente AS cliente,
            cl.Telefono AS telefono,
            m.NombreMascota AS mascota,
            p.Producto AS servicio,
            c.Costo AS costo,
            ep.EstadoPago AS estadoPago
     FROM tblCitas c
     INNER JOIN tblClientes cl ON cl.IdCliente = c.IdCliente
     INNER JOIN tblMascotas m ON m.IdMascota = c.IdMascota
     LEFT JOIN tblProductos p ON p.IdProducto = c.IdServicio
     LEFT JOIN tblEstadosPago ep ON ep.IdEstadoPago = c.IdEstadoPago
     WHERE c.Status = 1 AND c.IdEstadoPago IN (1, 3)
     ORDER BY c.FechaCita ASC`,
    []
  );

  return {
    columns: [
      { key: 'fecha', label: 'Fecha', format: 'fecha' },
      { key: 'cliente', label: 'Cliente' },
      { key: 'telefono', label: 'Teléfono' },
      { key: 'mascota', label: 'Mascota' },
      { key: 'servicio', label: 'Servicio' },
      { key: 'costo', label: 'Costo', format: 'moneda' },
      { key: 'estadoPago', label: 'Estado de pago' },
    ],
    rows: rows as Fila[],
  };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const tipo = searchParams.get('tipo') ?? '';

    // Whitelist de tipos: nunca se interpola el parámetro en el SQL.
    if (!TIPOS_VALIDOS.has(tipo)) {
      return NextResponse.json({ message: 'Tipo de reporte no válido' }, { status: 400 });
    }

    const anio = parseAnio(searchParams.get('anio'));
    const mes = parseMes(searchParams.get('mes'));
    const dias = parseDias(searchParams.get('dias'));

    let reporte: ResultadoReporte;

    switch (tipo) {
      case 'citas-mes':
        reporte = await reporteCitasMes(anio);
        break;
      case 'ingresos-servicio':
        reporte = await reporteIngresosServicio(anio, mes);
        break;
      case 'clientes-frecuentes':
        reporte = await reporteClientesFrecuentes(anio, mes);
        break;
      case 'vacunas-proximas':
        reporte = await reporteVacunasProximas(dias);
        break;
      case 'historial-mascota': {
        const idMascota = parseInt(searchParams.get('mascota') ?? '', 10);
        if (Number.isNaN(idMascota) || idMascota < 1) {
          return NextResponse.json({ message: 'Selecciona una mascota válida' }, { status: 400 });
        }
        reporte = await reporteHistorialMascota(idMascota);
        break;
      }
      default:
        reporte = await reportePendientesPago();
        break;
    }

    return NextResponse.json(reporte);
  } catch {
    return NextResponse.json({ message: 'Error al generar el reporte' }, { status: 500 });
  }
}
