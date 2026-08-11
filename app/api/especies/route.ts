import { NextResponse } from 'next/server';
import type { ResultSetHeader } from 'mysql2';
import db from '@/lib/db';

// GET /api/especies — lista las especies activas en orden alfabético.
export async function GET() {
  try {
    const [rows] = await db.query(
      'SELECT IdEspecie, Especie FROM tblEspecies WHERE Status = 1 ORDER BY Especie ASC'
    );
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Error al obtener especies:', error);
    return NextResponse.json({ message: 'Error al obtener las especies' }, { status: 500 });
  }
}

// POST /api/especies — crea una especie (IdEspecie es AUTO_INCREMENT).
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const especie = typeof body.Especie === 'string' ? body.Especie.trim() : '';

    if (!especie) {
      return NextResponse.json({ message: 'El nombre de la especie es obligatorio' }, { status: 400 });
    }

    const [result] = await db.query('INSERT INTO tblEspecies (Especie) VALUES (?)', [especie]);
    return NextResponse.json({ success: true, id: (result as ResultSetHeader).insertId });
  } catch (error) {
    console.error('Error al crear especie:', error);
    return NextResponse.json({ message: 'Error al crear la especie' }, { status: 500 });
  }
}
