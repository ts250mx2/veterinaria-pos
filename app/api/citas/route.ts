import { NextResponse } from 'next/server';
import db from '@/lib/db';

// Catálogos válidos (ver seed.ts): tblEstadosCita y tblEstadosPago.
const ESTADOS_CITA_VALIDOS = [1, 2, 3, 4, 5];
const ESTADOS_PAGO_VALIDOS = [1, 2, 3, 4];

const REGEX_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const REGEX_FECHA_HORA = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/;

// SELECT base de citas con sus catálogos (nombres legibles vía LEFT JOIN).
const CITA_SELECT = `
  SELECT c.IdCita, c.FechaCita, c.Duracion, c.IdMascota, c.IdCliente,
         c.IdVeterinario, c.IdServicio, c.Costo, c.IdMetodoPago,
         c.IdEstadoCita, c.IdEstadoPago, c.ProximaCita, c.Recordatorio,
         c.Observaciones, c.IdVenta, c.IdUsuario, c.FechaRegistro, c.Status,
         m.NombreMascota, esp.Especie, rz.Raza,
         cl.NombreCliente, cl.Telefono,
         v.NombreVeterinario,
         p.Producto AS Servicio,
         ec.EstadoCita,
         ep.EstadoPago,
         mp.MetodoPago
  FROM tblCitas c
  LEFT JOIN tblMascotas m ON c.IdMascota = m.IdMascota
  LEFT JOIN tblEspecies esp ON m.IdEspecie = esp.IdEspecie
  LEFT JOIN tblRazas rz ON m.IdRaza = rz.IdRaza
  LEFT JOIN tblClientes cl ON c.IdCliente = cl.IdCliente
  LEFT JOIN tblVeterinarios v ON c.IdVeterinario = v.IdVeterinario
  LEFT JOIN tblProductos p ON p.IdProducto = c.IdServicio
  LEFT JOIN tblEstadosCita ec ON c.IdEstadoCita = ec.IdEstadoCita
  LEFT JOIN tblEstadosPago ep ON c.IdEstadoPago = ep.IdEstadoPago
  LEFT JOIN tblMetodosPago mp ON c.IdMetodoPago = mp.IdMetodoPago
`;

// MySQL espera 'YYYY-MM-DD HH:MM:SS'; los inputs datetime usan 'T' como separador.
function normalizarFechaHora(valor: string): string {
  const limpio = valor.trim().replace('T', ' ');
  return limpio.length === 16 ? `${limpio}:00` : limpio;
}

// Convierte un valor opcional a entero positivo o NULL (para FKs opcionales).
function idOpcional(valor: unknown): number | null {
  if (valor === undefined || valor === null || valor === '') return null;
  const numero = Number(valor);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const desde = searchParams.get('desde');
    const hasta = searchParams.get('hasta');

    if (desde && !REGEX_FECHA.test(desde)) {
      return NextResponse.json({ message: 'Parámetro desde inválido (use YYYY-MM-DD)' }, { status: 400 });
    }
    if (hasta && !REGEX_FECHA.test(hasta)) {
      return NextResponse.json({ message: 'Parámetro hasta inválido (use YYYY-MM-DD)' }, { status: 400 });
    }

    const condiciones = ['c.Status = 1'];
    const params: string[] = [];

    if (desde) {
      condiciones.push('c.FechaCita >= ?');
      params.push(`${desde} 00:00:00`);
    }
    if (hasta) {
      // hasta es inclusivo: se toma todo el día indicado.
      condiciones.push('c.FechaCita < DATE_ADD(?, INTERVAL 1 DAY)');
      params.push(`${hasta} 00:00:00`);
    }

    const [rows] = await db.query(
      `${CITA_SELECT} WHERE ${condiciones.join(' AND ')} ORDER BY c.FechaCita ASC`,
      params
    );

    return NextResponse.json(rows);
  } catch (error) {
    console.error('Citas GET error:', error);
    return NextResponse.json({ message: 'Error al obtener las citas' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Obligatorios: fecha de la cita y mascota.
    if (typeof body.FechaCita !== 'string' || !REGEX_FECHA_HORA.test(body.FechaCita)) {
      return NextResponse.json({ message: 'La fecha de la cita es obligatoria (YYYY-MM-DD HH:MM)' }, { status: 400 });
    }

    const idMascota = idOpcional(body.IdMascota);
    if (!idMascota) {
      return NextResponse.json({ message: 'La mascota es obligatoria' }, { status: 400 });
    }

    // El dueño se resuelve en el servidor a partir de la mascota:
    // nunca se confía en el IdCliente que mande el navegador.
    const [mascotaRows] = await db.query(
      'SELECT IdCliente FROM tblMascotas WHERE IdMascota = ? AND Status = 1',
      [idMascota]
    );
    const mascotas = mascotaRows as { IdCliente: number }[];
    if (mascotas.length === 0) {
      return NextResponse.json({ message: 'La mascota seleccionada no existe o está inactiva' }, { status: 400 });
    }
    const idCliente = mascotas[0].IdCliente;

    const idServicio = idOpcional(body.IdServicio);

    // Costo: si no viene y hay servicio, se toma el Precio1 del catálogo
    // unificado (tblProductos con EsServicio = 1).
    let costo: number | null = null;
    if (body.Costo !== undefined && body.Costo !== null && body.Costo !== '') {
      const numero = Number(body.Costo);
      if (!Number.isFinite(numero) || numero < 0) {
        return NextResponse.json({ message: 'El costo debe ser un número válido' }, { status: 400 });
      }
      costo = numero;
    } else if (idServicio) {
      const [servicioRows] = await db.query(
        'SELECT Precio1 FROM tblProductos WHERE IdProducto = ? AND EsServicio = 1 AND Status = 1',
        [idServicio]
      );
      const servicios = servicioRows as { Precio1: number }[];
      costo = servicios.length > 0 ? Number(servicios[0].Precio1) : null;
    }

    const duracionNumero = Number(body.Duracion);
    const duracion = Number.isInteger(duracionNumero) && duracionNumero > 0 ? duracionNumero : 30;

    const idEstadoCita = ESTADOS_CITA_VALIDOS.includes(Number(body.IdEstadoCita)) ? Number(body.IdEstadoCita) : 1;
    const idEstadoPago = ESTADOS_PAGO_VALIDOS.includes(Number(body.IdEstadoPago)) ? Number(body.IdEstadoPago) : 1;

    let proximaCita: string | null = null;
    if (typeof body.ProximaCita === 'string' && body.ProximaCita.trim() !== '') {
      if (!REGEX_FECHA_HORA.test(body.ProximaCita)) {
        return NextResponse.json({ message: 'La próxima cita tiene un formato de fecha inválido' }, { status: 400 });
      }
      proximaCita = normalizarFechaHora(body.ProximaCita);
    }

    const [result] = await db.query(
      `INSERT INTO tblCitas
         (FechaCita, Duracion, IdMascota, IdCliente, IdVeterinario, IdServicio,
          Costo, IdMetodoPago, IdEstadoCita, IdEstadoPago, ProximaCita,
          Recordatorio, Observaciones, IdUsuario)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        normalizarFechaHora(body.FechaCita),
        duracion,
        idMascota,
        idCliente,
        idOpcional(body.IdVeterinario),
        idServicio,
        costo,
        idOpcional(body.IdMetodoPago),
        idEstadoCita,
        idEstadoPago,
        proximaCita,
        body.Recordatorio ? 1 : 0,
        typeof body.Observaciones === 'string' ? body.Observaciones.trim() || null : null,
        idOpcional(body.IdUsuario),
      ]
    );

    return NextResponse.json({ success: true, id: (result as { insertId: number }).insertId });
  } catch (error) {
    console.error('Citas POST error:', error);
    return NextResponse.json({ message: 'Error al crear la cita' }, { status: 500 });
  }
}
