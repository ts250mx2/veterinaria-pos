import type { RespuestaDetalle, TipoDetalle } from '@/lib/dashboard-detalle';
import type { ContextoDetalle } from './comunes';
import {
  detalleBalance, detalleCitas, detalleClientes, detalleGastos, detalleIngresos,
  detalleMascotas, detallePendientes, detalleRefuerzos,
} from './consultas-kpis';
import {
  detalleEstadosCita, detalleGastosDia, detalleIngresosServicio, detalleVentasCategoria,
} from './consultas-graficas';
import {
  detalleGastosDeDia, detalleIngresosDeServicio, detalleVentasDeCategoria,
} from './consultas-subdetalles';

/** Estado de cita por nombre: el renglón padre solo expone su etiqueta. */
const FILTRO_ESTADO_CITA =
  `c.FechaCita >= ? AND c.FechaCita < ?
   AND c.IdEstadoCita IN (SELECT IdEstadoCita FROM tblEstadosCita WHERE EstadoCita = ?)`;

/** Ruteo de cada tarjeta del dashboard a la consulta que explica su número. */
const CONSTRUCTORES: Record<TipoDetalle, (contexto: ContextoDetalle) => Promise<RespuestaDetalle>> = {
  clientes: detalleClientes,
  mascotas: detalleMascotas,
  ingresos: detalleIngresos,
  gastos: detalleGastos,
  balance: detalleBalance,
  pendientes: detallePendientes,
  refuerzos: detalleRefuerzos,
  citas: ({ inicio, fin }) => detalleCitas('c.FechaCita >= ? AND c.FechaCita < ?', [inicio, fin]),
  citasHoy: () => detalleCitas('DATE(c.FechaCita) = CURDATE()', []),
  ventasCategoria: detalleVentasCategoria,
  gastosDia: detalleGastosDia,
  ingresosServicio: detalleIngresosServicio,
  estadosCita: detalleEstadosCita,
  gastosDeDia: detalleGastosDeDia,
  ventasDeCategoria: detalleVentasDeCategoria,
  ingresosDeServicio: detalleIngresosDeServicio,
  citasDeEstado: ({ inicio, fin, clave }) => detalleCitas(FILTRO_ESTADO_CITA, [inicio, fin, clave]),
};

export function construirDetalle(tipo: TipoDetalle, contexto: ContextoDetalle): Promise<RespuestaDetalle> {
  return CONSTRUCTORES[tipo](contexto);
}

export { contextoDetalle } from './comunes';
