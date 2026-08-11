import { NextResponse } from 'next/server';
import db from '@/lib/db';

// Normaliza un campo de texto opcional: cadena recortada o null si viene vacío.
function textoOpcional(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const texto = valor.trim();
  return texto ? texto : null;
}

// PUT /api/veterinarios/[id] — edita solo los campos enviados en el body.
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idVeterinario = Number.parseInt(id, 10);
    if (Number.isNaN(idVeterinario)) {
      return NextResponse.json({ message: 'Identificador inválido' }, { status: 400 });
    }

    const body = await request.json();
    const asignaciones: string[] = [];
    const valores: (string | number | null)[] = [];

    if (body.NombreVeterinario !== undefined) {
      const nombre = typeof body.NombreVeterinario === 'string' ? body.NombreVeterinario.trim() : '';
      if (!nombre) {
        return NextResponse.json({ message: 'El nombre del veterinario es obligatorio' }, { status: 400 });
      }
      asignaciones.push('NombreVeterinario = ?');
      valores.push(nombre);
    }

    const camposOpcionales = ['CedulaProfesional', 'Especialidad', 'Telefono', 'CorreoElectronico'] as const;
    for (const campo of camposOpcionales) {
      if (body[campo] !== undefined) {
        asignaciones.push(`${campo} = ?`);
        valores.push(textoOpcional(body[campo]));
      }
    }

    if (asignaciones.length === 0) {
      return NextResponse.json({ message: 'No se enviaron campos para actualizar' }, { status: 400 });
    }

    valores.push(idVeterinario);
    await db.query(
      `UPDATE tblVeterinarios SET ${asignaciones.join(', ')} WHERE IdVeterinario = ?`,
      valores
    );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error al actualizar veterinario:', error);
    return NextResponse.json({ message: 'Error al actualizar el veterinario' }, { status: 500 });
  }
}

// DELETE /api/veterinarios/[id] — baja lógica (Status = 0).
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idVeterinario = Number.parseInt(id, 10);
    if (Number.isNaN(idVeterinario)) {
      return NextResponse.json({ message: 'Identificador inválido' }, { status: 400 });
    }

    await db.query('UPDATE tblVeterinarios SET Status = 0 WHERE IdVeterinario = ?', [idVeterinario]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error al eliminar veterinario:', error);
    return NextResponse.json({ message: 'Error al eliminar el veterinario' }, { status: 500 });
  }
}
