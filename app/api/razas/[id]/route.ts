import { NextResponse } from 'next/server';
import db from '@/lib/db';

// PUT /api/razas/[id] — edita la raza (IdEspecie y Raza obligatorios).
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idRaza = Number.parseInt(id, 10);
    if (Number.isNaN(idRaza)) {
      return NextResponse.json({ message: 'Identificador inválido' }, { status: 400 });
    }

    const body = await request.json();
    const idEspecie = Number.parseInt(String(body.IdEspecie), 10);
    const raza = typeof body.Raza === 'string' ? body.Raza.trim() : '';

    if (Number.isNaN(idEspecie) || idEspecie <= 0) {
      return NextResponse.json({ message: 'La especie es obligatoria' }, { status: 400 });
    }
    if (!raza) {
      return NextResponse.json({ message: 'El nombre de la raza es obligatorio' }, { status: 400 });
    }

    await db.query(
      'UPDATE tblRazas SET IdEspecie = ?, Raza = ? WHERE IdRaza = ?',
      [idEspecie, raza, idRaza]
    );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error al actualizar raza:', error);
    return NextResponse.json({ message: 'Error al actualizar la raza' }, { status: 500 });
  }
}

// DELETE /api/razas/[id] — baja lógica (Status = 0).
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idRaza = Number.parseInt(id, 10);
    if (Number.isNaN(idRaza)) {
      return NextResponse.json({ message: 'Identificador inválido' }, { status: 400 });
    }

    await db.query('UPDATE tblRazas SET Status = 0 WHERE IdRaza = ?', [idRaza]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error al eliminar raza:', error);
    return NextResponse.json({ message: 'Error al eliminar la raza' }, { status: 500 });
  }
}
