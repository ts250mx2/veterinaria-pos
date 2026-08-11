import { NextResponse } from 'next/server';
import type { ResultSetHeader } from 'mysql2';
import db from '@/lib/db';

// GET /api/razas — lista las razas activas con el nombre de su especie.
// Soporta el filtro opcional ?especie=ID.
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const especieParam = searchParams.get('especie');

    let sql = `
      SELECT r.IdRaza, r.IdEspecie, r.Raza, e.Especie
      FROM tblRazas r
      LEFT JOIN tblEspecies e ON e.IdEspecie = r.IdEspecie
      WHERE r.Status = 1`;
    const valores: number[] = [];

    if (especieParam !== null) {
      const idEspecie = Number.parseInt(especieParam, 10);
      if (Number.isNaN(idEspecie)) {
        return NextResponse.json({ message: 'El parámetro especie debe ser numérico' }, { status: 400 });
      }
      sql += ' AND r.IdEspecie = ?';
      valores.push(idEspecie);
    }

    sql += ' ORDER BY e.Especie ASC, r.Raza ASC';

    const [rows] = await db.query(sql, valores);
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Error al obtener razas:', error);
    return NextResponse.json({ message: 'Error al obtener las razas' }, { status: 500 });
  }
}

// POST /api/razas — crea una raza (IdEspecie y Raza obligatorios).
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const idEspecie = Number.parseInt(String(body.IdEspecie), 10);
    const raza = typeof body.Raza === 'string' ? body.Raza.trim() : '';

    if (Number.isNaN(idEspecie) || idEspecie <= 0) {
      return NextResponse.json({ message: 'La especie es obligatoria' }, { status: 400 });
    }
    if (!raza) {
      return NextResponse.json({ message: 'El nombre de la raza es obligatorio' }, { status: 400 });
    }

    // Verifica que la especie exista y esté activa.
    const [especies] = await db.query(
      'SELECT IdEspecie FROM tblEspecies WHERE IdEspecie = ? AND Status = 1',
      [idEspecie]
    );
    if ((especies as unknown[]).length === 0) {
      return NextResponse.json({ message: 'La especie indicada no existe' }, { status: 400 });
    }

    const [result] = await db.query(
      'INSERT INTO tblRazas (IdEspecie, Raza) VALUES (?, ?)',
      [idEspecie, raza]
    );
    return NextResponse.json({ success: true, id: (result as ResultSetHeader).insertId });
  } catch (error) {
    console.error('Error al crear raza:', error);
    return NextResponse.json({ message: 'Error al crear la raza' }, { status: 500 });
  }
}
