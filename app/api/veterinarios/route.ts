import { NextResponse } from 'next/server';
import type { ResultSetHeader } from 'mysql2';
import db from '@/lib/db';

// Normaliza un campo de texto opcional: cadena recortada o null si viene vacío.
function textoOpcional(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const texto = valor.trim();
  return texto ? texto : null;
}

// GET /api/veterinarios — lista los veterinarios activos con todos sus campos.
export async function GET() {
  try {
    const [rows] = await db.query(
      `SELECT IdVeterinario, NombreVeterinario, CedulaProfesional, Especialidad, Telefono, CorreoElectronico
       FROM tblVeterinarios
       WHERE Status = 1
       ORDER BY NombreVeterinario ASC`
    );
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Error al obtener veterinarios:', error);
    return NextResponse.json({ message: 'Error al obtener los veterinarios' }, { status: 500 });
  }
}

// POST /api/veterinarios — crea un veterinario (NombreVeterinario obligatorio).
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const nombre = typeof body.NombreVeterinario === 'string' ? body.NombreVeterinario.trim() : '';

    if (!nombre) {
      return NextResponse.json({ message: 'El nombre del veterinario es obligatorio' }, { status: 400 });
    }

    const [result] = await db.query(
      `INSERT INTO tblVeterinarios (NombreVeterinario, CedulaProfesional, Especialidad, Telefono, CorreoElectronico)
       VALUES (?, ?, ?, ?, ?)`,
      [
        nombre,
        textoOpcional(body.CedulaProfesional),
        textoOpcional(body.Especialidad),
        textoOpcional(body.Telefono),
        textoOpcional(body.CorreoElectronico),
      ]
    );
    return NextResponse.json({ success: true, id: (result as ResultSetHeader).insertId });
  } catch (error) {
    console.error('Error al crear veterinario:', error);
    return NextResponse.json({ message: 'Error al crear el veterinario' }, { status: 500 });
  }
}
