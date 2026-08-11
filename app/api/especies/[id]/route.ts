import { NextResponse } from 'next/server';
import db from '@/lib/db';

// PUT /api/especies/[id] — edita el nombre de una especie.
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idEspecie = Number.parseInt(id, 10);
    if (Number.isNaN(idEspecie)) {
      return NextResponse.json({ message: 'Identificador inválido' }, { status: 400 });
    }

    const body = await request.json();
    const especie = typeof body.Especie === 'string' ? body.Especie.trim() : '';
    if (!especie) {
      return NextResponse.json({ message: 'El nombre de la especie es obligatorio' }, { status: 400 });
    }

    await db.query('UPDATE tblEspecies SET Especie = ? WHERE IdEspecie = ?', [especie, idEspecie]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error al actualizar especie:', error);
    return NextResponse.json({ message: 'Error al actualizar la especie' }, { status: 500 });
  }
}

// DELETE /api/especies/[id] — baja lógica (Status = 0).
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idEspecie = Number.parseInt(id, 10);
    if (Number.isNaN(idEspecie)) {
      return NextResponse.json({ message: 'Identificador inválido' }, { status: 400 });
    }

    await db.query('UPDATE tblEspecies SET Status = 0 WHERE IdEspecie = ?', [idEspecie]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error al eliminar especie:', error);
    return NextResponse.json({ message: 'Error al eliminar la especie' }, { status: 500 });
  }
}
