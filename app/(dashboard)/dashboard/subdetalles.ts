import type { TipoDetalle } from '@/lib/dashboard-detalle';

/**
 * Navegación de segundo nivel del modal: qué detalle abre cada renglón de un
 * detalle agregado y con qué títulos se presenta.
 *
 * `claveColumna` es la columna del renglón que viaja como parámetro `clave`
 * hacia /api/dashboard/detalle.
 */
export interface SubDetalle {
  tipo: TipoDetalle;
  claveColumna: string;
  /** Texto del botón/ayuda que invita a abrir un renglón. */
  pista: string;
  titulo: (etiqueta: string) => string;
  subtitulo: (etiqueta: string, periodo: string) => string;
}

export const SUBDETALLES: Partial<Record<TipoDetalle, SubDetalle>> = {
  gastosDia: {
    tipo: 'gastosDeDia',
    claveColumna: 'Fecha',
    pista: 'Haz clic en un día para ver sus gastos.',
    titulo: dia => `Gastos del ${dia}`,
    subtitulo: dia => `Gastos activos registrados el ${dia}`,
  },
  ventasCategoria: {
    tipo: 'ventasDeCategoria',
    claveColumna: 'Categoria',
    pista: 'Haz clic en una categoría para ver sus tickets.',
    titulo: categoria => `Ventas de ${categoria}`,
    subtitulo: (categoria, periodo) => `Partidas vendidas de ${categoria} · ${periodo}`,
  },
  ingresosServicio: {
    tipo: 'ingresosDeServicio',
    claveColumna: 'Servicio',
    pista: 'Haz clic en un servicio para ver dónde se cobró.',
    titulo: servicio => `Ingresos de ${servicio}`,
    subtitulo: (servicio, periodo) => `Tickets y citas con ${servicio} · ${periodo}`,
  },
  estadosCita: {
    tipo: 'citasDeEstado',
    claveColumna: 'EstadoCita',
    pista: 'Haz clic en un estado para ver sus citas.',
    titulo: estado => `Citas en estado ${estado}`,
    subtitulo: (estado, periodo) => `Citas activas con estado ${estado} · ${periodo}`,
  },
};
