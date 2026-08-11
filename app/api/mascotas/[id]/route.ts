import { NextResponse } from 'next/server';
import db from '@/lib/db';

/**
 * API de una mascota: detalle con JOINs, edición y baja lógica (Status = 0).
 */

// Mismo SELECT base que el listado: nombres legibles de dueño, especie y raza.
const BASE_SELECT = `
  SELECT
    m.*,
    DATE_FORMAT(m.FechaNacimiento, '%Y-%m-%d') AS FechaNacimiento,
    c.NombreCliente,
    e.Especie,
    r.Raza
  FROM tblMascotas m
  LEFT JOIN tblClientes c ON c.IdCliente = m.IdCliente
  LEFT JOIN tblEspecies e ON e.IdEspecie = m.IdEspecie
  LEFT JOIN tblRazas r ON r.IdRaza = m.IdRaza
`;

interface MascotaData {
  IdCliente: number;
  NombreMascota: string;
  IdEspecie: number | null;
  IdRaza: number | null;
  Sexo: 'M' | 'H' | null;
  Edad: string | null;
  Peso: number | null;
  FechaNacimiento: string | null;
  Color: string | null;
  Esterilizado: number;
  ArchivoImagen: string | null;
}

/** Id de ruta: número entero positivo o null si es inválido. */
function parsearId(id: string): number | null {
  const num = Number(id);
  return Number.isInteger(num) && num > 0 ? num : null;
}

/** Id numérico opcional: null cuando viene vacío, 0 o inválido. */
function idOpcional(value: unknown): number | null {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

/** Texto opcional recortado al largo máximo de la columna; null si viene vacío. */
function textoOpcional(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const texto = value.trim();
  return texto ? texto.slice(0, max) : null;
}

/** Valida y normaliza el cuerpo de edición; devuelve datos o mensaje de error. */
function validarMascota(body: Record<string, unknown>): { data?: MascotaData; error?: string } {
  const idCliente = Number(body.IdCliente);
  if (!Number.isInteger(idCliente) || idCliente <= 0) {
    return { error: 'El cliente (dueño) es obligatorio' };
  }

  const nombre = typeof body.NombreMascota === 'string' ? body.NombreMascota.trim() : '';
  if (!nombre) return { error: 'El nombre de la mascota es obligatorio' };
  if (nombre.length > 255) return { error: 'El nombre de la mascota es demasiado largo' };

  if (body.Sexo != null && body.Sexo !== '' && body.Sexo !== 'M' && body.Sexo !== 'H') {
    return { error: "Sexo inválido: usa 'M' (macho) o 'H' (hembra)" };
  }
  const sexo = body.Sexo === 'M' || body.Sexo === 'H' ? body.Sexo : null;

  let peso: number | null = null;
  if (body.Peso != null && body.Peso !== '') {
    peso = Number(body.Peso);
    if (!Number.isFinite(peso) || peso < 0) return { error: 'El peso debe ser un número válido' };
  }

  let fechaNacimiento: string | null = null;
  if (typeof body.FechaNacimiento === 'string' && body.FechaNacimiento.trim()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.FechaNacimiento.trim())) {
      return { error: 'Fecha de nacimiento inválida (usa formato AAAA-MM-DD)' };
    }
    fechaNacimiento = body.FechaNacimiento.trim();
  }

  return {
    data: {
      IdCliente: idCliente,
      NombreMascota: nombre,
      IdEspecie: idOpcional(body.IdEspecie),
      IdRaza: idOpcional(body.IdRaza),
      Sexo: sexo,
      Edad: textoOpcional(body.Edad, 30),
      Peso: peso,
      FechaNacimiento: fechaNacimiento,
      Color: textoOpcional(body.Color, 100),
      Esterilizado: body.Esterilizado === 1 || body.Esterilizado === '1' || body.Esterilizado === true ? 1 : 0,
      ArchivoImagen: textoOpcional(body.ArchivoImagen, 500),
    },
  };
}

/** GET /api/mascotas/[id] — detalle de una mascota activa. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idMascota = parsearId(id);
    if (!idMascota) {
      return NextResponse.json({ message: 'Id de mascota inválido' }, { status: 400 });
    }

    const [rows] = await db.query(`${BASE_SELECT} WHERE m.IdMascota = ? AND m.Status = 1`, [idMascota]);
    const mascota = (rows as unknown[])[0];
    if (!mascota) {
      return NextResponse.json({ message: 'Mascota no encontrada' }, { status: 404 });
    }

    return NextResponse.json(mascota);
  } catch (error) {
    console.error('Mascota GET error:', error);
    return NextResponse.json({ message: 'Error al obtener la mascota' }, { status: 500 });
  }
}

/** PUT /api/mascotas/[id] — actualiza los datos de la mascota. */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idMascota = parsearId(id);
    if (!idMascota) {
      return NextResponse.json({ message: 'Id de mascota inválido' }, { status: 400 });
    }

    const body = await request.json();
    const { data, error } = validarMascota(body);
    if (!data) {
      return NextResponse.json({ message: error }, { status: 400 });
    }

    const [result] = await db.query(
      `UPDATE tblMascotas SET
        IdCliente = ?, NombreMascota = ?, IdEspecie = ?, IdRaza = ?, Sexo = ?,
        Edad = ?, Peso = ?, FechaNacimiento = ?, Color = ?, Esterilizado = ?, ArchivoImagen = ?
       WHERE IdMascota = ? AND Status = 1`,
      [
        data.IdCliente,
        data.NombreMascota,
        data.IdEspecie,
        data.IdRaza,
        data.Sexo,
        data.Edad,
        data.Peso,
        data.FechaNacimiento,
        data.Color,
        data.Esterilizado,
        data.ArchivoImagen,
        idMascota,
      ]
    );

    if ((result as { affectedRows: number }).affectedRows === 0) {
      return NextResponse.json({ message: 'Mascota no encontrada' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Mascota PUT error:', error);
    return NextResponse.json({ message: 'Error al actualizar la mascota' }, { status: 500 });
  }
}

/** DELETE /api/mascotas/[id] — baja lógica (Status = 0), no borra el registro. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idMascota = parsearId(id);
    if (!idMascota) {
      return NextResponse.json({ message: 'Id de mascota inválido' }, { status: 400 });
    }

    const [result] = await db.query(
      'UPDATE tblMascotas SET Status = 0 WHERE IdMascota = ? AND Status = 1',
      [idMascota]
    );

    if ((result as { affectedRows: number }).affectedRows === 0) {
      return NextResponse.json({ message: 'Mascota no encontrada' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Mascota DELETE error:', error);
    return NextResponse.json({ message: 'Error al eliminar la mascota' }, { status: 500 });
  }
}
