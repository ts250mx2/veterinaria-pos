import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { validarGasto } from '../validacion';

/**
 * Edición y baja lógica de un gasto (tblGastos).
 *
 * PUT    /api/gastos/[id] → actualiza el gasto (misma validación que el alta)
 * DELETE /api/gastos/[id] → baja lógica (Status = 0)
 */

/** Convierte el parámetro de ruta a un id entero positivo, o null si no es válido. */
function parsearId(id: string): number | null {
  const numero = Number(id);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idGasto = parsearId(id);
    if (idGasto === null) {
      return NextResponse.json({ message: 'Id de gasto inválido' }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const resultado = validarGasto(body);
    if ('error' in resultado) {
      return NextResponse.json({ message: resultado.error }, { status: 400 });
    }
    const { concepto, monto, fechaGasto, idApertura, idUsuario, observaciones } = resultado.gasto;
    const claves = body as Record<string, unknown>;

    // Concepto y Monto siempre se actualizan; el resto solo si la clave viene
    // en el cuerpo (así una edición parcial no desliga el gasto de su caja).
    const sets = ['Concepto = ?', 'Monto = ?'];
    const valores: (string | number | null)[] = [concepto, monto];

    if (fechaGasto !== null) {
      sets.push('FechaGasto = ?');
      valores.push(fechaGasto);
    }
    if ('IdApertura' in claves) {
      sets.push('IdApertura = ?');
      valores.push(idApertura);
    }
    if ('IdUsuario' in claves) {
      sets.push('IdUsuario = ?');
      valores.push(idUsuario);
    }
    if ('Observaciones' in claves) {
      sets.push('Observaciones = ?');
      valores.push(observaciones);
    }
    valores.push(idGasto);

    const [res] = await db.query(
      `UPDATE tblGastos SET ${sets.join(', ')} WHERE IdGasto = ? AND Status = 1`,
      valores
    );
    if ((res as { affectedRows: number }).affectedRows === 0) {
      return NextResponse.json({ message: 'Gasto no encontrado' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Gastos PUT error:', error);
    return NextResponse.json({ message: 'Error al actualizar el gasto' }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idGasto = parsearId(id);
    if (idGasto === null) {
      return NextResponse.json({ message: 'Id de gasto inválido' }, { status: 400 });
    }

    // Baja lógica: se conserva el registro con Status = 0.
    const [res] = await db.query(
      'UPDATE tblGastos SET Status = 0 WHERE IdGasto = ? AND Status = 1',
      [idGasto]
    );
    if ((res as { affectedRows: number }).affectedRows === 0) {
      return NextResponse.json({ message: 'Gasto no encontrado' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Gastos DELETE error:', error);
    return NextResponse.json({ message: 'Error al eliminar el gasto' }, { status: 500 });
  }
}
