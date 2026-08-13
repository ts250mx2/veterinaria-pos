import { aNumero } from '@/lib/dashboard-rango';
import type { ColumnaDetalle, RespuestaDetalle } from '@/lib/dashboard-detalle';
import {
  agregado,
  ESTADO_PAGO_PAGADO,
  listar,
  respuesta,
  type ContextoDetalle,
} from './comunes';

/**
 * Detalles de segundo nivel: los renglones que hay detrás de una fila del
 * detalle anterior (un día de gastos, una categoría, un servicio).
 *
 * `clave` llega como parámetro preparado de MySQL, nunca interpolada en el SQL.
 */

/** Gastos de un día concreto ('YYYY-MM-DD'), abierto desde «Gastos por día». */
export async function detalleGastosDeDia({ clave }: ContextoDetalle): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'Fecha', etiqueta: 'Hora', tipo: 'fechaHora' },
    { clave: 'Concepto', etiqueta: 'Concepto' },
    { clave: 'Observaciones', etiqueta: 'Observaciones' },
    { clave: 'Monto', etiqueta: 'Monto', tipo: 'moneda' },
  ];

  const [{ filas, truncado }, totales] = await Promise.all([
    listar(
      `SELECT DATE_FORMAT(g.FechaGasto, '%Y-%m-%d %H:%i') AS Fecha,
              g.Concepto, g.Observaciones, g.Monto
       FROM tblGastos g
       WHERE g.Status = 1 AND DATE(g.FechaGasto) = ?
       ORDER BY g.FechaGasto ASC`,
      [clave]
    ),
    agregado(
      `SELECT COUNT(*) AS gastos, COALESCE(SUM(Monto), 0) AS monto
       FROM tblGastos
       WHERE Status = 1 AND DATE(FechaGasto) = ?`,
      [clave]
    ),
  ]);

  return respuesta(
    columnas,
    filas,
    [
      { etiqueta: 'Gastos del día', valor: aNumero(totales.gastos), tipo: 'numero' },
      { etiqueta: 'Total del día', valor: aNumero(totales.monto), tipo: 'moneda' },
    ],
    truncado
  );
}

/** Partidas vendidas de una categoría, abierto desde «Ventas por categoría». */
export async function detalleVentasDeCategoria(
  { inicio, fin, clave }: ContextoDetalle
): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'Fecha', etiqueta: 'Fecha', tipo: 'fechaHora' },
    { clave: 'Folio', etiqueta: 'Ticket' },
    { clave: 'Cliente', etiqueta: 'Cliente' },
    { clave: 'Producto', etiqueta: 'Producto / servicio' },
    { clave: 'Cantidad', etiqueta: 'Cantidad', tipo: 'numero' },
    { clave: 'Precio', etiqueta: 'Precio', tipo: 'moneda' },
    { clave: 'Importe', etiqueta: 'Importe', tipo: 'moneda' },
  ];

  const filtro = `v.Cancelada = 0 AND v.FechaVenta >= ? AND v.FechaVenta < ?
                  AND COALESCE(cat.Categoria, 'Sin categoría') = ?`;
  const params = [inicio, fin, clave];

  const [{ filas, truncado }, totales] = await Promise.all([
    listar(
      `SELECT DATE_FORMAT(v.FechaVenta, '%Y-%m-%d %H:%i') AS Fecha,
              COALESCE(NULLIF(v.Folio, ''), CONCAT('#', v.IdVenta)) AS Folio,
              COALESCE(NULLIF(v.Cliente, ''), cl.NombreCliente, 'Público general') AS Cliente,
              p.Producto, d.Cantidad, d.Precio, (d.Cantidad * d.Precio) AS Importe
       FROM tblDetalleVentas d
       JOIN tblVentas v ON v.IdVenta = d.IdVenta
       JOIN tblProductos p ON p.IdProducto = d.IdProducto
       LEFT JOIN tblCategorias cat ON cat.IdCategoria = p.IdCategoria
       LEFT JOIN tblClientes cl ON cl.IdCliente = v.IdCliente
       WHERE ${filtro}
       ORDER BY v.FechaVenta DESC`,
      params
    ),
    agregado(
      `SELECT COUNT(*) AS partidas,
              COALESCE(SUM(d.Cantidad), 0) AS unidades,
              COALESCE(SUM(d.Cantidad * d.Precio), 0) AS monto
       FROM tblDetalleVentas d
       JOIN tblVentas v ON v.IdVenta = d.IdVenta
       JOIN tblProductos p ON p.IdProducto = d.IdProducto
       LEFT JOIN tblCategorias cat ON cat.IdCategoria = p.IdCategoria
       WHERE ${filtro}`,
      params
    ),
  ]);

  return respuesta(
    columnas,
    filas,
    [
      { etiqueta: 'Partidas', valor: aNumero(totales.partidas), tipo: 'numero' },
      { etiqueta: 'Unidades', valor: aNumero(totales.unidades), tipo: 'numero' },
      { etiqueta: 'Monto vendido', valor: aNumero(totales.monto), tipo: 'moneda' },
    ],
    truncado
  );
}

/**
 * Tickets y citas donde se cobró un servicio, abierto desde «Ingresos por
 * servicio». Une las dos fuentes del KPI: partidas del POS y citas pagadas
 * sin venta ligada.
 */
export async function detalleIngresosDeServicio(
  { inicio, fin, clave }: ContextoDetalle
): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'Fecha', etiqueta: 'Fecha', tipo: 'fechaHora' },
    { clave: 'Origen', etiqueta: 'Origen' },
    { clave: 'Referencia', etiqueta: 'Referencia' },
    { clave: 'Cliente', etiqueta: 'Cliente' },
    { clave: 'Cantidad', etiqueta: 'Cantidad', tipo: 'numero' },
    { clave: 'Importe', etiqueta: 'Importe', tipo: 'moneda' },
  ];

  const union = `
    SELECT 'Venta POS' AS Origen,
           DATE_FORMAT(v.FechaVenta, '%Y-%m-%d %H:%i') AS Fecha,
           COALESCE(NULLIF(v.Folio, ''), CONCAT('#', v.IdVenta)) AS Referencia,
           COALESCE(NULLIF(v.Cliente, ''), cl.NombreCliente, 'Público general') AS Cliente,
           d.Cantidad AS Cantidad,
           (d.Cantidad * d.Precio) AS Importe
    FROM tblDetalleVentas d
    JOIN tblVentas v ON v.IdVenta = d.IdVenta AND v.Cancelada = 0
    JOIN tblProductos p ON p.IdProducto = d.IdProducto AND p.EsServicio = 1
    LEFT JOIN tblClientes cl ON cl.IdCliente = v.IdCliente
    WHERE v.FechaVenta >= ? AND v.FechaVenta < ? AND p.Producto = ?
    UNION ALL
    SELECT 'Cita pagada' AS Origen,
           DATE_FORMAT(c.FechaCita, '%Y-%m-%d %H:%i') AS Fecha,
           CONCAT('Cita #', c.IdCita) AS Referencia,
           COALESCE(cl.NombreCliente, 'Sin cliente') AS Cliente,
           1 AS Cantidad,
           c.Costo AS Importe
    FROM tblCitas c
    JOIN tblProductos p ON p.IdProducto = c.IdServicio
    LEFT JOIN tblClientes cl ON cl.IdCliente = c.IdCliente
    WHERE c.Status = 1 AND c.IdEstadoPago = ? AND c.IdVenta IS NULL
      AND c.FechaCita >= ? AND c.FechaCita < ? AND p.Producto = ?`;

  const params = [inicio, fin, clave, ESTADO_PAGO_PAGADO, inicio, fin, clave];

  const [{ filas, truncado }, totales] = await Promise.all([
    listar(`${union} ORDER BY Fecha DESC`, params),
    agregado(
      `SELECT COUNT(*) AS cobros,
              COALESCE(SUM(Cantidad), 0) AS cantidad,
              COALESCE(SUM(Importe), 0) AS importe
       FROM (${union}) AS cobrosServicio`,
      params
    ),
  ]);

  return respuesta(
    columnas,
    filas,
    [
      { etiqueta: 'Cobros', valor: aNumero(totales.cobros), tipo: 'numero' },
      { etiqueta: 'Cantidad', valor: aNumero(totales.cantidad), tipo: 'numero' },
      { etiqueta: 'Ingreso', valor: aNumero(totales.importe), tipo: 'moneda' },
    ],
    truncado
  );
}
