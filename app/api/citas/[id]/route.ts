import { NextResponse } from 'next/server';
import db from '@/lib/db';

// Catálogos válidos (ver seed.ts): tblEstadosCita y tblEstadosPago.
const ESTADOS_CITA_VALIDOS = [1, 2, 3, 4, 5];
const ESTADOS_PAGO_VALIDOS = [1, 2, 3, 4];

const REGEX_FECHA_HORA = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/;

// Campos que acepta el UPDATE parcial (IdMascota se maneja aparte porque
// re-resuelve el dueño; IdCliente nunca se acepta directo del navegador).
const CAMPOS_ACTUALIZABLES = [
  'FechaCita', 'Duracion', 'IdVeterinario', 'IdServicio', 'Costo',
  'IdMetodoPago', 'IdEstadoCita', 'IdEstadoPago', 'ProximaCita',
  'Recordatorio', 'Observaciones', 'IdVenta', 'IdUsuario',
] as const;

// Mismo SELECT base que /api/citas para que el detalle traiga los catálogos.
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

// Valida el id de la ruta: entero positivo o null.
function parsearId(id: string): number | null {
  const numero = Number(id);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idCita = parsearId(id);
    if (!idCita) {
      return NextResponse.json({ message: 'Id de cita inválido' }, { status: 400 });
    }

    const [rows] = await db.query(`${CITA_SELECT} WHERE c.IdCita = ? AND c.Status = 1`, [idCita]);
    const citas = rows as unknown[];
    if (citas.length === 0) {
      return NextResponse.json({ message: 'Cita no encontrada' }, { status: 404 });
    }

    return NextResponse.json(citas[0]);
  } catch (error) {
    console.error('Cita GET error:', error);
    return NextResponse.json({ message: 'Error al obtener la cita' }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idCita = parsearId(id);
    if (!idCita) {
      return NextResponse.json({ message: 'Id de cita inválido' }, { status: 400 });
    }

    const body = await request.json();

    // UPDATE parcial: solo los campos presentes en el body. Así las acciones
    // rápidas pueden mandar únicamente IdEstadoCita o IdEstadoPago.
    const setClauses: string[] = [];
    const values: unknown[] = [];

    // Si cambia la mascota, el dueño se re-resuelve en el servidor.
    if (body.IdMascota !== undefined) {
      const idMascota = Number(body.IdMascota);
      if (!Number.isInteger(idMascota) || idMascota <= 0) {
        return NextResponse.json({ message: 'Mascota inválida' }, { status: 400 });
      }
      const [mascotaRows] = await db.query(
        'SELECT IdCliente FROM tblMascotas WHERE IdMascota = ? AND Status = 1',
        [idMascota]
      );
      const mascotas = mascotaRows as { IdCliente: number }[];
      if (mascotas.length === 0) {
        return NextResponse.json({ message: 'La mascota seleccionada no existe o está inactiva' }, { status: 400 });
      }
      setClauses.push('IdMascota = ?', 'IdCliente = ?');
      values.push(idMascota, mascotas[0].IdCliente);
    }

    for (const campo of CAMPOS_ACTUALIZABLES) {
      if (body[campo] === undefined) continue;
      let valor = body[campo];

      if (campo === 'FechaCita') {
        if (typeof valor !== 'string' || !REGEX_FECHA_HORA.test(valor)) {
          return NextResponse.json({ message: 'La fecha de la cita tiene un formato inválido' }, { status: 400 });
        }
        valor = normalizarFechaHora(valor);
      } else if (campo === 'ProximaCita') {
        if (valor === null || valor === '') {
          valor = null;
        } else if (typeof valor === 'string' && REGEX_FECHA_HORA.test(valor)) {
          valor = normalizarFechaHora(valor);
        } else {
          return NextResponse.json({ message: 'La próxima cita tiene un formato de fecha inválido' }, { status: 400 });
        }
      } else if (campo === 'IdEstadoCita') {
        if (!ESTADOS_CITA_VALIDOS.includes(Number(valor))) {
          return NextResponse.json({ message: 'Estado de cita inválido' }, { status: 400 });
        }
        valor = Number(valor);
      } else if (campo === 'IdEstadoPago') {
        if (!ESTADOS_PAGO_VALIDOS.includes(Number(valor))) {
          return NextResponse.json({ message: 'Estado de pago inválido' }, { status: 400 });
        }
        valor = Number(valor);
      } else if (campo === 'Duracion') {
        const duracion = Number(valor);
        if (!Number.isInteger(duracion) || duracion <= 0) {
          return NextResponse.json({ message: 'La duración debe ser un entero positivo' }, { status: 400 });
        }
        valor = duracion;
      } else if (campo === 'Costo') {
        if (valor === null || valor === '') {
          valor = null;
        } else if (Number.isFinite(Number(valor)) && Number(valor) >= 0) {
          valor = Number(valor);
        } else {
          return NextResponse.json({ message: 'El costo debe ser un número válido' }, { status: 400 });
        }
      } else if (campo === 'Recordatorio') {
        valor = valor ? 1 : 0;
      } else if (campo === 'IdVeterinario' || campo === 'IdServicio' || campo === 'IdMetodoPago' || campo === 'IdVenta' || campo === 'IdUsuario') {
        if (valor === null || valor === '') {
          valor = null;
        } else if (Number.isInteger(Number(valor)) && Number(valor) > 0) {
          valor = Number(valor);
        } else {
          return NextResponse.json({ message: `Valor inválido para ${campo}` }, { status: 400 });
        }
      } else if (campo === 'Observaciones') {
        valor = typeof valor === 'string' ? valor.trim() || null : null;
      }

      setClauses.push(`${campo} = ?`);
      values.push(valor);
    }

    if (setClauses.length === 0) {
      return NextResponse.json({ message: 'Nada que actualizar' }, { status: 400 });
    }

    const [result] = await db.query(
      `UPDATE tblCitas SET ${setClauses.join(', ')} WHERE IdCita = ? AND Status = 1`,
      [...values, idCita]
    );

    if ((result as { affectedRows: number }).affectedRows === 0) {
      return NextResponse.json({ message: 'Cita no encontrada' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Cita PUT error:', error);
    return NextResponse.json({ message: 'Error al actualizar la cita' }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idCita = parsearId(id);
    if (!idCita) {
      return NextResponse.json({ message: 'Id de cita inválido' }, { status: 400 });
    }

    // Baja lógica: la cita deja de aparecer pero se conserva el registro.
    const [result] = await db.query('UPDATE tblCitas SET Status = 0 WHERE IdCita = ?', [idCita]);
    if ((result as { affectedRows: number }).affectedRows === 0) {
      return NextResponse.json({ message: 'Cita no encontrada' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Cita DELETE error:', error);
    return NextResponse.json({ message: 'Error al eliminar la cita' }, { status: 500 });
  }
}
