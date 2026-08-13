/**
 * Tipos de la ficha de detalle tal como los entrega el API
 * (/api/mascotas/[id]/detalle y /api/clientes/[id]/detalle).
 *
 * Se declaran aparte de lib/detalle-consultas.ts para que los componentes de
 * cliente no importen nada del módulo de base de datos.
 */

export interface Cita {
  IdCita: number;
  FechaCita: string;
  Duracion: number | null;
  Costo: number | string | null;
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
  Cantidad: number | string | null;
  Precio: number | string | null;
  EsExtra: number;
}

export interface Venta {
  IdVenta: number;
  Folio: string | null;
  FechaVenta: string;
  Total: number | string | null;
  Efectivo: number | string | null;
  Tarjeta: number | string | null;
  Transferencia: number | string | null;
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
  Peso: number | string | null;
  Diagnostico: string | null;
  Tratamiento: string | null;
  Vacunas: string | null;
  Desparasitacion: string | null;
  ProximoRefuerzo: string | null;
  Observaciones: string | null;
  NombreVeterinario: string | null;
}

export interface MascotaResumen {
  IdMascota: number;
  NombreMascota: string;
  Sexo: 'M' | 'H' | null;
  Edad: string | null;
  Peso: number | string | null;
  Color: string | null;
  Esterilizado: number;
  ArchivoImagen: string | null;
  FechaNacimiento: string | null;
  Especie: string | null;
  Raza: string | null;
  Status: number;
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

export interface MascotaFicha extends MascotaResumen {
  IdCliente: number;
  NombreCliente: string | null;
  Telefono: string | null;
  WhatsApp: string | null;
  CorreoElectronico: string | null;
}

export interface ClienteFicha {
  IdCliente: number;
  NombreCliente: string;
  Telefono: string | null;
  WhatsApp: string | null;
  CorreoElectronico: string | null;
  Direccion: string | null;
  Observaciones: string | null;
  FechaRegistro: string | null;
}

/** Respuesta de /api/mascotas/[id]/detalle. */
export interface DetalleMascota {
  mascota: MascotaFicha;
  resumen: Resumen;
  citas: Cita[];
  ventas: Venta[];
  historial: Visita[];
}

/** Respuesta de /api/clientes/[id]/detalle. */
export interface DetalleCliente {
  cliente: ClienteFicha;
  resumen: Resumen;
  mascotas: MascotaResumen[];
  citas: Cita[];
  ventas: Venta[];
  historial: Visita[];
}
