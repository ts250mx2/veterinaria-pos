import { aNumero, MS_POR_DIA, utcAFecha } from '@/lib/dashboard-rango';
import type { ColumnaDetalle, RespuestaDetalle } from '@/lib/dashboard-detalle';
import {
  agregado,
  DIAS_VENTANA_REFUERZOS,
  ESTADO_PAGO_PAGADO,
  ESTADOS_PAGO_PENDIENTES,
  listar,
  respuesta,
  totalesPorFecha,
  type ContextoDetalle,
  type FilaCruda,
  type ParamSql,
} from './comunes';

/**
 * Detalle de las tarjetas KPI: los renglones que explican cada número.
 *
 * Las reglas de negocio se replican de /api/dashboard/stats para que el detalle
 * cuadre siempre con el KPI que lo abre:
 *  - Ingresos = ventas POS no canceladas + citas pagadas SIN venta ligada.
 *  - Gastos   = tblGastos activos (Status = 1) del rango.
 *  - Citas    = tblCitas activas (Status = 1) del rango.
 *  - Clientes, mascotas y refuerzos son universos globales: NO usan el rango
 *    (igual que sus KPIs), y así se documenta en el subtítulo del modal.
 */

/** Total Clientes: padrón activo completo (el KPI no depende del período). */
export async function detalleClientes(): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'NombreCliente', etiqueta: 'Cliente' },
    { clave: 'Telefono', etiqueta: 'Teléfono' },
    { clave: 'CorreoElectronico', etiqueta: 'Correo' },
    { clave: 'Mascotas', etiqueta: 'Mascotas', tipo: 'numero' },
    { clave: 'FechaRegistro', etiqueta: 'Alta', tipo: 'fecha' },
  ];

  const [{ filas, truncado }, totales] = await Promise.all([
    listar(
      `SELECT c.NombreCliente, c.Telefono, c.CorreoElectronico,
              (SELECT COUNT(*) FROM tblMascotas m WHERE m.IdCliente = c.IdCliente AND m.Status = 1) AS Mascotas,
              DATE_FORMAT(c.FechaRegistro, '%Y-%m-%d') AS FechaRegistro
       FROM tblClientes c
       WHERE c.Status = 1
       ORDER BY c.NombreCliente ASC`
    ),
    agregado('SELECT COUNT(*) AS clientes FROM tblClientes WHERE Status = 1'),
  ]);

  return respuesta(
    columnas,
    filas,
    [{ etiqueta: 'Clientes activos', valor: aNumero(totales.clientes), tipo: 'numero' }],
    truncado
  );
}

/** Total Mascotas: padrón activo completo con su dueño (tampoco usa período). */
export async function detalleMascotas(): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'NombreMascota', etiqueta: 'Mascota' },
    { clave: 'NombreCliente', etiqueta: 'Dueño' },
    { clave: 'Especie', etiqueta: 'Especie' },
    { clave: 'Raza', etiqueta: 'Raza' },
    { clave: 'Sexo', etiqueta: 'Sexo' },
    { clave: 'Edad', etiqueta: 'Edad' },
  ];

  const [{ filas, truncado }, totales] = await Promise.all([
    listar(
      `SELECT m.NombreMascota, cl.NombreCliente, e.Especie, r.Raza,
              CASE m.Sexo WHEN 'M' THEN 'Macho' WHEN 'H' THEN 'Hembra' ELSE NULL END AS Sexo,
              m.Edad
       FROM tblMascotas m
       LEFT JOIN tblClientes cl ON cl.IdCliente = m.IdCliente
       LEFT JOIN tblEspecies e ON e.IdEspecie = m.IdEspecie
       LEFT JOIN tblRazas r ON r.IdRaza = m.IdRaza
       WHERE m.Status = 1
       ORDER BY m.NombreMascota ASC`
    ),
    agregado('SELECT COUNT(*) AS mascotas FROM tblMascotas WHERE Status = 1'),
  ]);

  return respuesta(
    columnas,
    filas,
    [{ etiqueta: 'Mascotas activas', valor: aNumero(totales.mascotas), tipo: 'numero' }],
    truncado
  );
}

/** Ingresos del período: ventas POS + citas pagadas sin venta ligada. */
export async function detalleIngresos({ inicio, fin }: ContextoDetalle): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'Fecha', etiqueta: 'Fecha', tipo: 'fechaHora' },
    { clave: 'Origen', etiqueta: 'Origen' },
    { clave: 'Referencia', etiqueta: 'Referencia' },
    { clave: 'Cliente', etiqueta: 'Cliente' },
    { clave: 'Monto', etiqueta: 'Monto', tipo: 'moneda' },
  ];

  const [{ filas, truncado }, totales] = await Promise.all([
    listar(
      `SELECT 'Venta POS' AS Origen,
              DATE_FORMAT(v.FechaVenta, '%Y-%m-%d %H:%i') AS Fecha,
              COALESCE(NULLIF(v.Folio, ''), CONCAT('#', v.IdVenta)) AS Referencia,
              COALESCE(NULLIF(v.Cliente, ''), cl.NombreCliente, 'Público general') AS Cliente,
              v.Total AS Monto
       FROM tblVentas v
       LEFT JOIN tblClientes cl ON cl.IdCliente = v.IdCliente
       WHERE v.Cancelada = 0 AND v.FechaVenta >= ? AND v.FechaVenta < ?
       UNION ALL
       SELECT 'Cita pagada' AS Origen,
              DATE_FORMAT(c.FechaCita, '%Y-%m-%d %H:%i') AS Fecha,
              CONCAT('Cita #', c.IdCita) AS Referencia,
              COALESCE(cl.NombreCliente, 'Sin cliente') AS Cliente,
              c.Costo AS Monto
       FROM tblCitas c
       LEFT JOIN tblClientes cl ON cl.IdCliente = c.IdCliente
       WHERE c.Status = 1 AND c.IdEstadoPago = ? AND c.IdVenta IS NULL
         AND c.FechaCita >= ? AND c.FechaCita < ?
       ORDER BY Fecha DESC`,
      [inicio, fin, ESTADO_PAGO_PAGADO, inicio, fin]
    ),
    agregado(
      `SELECT
         (SELECT COALESCE(SUM(Total), 0) FROM tblVentas
           WHERE Cancelada = 0 AND FechaVenta >= ? AND FechaVenta < ?) AS ventas,
         (SELECT COALESCE(SUM(Costo), 0) FROM tblCitas
           WHERE Status = 1 AND IdEstadoPago = ? AND IdVenta IS NULL
             AND FechaCita >= ? AND FechaCita < ?) AS citas`,
      [inicio, fin, ESTADO_PAGO_PAGADO, inicio, fin]
    ),
  ]);

  const ventas = aNumero(totales.ventas);
  const citas = aNumero(totales.citas);

  return respuesta(
    columnas,
    filas,
    [
      { etiqueta: 'Ventas POS', valor: ventas, tipo: 'moneda' },
      { etiqueta: 'Citas pagadas', valor: citas, tipo: 'moneda' },
      { etiqueta: 'Total ingresos', valor: ventas + citas, tipo: 'moneda' },
    ],
    truncado
  );
}

/** Gastos del período: renglones activos de tblGastos. */
export async function detalleGastos({ inicio, fin }: ContextoDetalle): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'Fecha', etiqueta: 'Fecha', tipo: 'fechaHora' },
    { clave: 'Concepto', etiqueta: 'Concepto' },
    { clave: 'Observaciones', etiqueta: 'Observaciones' },
    { clave: 'Monto', etiqueta: 'Monto', tipo: 'moneda' },
  ];

  const [{ filas, truncado }, totales] = await Promise.all([
    listar(
      `SELECT DATE_FORMAT(g.FechaGasto, '%Y-%m-%d %H:%i') AS Fecha,
              g.Concepto, g.Observaciones, g.Monto
       FROM tblGastos g
       WHERE g.Status = 1 AND g.FechaGasto >= ? AND g.FechaGasto < ?
       ORDER BY g.FechaGasto DESC`,
      [inicio, fin]
    ),
    agregado(
      `SELECT COUNT(*) AS gastos, COALESCE(SUM(Monto), 0) AS monto
       FROM tblGastos
       WHERE Status = 1 AND FechaGasto >= ? AND FechaGasto < ?`,
      [inicio, fin]
    ),
  ]);

  return respuesta(
    columnas,
    filas,
    [
      { etiqueta: 'Gastos registrados', valor: aNumero(totales.gastos), tipo: 'numero' },
      { etiqueta: 'Total gastado', valor: aNumero(totales.monto), tipo: 'moneda' },
    ],
    truncado
  );
}

/** Balance del período: ingresos − gastos día por día (solo días con movimiento). */
export async function detalleBalance(
  { inicio, fin, utcDesde, utcHasta }: ContextoDetalle
): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'Fecha', etiqueta: 'Día', tipo: 'fecha' },
    { clave: 'Ingresos', etiqueta: 'Ingresos', tipo: 'moneda' },
    { clave: 'Gastos', etiqueta: 'Gastos', tipo: 'moneda' },
    { clave: 'Balance', etiqueta: 'Balance', tipo: 'moneda' },
  ];

  const [ventasDia, citasDia, gastosDia] = await Promise.all([
    totalesPorFecha(
      `SELECT DATE_FORMAT(FechaVenta, '%Y-%m-%d') AS fecha, COALESCE(SUM(Total), 0) AS total
       FROM tblVentas
       WHERE Cancelada = 0 AND FechaVenta >= ? AND FechaVenta < ?
       GROUP BY fecha`,
      [inicio, fin]
    ),
    totalesPorFecha(
      `SELECT DATE_FORMAT(FechaCita, '%Y-%m-%d') AS fecha, COALESCE(SUM(Costo), 0) AS total
       FROM tblCitas
       WHERE Status = 1 AND IdEstadoPago = ? AND IdVenta IS NULL
         AND FechaCita >= ? AND FechaCita < ?
       GROUP BY fecha`,
      [ESTADO_PAGO_PAGADO, inicio, fin]
    ),
    totalesPorFecha(
      `SELECT DATE_FORMAT(FechaGasto, '%Y-%m-%d') AS fecha, COALESCE(SUM(Monto), 0) AS total
       FROM tblGastos
       WHERE Status = 1 AND FechaGasto >= ? AND FechaGasto < ?
       GROUP BY fecha`,
      [inicio, fin]
    ),
  ]);

  const filas: FilaCruda[] = [];
  let ingresosPeriodo = 0;
  let gastosPeriodo = 0;

  for (let utcDia = utcDesde; utcDia <= utcHasta; utcDia += MS_POR_DIA) {
    const fecha = utcAFecha(utcDia);
    const ingresos = (ventasDia.get(fecha) ?? 0) + (citasDia.get(fecha) ?? 0);
    const gastos = gastosDia.get(fecha) ?? 0;
    ingresosPeriodo += ingresos;
    gastosPeriodo += gastos;
    // Los días sin movimiento no aportan lectura: se omiten del listado.
    if (ingresos === 0 && gastos === 0) continue;
    filas.push({ Fecha: fecha, Ingresos: ingresos, Gastos: gastos, Balance: ingresos - gastos });
  }

  return respuesta(columnas, filas, [
    { etiqueta: 'Ingresos', valor: ingresosPeriodo, tipo: 'moneda' },
    { etiqueta: 'Gastos', valor: gastosPeriodo, tipo: 'moneda' },
    { etiqueta: 'Balance', valor: ingresosPeriodo - gastosPeriodo, tipo: 'moneda' },
  ]);
}

/** Pendientes de pago: citas del período en estado Pendiente o Parcial. */
export async function detallePendientes({ inicio, fin }: ContextoDetalle): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'Fecha', etiqueta: 'Fecha', tipo: 'fechaHora' },
    { clave: 'NombreMascota', etiqueta: 'Mascota' },
    { clave: 'NombreCliente', etiqueta: 'Dueño' },
    { clave: 'Servicio', etiqueta: 'Servicio' },
    { clave: 'EstadoPago', etiqueta: 'Estado de pago' },
    { clave: 'Monto', etiqueta: 'Monto', tipo: 'moneda' },
  ];

  const [{ filas, truncado }, totales] = await Promise.all([
    listar(
      `SELECT DATE_FORMAT(c.FechaCita, '%Y-%m-%d %H:%i') AS Fecha,
              m.NombreMascota, cl.NombreCliente, p.Producto AS Servicio,
              ep.EstadoPago, c.Costo AS Monto
       FROM tblCitas c
       LEFT JOIN tblMascotas m ON m.IdMascota = c.IdMascota
       LEFT JOIN tblClientes cl ON cl.IdCliente = c.IdCliente
       LEFT JOIN tblProductos p ON p.IdProducto = c.IdServicio
       LEFT JOIN tblEstadosPago ep ON ep.IdEstadoPago = c.IdEstadoPago
       WHERE c.Status = 1 AND c.IdEstadoPago IN (?, ?)
         AND c.FechaCita >= ? AND c.FechaCita < ?
       ORDER BY c.FechaCita DESC`,
      [...ESTADOS_PAGO_PENDIENTES, inicio, fin]
    ),
    agregado(
      `SELECT COUNT(*) AS citas, COALESCE(SUM(Costo), 0) AS monto
       FROM tblCitas
       WHERE Status = 1 AND IdEstadoPago IN (?, ?) AND FechaCita >= ? AND FechaCita < ?`,
      [...ESTADOS_PAGO_PENDIENTES, inicio, fin]
    ),
  ]);

  return respuesta(
    columnas,
    filas,
    [
      { etiqueta: 'Citas por cobrar', valor: aNumero(totales.citas), tipo: 'numero' },
      { etiqueta: 'Monto pendiente', valor: aNumero(totales.monto), tipo: 'moneda' },
    ],
    truncado
  );
}

/** Próximos refuerzos: ventana fija de 30 días desde hoy (no usa el período). */
export async function detalleRefuerzos(): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'ProximoRefuerzo', etiqueta: 'Fecha', tipo: 'fecha' },
    { clave: 'Dias', etiqueta: 'Días faltantes', tipo: 'numero' },
    { clave: 'NombreMascota', etiqueta: 'Mascota' },
    { clave: 'NombreCliente', etiqueta: 'Dueño' },
    { clave: 'Aplicacion', etiqueta: 'Vacuna / desparasitación' },
  ];

  const [{ filas, truncado }, totales] = await Promise.all([
    listar(
      `SELECT DATE_FORMAT(h.ProximoRefuerzo, '%Y-%m-%d') AS ProximoRefuerzo,
              DATEDIFF(h.ProximoRefuerzo, CURDATE()) AS Dias,
              m.NombreMascota, cl.NombreCliente,
              COALESCE(NULLIF(h.Vacunas, ''), NULLIF(h.Desparasitacion, '')) AS Aplicacion
       FROM tblHistorialClinico h
       JOIN tblMascotas m ON m.IdMascota = h.IdMascota AND m.Status = 1
       LEFT JOIN tblClientes cl ON cl.IdCliente = m.IdCliente
       WHERE h.Status = 1
         AND h.ProximoRefuerzo BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)
       ORDER BY h.ProximoRefuerzo ASC`,
      [DIAS_VENTANA_REFUERZOS]
    ),
    agregado(
      `SELECT COUNT(*) AS refuerzos
       FROM tblHistorialClinico h
       JOIN tblMascotas m ON m.IdMascota = h.IdMascota AND m.Status = 1
       WHERE h.Status = 1
         AND h.ProximoRefuerzo BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)`,
      [DIAS_VENTANA_REFUERZOS]
    ),
  ]);

  return respuesta(
    columnas,
    filas,
    [{ etiqueta: 'Refuerzos en 30 días', valor: aNumero(totales.refuerzos), tipo: 'numero' }],
    truncado
  );
}

/** Listado de citas activas: comparte columnas entre el período y el día de hoy. */
export async function detalleCitas(filtro: string, params: ParamSql[]): Promise<RespuestaDetalle> {
  const columnas: ColumnaDetalle[] = [
    { clave: 'Fecha', etiqueta: 'Fecha', tipo: 'fechaHora' },
    { clave: 'NombreMascota', etiqueta: 'Mascota' },
    { clave: 'NombreCliente', etiqueta: 'Dueño' },
    { clave: 'Servicio', etiqueta: 'Servicio' },
    { clave: 'Veterinario', etiqueta: 'Veterinario' },
    { clave: 'EstadoCita', etiqueta: 'Estado' },
    { clave: 'EstadoPago', etiqueta: 'Pago' },
    { clave: 'Monto', etiqueta: 'Costo', tipo: 'moneda' },
  ];

  const [{ filas, truncado }, totales] = await Promise.all([
    listar(
      `SELECT DATE_FORMAT(c.FechaCita, '%Y-%m-%d %H:%i') AS Fecha,
              m.NombreMascota, cl.NombreCliente, p.Producto AS Servicio,
              vt.NombreVeterinario AS Veterinario, ec.EstadoCita, ep.EstadoPago,
              c.Costo AS Monto
       FROM tblCitas c
       LEFT JOIN tblMascotas m ON m.IdMascota = c.IdMascota
       LEFT JOIN tblClientes cl ON cl.IdCliente = c.IdCliente
       LEFT JOIN tblProductos p ON p.IdProducto = c.IdServicio
       LEFT JOIN tblVeterinarios vt ON vt.IdVeterinario = c.IdVeterinario
       LEFT JOIN tblEstadosCita ec ON ec.IdEstadoCita = c.IdEstadoCita
       LEFT JOIN tblEstadosPago ep ON ep.IdEstadoPago = c.IdEstadoPago
       WHERE c.Status = 1 AND ${filtro}
       ORDER BY c.FechaCita ASC`,
      params
    ),
    agregado(
      `SELECT COUNT(*) AS citas, COALESCE(SUM(c.Costo), 0) AS monto
       FROM tblCitas c
       WHERE c.Status = 1 AND ${filtro}`,
      params
    ),
  ]);

  return respuesta(
    columnas,
    filas,
    [
      { etiqueta: 'Citas', valor: aNumero(totales.citas), tipo: 'numero' },
      { etiqueta: 'Costo total', valor: aNumero(totales.monto), tipo: 'moneda' },
    ],
    truncado
  );
}
