import { NextResponse } from 'next/server';
import db from '@/lib/db';

// GET /api/catalogos/metodos-pago — lista los métodos de pago activos.
export async function GET() {
  try {
    const [rows] = await db.query(
      'SELECT IdMetodoPago, MetodoPago FROM tblMetodosPago WHERE Status = 1 ORDER BY IdMetodoPago ASC'
    );
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Error al obtener métodos de pago:', error);
    return NextResponse.json({ message: 'Error al obtener los métodos de pago' }, { status: 500 });
  }
}
