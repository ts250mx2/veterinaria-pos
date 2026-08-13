/** Tipos de la respuesta de /api/dashboard/stats y del estado del dashboard. */

export interface Kpis {
  totalClientes: number;
  totalMascotas: number;
  citasPeriodo: number;
  ingresosPeriodo: number;
  gastosPeriodo: number;
  balancePeriodo: number;
  pendientesPago: number;
  proximosRefuerzos: number;
  citasHoy: number;
}

export interface CitaDia { fecha: string; total: number; }
export interface VentaDia { fecha: string; total: number; }
export interface GastoDia { fecha: string; total: number; }
export interface VentaCategoria { Categoria: string; total: number; }
export interface EstadoCita { IdEstadoCita: number; EstadoCita: string; total: number; }
export interface IngresoServicio { Servicio: string; total: number; }

export interface Refuerzo {
  IdMascota: number;
  NombreMascota: string;
  NombreCliente: string;
  ProximoRefuerzo: string;
  diasFaltantes: number;
}

export interface DatosDashboard {
  kpis: Kpis;
  citasPorDia: CitaDia[];
  ventasPorDia: VentaDia[];
  gastosPorDia: GastoDia[];
  ventasPorCategoria: VentaCategoria[];
  estadosCita: EstadoCita[];
  ingresosPorServicio: IngresoServicio[];
  topRefuerzos: Refuerzo[];
}

export const KPIS_VACIOS: Kpis = {
  totalClientes: 0, totalMascotas: 0, citasPeriodo: 0, ingresosPeriodo: 0,
  gastosPeriodo: 0, balancePeriodo: 0,
  pendientesPago: 0, proximosRefuerzos: 0, citasHoy: 0,
};

export type Preset = 'dia' | 'semana' | 'mes';

export interface RangoFechas { desde: string; hasta: string; }
