import db from '@/lib/db';

/**
 * Consultas compartidas de la ficha de detalle (mascota y cliente).
 *
 * Mascota y cliente muestran exactamente las mismas secciones (citas, ventas
 * e historial clínico); solo cambia la columna por la que se filtra, así que
 * las consultas se parametrizan con `campo`.
 *
 * `campo` es una unión de literales, nunca texto del usuario: se interpola en
 * el SQL de forma segura porque solo puede valer 'IdMascota' o 'IdCliente'.
 */

/** Columna de tblCitas / tblVentas por la que se acota la ficha. */
export type CampoDueno = 'IdMascota' | 'IdCliente';

export interface Cita {
  IdCita: number;
  FechaCita: string;
  Duracion: number | null;
  Costo: number | null;
  IdMascota: number;
  NombreMascota: string | null;
  Servicio: string | null;
  NombreVeterinario: string | null;
  EstadoCita: string | null;
  IdEstadoCita: number | null;
  EstadoPago: string | null;
  IdEstadoPago: number | null;
  IdVenta: number | null;
  Observaciones: string | null;
}

export interface PartidaVenta {
  IdDetalleVenta: number;
  IdVenta: number;
  Producto: string | null;
  Cantidad: number | null;
  Precio: number | null;
  EsExtra: number;
}

export interface Venta {
  IdVenta: number;
  Folio: string | null;
  FechaVenta: string;
  Total: number | null;
  Efectivo: number | null;
  Tarjeta: number | null;
  Transferencia: number | null;
  Cancelada: number;
  IdMascota: number | null;
  NombreMascota: string | null;
  partidas: PartidaVenta[];
}

export interface Visita {
  IdHistorial: number;
  IdMascota: number;
  NombreMascota: string | null;
  FechaVisita: string | null;
  Peso: number | null;
  Diagnostico: string | null;
  Tratamiento: string | null;
  Vacunas: string | null;
  Desparasitacion: string | null;
  ProximoRefuerzo: string | null;
  Observaciones: string | null;
  NombreVeterinario: string | null;
}

export interface Resumen {
  totalCitas: number;
  totalVisitas: number;
  totalVentas: number;
  montoVentas: number;
  montoPendiente: number;
  ultimaVisita: string | null;
  ultimaVenta: string | null;
  proximoRefuerzo: string | null;
}

// Catálogo fijo tblEstadosPago: 1 Pendiente, 2 Pagado, 3 Parcial, 4 Cancelado.
const ESTADOS_PAGO_PENDIENTES = [1, 3];

/** Convierte valores de MySQL (DECIMAL puede llegar como string) a número seguro. */
function aNumero(valor: number | string | null | undefined): number {
  const numero = Number(valor ?? 0);
  return Number.isFinite(numero) ? numero : 0;
}

/** Citas activas del ámbito, de la más reciente a la más antigua. */
export async function obtenerCitas(campo: CampoDueno, id: number): Promise<Cita[]> {
  const [filas] = await db.query(
    `SELECT c.IdCita, c.FechaCita, c.Duracion, c.Costo, c.IdMascota,
            c.IdEstadoCita, c.IdEstadoPago, c.IdVenta, c.Observaciones,
            m.NombreMascota,
            p.Producto AS Servicio,
            v.NombreVeterinario,
            ec.EstadoCita,
            ep.EstadoPago
     FROM tblCitas c
     LEFT JOIN tblMascotas m ON m.IdMascota = c.IdMascota
     LEFT JOIN tblProductos p ON p.IdProducto = c.IdServicio
     LEFT JOIN tblVeterinarios v ON v.IdVeterinario = c.IdVeterinario
     LEFT JOIN tblEstadosCita ec ON ec.IdEstadoCita = c.IdEstadoCita
     LEFT JOIN tblEstadosPago ep ON ep.IdEstadoPago = c.IdEstadoPago
     WHERE c.${campo} = ? AND c.Status = 1
     ORDER BY c.FechaCita DESC, c.IdCita DESC`,
    [id]
  );
  return filas as Cita[];
}

/**
 * Ventas del ámbito con sus partidas. Incluye las canceladas (marcadas con
 * `Cancelada`) para que la ficha sea un registro completo; los totales del
 * resumen sí las excluyen.
 */
export async function obtenerVentas(campo: CampoDueno, id: number): Promise<Venta[]> {
  const [filas] = await db.query(
    `SELECT v.IdVenta, v.Folio, v.FechaVenta, v.Total, v.Efectivo, v.Tarjeta,
            v.Transferencia, v.Cancelada, v.IdMascota,
            m.NombreMascota
     FROM tblVentas v
     LEFT JOIN tblMascotas m ON m.IdMascota = v.IdMascota
     WHERE v.${campo} = ?
     ORDER BY v.FechaVenta DESC, v.IdVenta DESC`,
    [id]
  );
  const ventas = (filas as Venta[]).map((venta) => ({ ...venta, partidas: [] as PartidaVenta[] }));
  if (ventas.length === 0) return ventas;

  // Una sola consulta para las partidas de todas las ventas (evita N+1).
  const ids = ventas.map((venta) => venta.IdVenta);
  const [detalles] = await db.query(
    `SELECT d.IdDetalleVenta, d.IdVenta, d.Cantidad, d.Precio, d.EsExtra,
            p.Producto
     FROM tblDetalleVentas d
     LEFT JOIN tblProductos p ON p.IdProducto = d.IdProducto
     WHERE d.IdVenta IN (?)
     ORDER BY d.IdDetalleVenta ASC`,
    [ids]
  );

  const partidasPorVenta = new Map<number, PartidaVenta[]>();
  for (const partida of detalles as PartidaVenta[]) {
    const acumuladas = partidasPorVenta.get(partida.IdVenta) ?? [];
    acumuladas.push(partida);
    partidasPorVenta.set(partida.IdVenta, acumuladas);
  }

  return ventas.map((venta) => ({
    ...venta,
    partidas: partidasPorVenta.get(venta.IdVenta) ?? [],
  }));
}

/**
 * Visitas del historial clínico de las mascotas indicadas.
 * Con una lista vacía devuelve [] sin consultar (IN () es error de sintaxis).
 */
export async function obtenerVisitas(idsMascota: number[]): Promise<Visita[]> {
  if (idsMascota.length === 0) return [];

  const [filas] = await db.query(
    `SELECT h.IdHistorial, h.IdMascota, h.FechaVisita, h.Peso, h.Diagnostico,
            h.Tratamiento, h.Vacunas, h.Desparasitacion, h.Observaciones,
            DATE_FORMAT(h.ProximoRefuerzo, '%Y-%m-%d') AS ProximoRefuerzo,
            m.NombreMascota,
            v.NombreVeterinario
     FROM tblHistorialClinico h
     LEFT JOIN tblMascotas m ON m.IdMascota = h.IdMascota
     LEFT JOIN tblVeterinarios v ON v.IdVeterinario = h.IdVeterinario
     WHERE h.IdMascota IN (?) AND h.Status = 1
     ORDER BY h.FechaVisita DESC, h.IdHistorial DESC`,
    [idsMascota]
  );
  return filas as Visita[];
}

/**
 * Resumen de la ficha. Las ventas canceladas no suman al monto y el
 * pendiente de pago proviene de las citas en estado Pendiente o Parcial.
 */
export function construirResumen(citas: Cita[], ventas: Venta[], visitas: Visita[]): Resumen {
  const ventasVigentes = ventas.filter((venta) => Number(venta.Cancelada) !== 1);

  const montoVentas = ventasVigentes.reduce((total, venta) => total + aNumero(venta.Total), 0);
  const montoPendiente = citas
    .filter((cita) => ESTADOS_PAGO_PENDIENTES.includes(Number(cita.IdEstadoPago)))
    .reduce((total, cita) => total + aNumero(cita.Costo), 0);

  // Las listas ya vienen ordenadas de más reciente a más antigua, así que el
  // refuerzo vigente es el de la visita más reciente que dejó uno programado.
  const proximoRefuerzo = visitas.find((visita) => Boolean(visita.ProximoRefuerzo))?.ProximoRefuerzo ?? null;

  return {
    totalCitas: citas.length,
    totalVisitas: visitas.length,
    totalVentas: ventasVigentes.length,
    montoVentas: Math.round(montoVentas * 100) / 100,
    montoPendiente: Math.round(montoPendiente * 100) / 100,
    ultimaVisita: visitas[0]?.FechaVisita ?? null,
    ultimaVenta: ventasVigentes[0]?.FechaVenta ?? null,
    proximoRefuerzo,
  };
}
