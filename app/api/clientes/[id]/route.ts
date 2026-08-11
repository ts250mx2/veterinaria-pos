import { NextResponse } from 'next/server';
import pool from '@/lib/db';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { NombreCliente, Telefono, WhatsApp, CorreoElectronico, Direccion, Observaciones } = await request.json();
    if (!NombreCliente || !String(NombreCliente).trim()) {
      return NextResponse.json({ message: 'Nombre es obligatorio' }, { status: 400 });
    }

    await pool.query(
      `UPDATE tblClientes
       SET NombreCliente = ?, Telefono = ?, WhatsApp = ?, CorreoElectronico = ?, Direccion = ?, Observaciones = ?
       WHERE IdCliente = ?`,
      [
        String(NombreCliente).trim(),
        Telefono || null,
        WhatsApp || null,
        CorreoElectronico || null,
        Direccion || null,
        Observaciones || null,
        id,
      ]
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Clientes PUT error:', error);
    return NextResponse.json({ message: 'Error al actualizar cliente' }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    // Baja lógica: se conserva el registro con Status = 0
    await pool.query('UPDATE tblClientes SET Status = 0 WHERE IdCliente = ?', [id]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Clientes DELETE error:', error);
    return NextResponse.json({ message: 'Error al eliminar cliente' }, { status: 500 });
  }
}
