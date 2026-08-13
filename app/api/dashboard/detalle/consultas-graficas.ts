import db from '@/lib/db';
import { aNumero } from '@/lib/dashboard-rango';
import {
  LIMITE_FILAS_DETALLE,
  type ColumnaDetalle,
  type RespuestaDetalle,
} from '@/lib/dashboard-detalle';
import {
  agregado,
  conParticipacion,
  ESTADO_PAGO_PAGADO,
  listar,
  respuesta,
  type ContextoDetalle,
  type FilaCruda,
} from './comunes';

/**
 * Detalle de las gráficas: la tabla con los números que dibuja cada rectángulo,
 * incluida la columna de participación sobre el total del período.
 */

/** Ventas por categoría: partidas, unidades y monto de cada categoría vendida. */
export async function detalleVentasCategoria({ inicio, fin }: ContextoDetalle): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'Categoria', etiqueta: 'Categoría' },
    { clave: 'Partidas', etiqueta: 'Partidas', tipo: 'numero' },
    { clave: 'Unidades', etiqueta: 'Unidades', tipo: 'numero' },
    { clave: 'Monto', etiqueta: 'Monto', tipo: 'moneda' },
    { clave: 'Participacion', etiqueta: 'Participación', tipo: 'porcentaje' },
  ];

  const { filas, truncado } = await listar(
    `SELECT COALESCE(cat.Categoria, 'Sin categoría') AS Categoria,
            COUNT(*) AS Partidas,
            COALESCE(SUM(d.Cantidad), 0) AS Unidades,
            COALESCE(SUM(d.Cantidad * d.Precio), 0) AS Monto
     FROM tblDetalleVentas d
     JOIN tblVentas v
       ON v.IdVenta = d.IdVenta
      AND v.Cancelada = 0
      AND v.FechaVenta >= ? AND v.FechaVenta < ?
     JOIN tblProductos p ON p.IdProducto = d.IdProducto
     LEFT JOIN tblCategorias cat ON cat.IdCategoria = p.IdCategoria
     GROUP BY COALESCE(cat.Categoria, 'Sin categoría')
     ORDER BY Monto DESC`,
    [inicio, fin]
  );

  const granTotal = filas.reduce((acumulado, fila) => acumulado + aNumero(fila.Monto), 0);

  return respuesta(
    columnas,
    conParticipacion(filas, 'Monto', granTotal),
    [
      { etiqueta: 'Categorías vendidas', valor: filas.length, tipo: 'numero' },
      { etiqueta: 'Monto vendido', valor: granTotal, tipo: 'moneda' },
    ],
    truncado
  );
}

/** Gastos por día: cuántos gastos y cuánto se gastó en cada día del período. */
export async function detalleGastosDia({ inicio, fin }: ContextoDetalle): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'Fecha', etiqueta: 'Día', tipo: 'fecha' },
    { clave: 'Gastos', etiqueta: 'Gastos', tipo: 'numero' },
    { clave: 'Monto', etiqueta: 'Monto', tipo: 'moneda' },
    { clave: 'Participacion', etiqueta: 'Participación', tipo: 'porcentaje' },
  ];

  const [{ filas, truncado }, totales] = await Promise.all([
    listar(
      `SELECT DATE_FORMAT(FechaGasto, '%Y-%m-%d') AS Fecha,
              COUNT(*) AS Gastos, COALESCE(SUM(Monto), 0) AS Monto
       FROM tblGastos
       WHERE Status = 1 AND FechaGasto >= ? AND FechaGasto < ?
       GROUP BY Fecha
       ORDER BY Fecha ASC`,
      [inicio, fin]
    ),
    agregado(
      `SELECT COUNT(*) AS gastos, COALESCE(SUM(Monto), 0) AS monto
       FROM tblGastos
       WHERE Status = 1 AND FechaGasto >= ? AND FechaGasto < ?`,
      [inicio, fin]
    ),
  ]);

  const granTotal = aNumero(totales.monto);

  return respuesta(
    columnas,
    conParticipacion(filas, 'Monto', granTotal),
    [
      { etiqueta: 'Días con gasto', valor: filas.length, tipo: 'numero' },
      { etiqueta: 'Gastos registrados', valor: aNumero(totales.gastos), tipo: 'numero' },
      { etiqueta: 'Total gastado', valor: granTotal, tipo: 'moneda' },
    ],
    truncado
  );
}

/**
 * Ingresos por servicio: listado completo (la gráfica solo muestra el top 10),
 * fusionando servicios vendidos en POS con citas pagadas sin venta ligada.
 */
export async function detalleIngresosServicio({ inicio, fin }: ContextoDetalle): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'Servicio', etiqueta: 'Servicio' },
    { clave: 'Categoria', etiqueta: 'Categoría' },
    { clave: 'Cantidad', etiqueta: 'Cantidad', tipo: 'numero' },
    { clave: 'Monto', etiqueta: 'Monto', tipo: 'moneda' },
    { clave: 'Participacion', etiqueta: 'Participación', tipo: 'porcentaje' },
  ];

  const [[serviciosPos], [serviciosCitas]] = await Promise.all([
    db.query(
      `SELECT p.Producto AS Servicio, COALESCE(cat.Categoria, 'Sin categoría') AS Categoria,
              COALESCE(SUM(d.Cantidad), 0) AS Cantidad,
              COALESCE(SUM(d.Cantidad * d.Precio), 0) AS Monto
       FROM tblDetalleVentas d
       JOIN tblVentas v
         ON v.IdVenta = d.IdVenta
        AND v.Cancelada = 0
        AND v.FechaVenta >= ? AND v.FechaVenta < ?
       JOIN tblProductos p ON p.IdProducto = d.IdProducto
       LEFT JOIN tblCategorias cat ON cat.IdCategoria = p.IdCategoria
       WHERE p.EsServicio = 1
       GROUP BY p.IdProducto, p.Producto, Categoria`,
      [inicio, fin]
    ),
    db.query(
      `SELECT p.Producto AS Servicio, COALESCE(cat.Categoria, 'Sin categoría') AS Categoria,
              COUNT(*) AS Cantidad, COALESCE(SUM(c.Costo), 0) AS Monto
       FROM tblCitas c
       JOIN tblProductos p ON p.IdProducto = c.IdServicio
       LEFT JOIN tblCategorias cat ON cat.IdCategoria = p.IdCategoria
       WHERE c.Status = 1 AND c.IdEstadoPago = ? AND c.IdVenta IS NULL
         AND c.FechaCita >= ? AND c.FechaCita < ?
       GROUP BY p.IdProducto, p.Producto, Categoria`,
      [ESTADO_PAGO_PAGADO, inicio, fin]
    ),
  ]);

  // Un mismo servicio puede cobrarse por POS y por cita: se acumula por nombre.
  const acumulado = new Map<string, { Servicio: string; Categoria: string; Cantidad: number; Monto: number }>();
  for (const fila of [...(serviciosPos as FilaCruda[]), ...(serviciosCitas as FilaCruda[])]) {
    const servicio = String(fila.Servicio);
    const previo = acumulado.get(servicio);
    acumulado.set(servicio, {
      Servicio: servicio,
      Categoria: previo?.Categoria ?? String(fila.Categoria ?? 'Sin categoría'),
      Cantidad: (previo?.Cantidad ?? 0) + aNumero(fila.Cantidad),
      Monto: (previo?.Monto ?? 0) + aNumero(fila.Monto),
    });
  }

  const ordenadas = [...acumulado.values()].sort((a, b) => b.Monto - a.Monto);
  const granTotal = ordenadas.reduce((total, fila) => total + fila.Monto, 0);
  const truncado = ordenadas.length > LIMITE_FILAS_DETALLE;
  const filas = truncado ? ordenadas.slice(0, LIMITE_FILAS_DETALLE) : ordenadas;

  return respuesta(
    columnas,
    conParticipacion(filas, 'Monto', granTotal),
    [
      { etiqueta: 'Servicios cobrados', valor: ordenadas.length, tipo: 'numero' },
      { etiqueta: 'Ingreso por servicios', valor: granTotal, tipo: 'moneda' },
    ],
    truncado
  );
}

/** Estados de cita: distribución del período con su costo asociado. */
export async function detalleEstadosCita({ inicio, fin }: ContextoDetalle): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'EstadoCita', etiqueta: 'Estado' },
    { clave: 'Citas', etiqueta: 'Citas', tipo: 'numero' },
    { clave: 'Participacion', etiqueta: 'Participación', tipo: 'porcentaje' },
    { clave: 'Monto', etiqueta: 'Costo', tipo: 'moneda' },
  ];

  const { filas } = await listar(
    `SELECT ec.EstadoCita, COUNT(c.IdCita) AS Citas, COALESCE(SUM(c.Costo), 0) AS Monto
     FROM tblEstadosCita ec
     LEFT JOIN tblCitas c
       ON c.IdEstadoCita = ec.IdEstadoCita
      AND c.Status = 1
      AND c.FechaCita >= ? AND c.FechaCita < ?
     WHERE ec.Status = 1
     GROUP BY ec.IdEstadoCita, ec.EstadoCita
     ORDER BY ec.IdEstadoCita ASC`,
    [inicio, fin]
  );

  const totalCitas = filas.reduce((total, fila) => total + aNumero(fila.Citas), 0);
  const totalCosto = filas.reduce((total, fila) => total + aNumero(fila.Monto), 0);

  return respuesta(columnas, conParticipacion(filas, 'Citas', totalCitas), [
    { etiqueta: 'Citas del período', valor: totalCitas, tipo: 'numero' },
    { etiqueta: 'Costo total', valor: totalCosto, tipo: 'moneda' },
  ]);
}
