import { NextResponse } from 'next/server';
import db from '@/lib/db';

/**
 * API de mascotas: listado con filtros y alta.
 * Baja lógica vía Status (1 activo, 0 baja); sin FKs físicas, JOINs manuales.
 */

// SELECT base con JOINs manuales para traer nombres legibles del dueño,
// especie y raza. FechaNacimiento se formatea en SQL para evitar el
// desfase de zona horaria al serializar la fecha a JSON.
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

/** Valida y normaliza el cuerpo de alta/edición; devuelve datos o mensaje de error. */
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

/**
 * GET /api/mascotas
 * Filtros opcionales: ?cliente=ID (mascotas de un dueño) y ?q=texto
 * (LIKE sobre nombre de mascota o nombre del dueño). Solo activas.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const cliente = searchParams.get('cliente');
    const q = searchParams.get('q');

    let query = `${BASE_SELECT} WHERE m.Status = 1`;
    const params: (string | number)[] = [];

    if (cliente) {
      const idCliente = Number(cliente);
      if (!Number.isInteger(idCliente) || idCliente <= 0) {
        return NextResponse.json({ message: 'Parámetro cliente inválido' }, { status: 400 });
      }
      query += ' AND m.IdCliente = ?';
      params.push(idCliente);
    }

    if (q && q.trim()) {
      query += ' AND (m.NombreMascota LIKE ? OR c.NombreCliente LIKE ?)';
      const like = `%${q.trim()}%`;
      params.push(like, like);
    }

    query += ' ORDER BY m.NombreMascota ASC';

    const [rows] = await db.query(query, params);
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Mascotas GET error:', error);
    return NextResponse.json({ message: 'Error al obtener mascotas' }, { status: 500 });
  }
}

/** POST /api/mascotas — alta de mascota (IdCliente y NombreMascota obligatorios). */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { data, error } = validarMascota(body);
    if (!data) {
      return NextResponse.json({ message: error }, { status: 400 });
    }

    const [result] = await db.query(
      `INSERT INTO tblMascotas
        (IdCliente, NombreMascota, IdEspecie, IdRaza, Sexo, Edad, Peso, FechaNacimiento, Color, Esterilizado, ArchivoImagen)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      ]
    );

    return NextResponse.json({ success: true, id: (result as { insertId: number }).insertId });
  } catch (error) {
    console.error('Mascotas POST error:', error);
    return NextResponse.json({ message: 'Error al crear la mascota' }, { status: 500 });
  }
}
