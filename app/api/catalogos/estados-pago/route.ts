import { NextResponse } from 'next/server';
import db from '@/lib/db';

// GET /api/catalogos/estados-pago — lista los estados de pago activos.
export async function GET() {
  try {
    const [rows] = await db.query(
      'SELECT IdEstadoPago, EstadoPago FROM tblEstadosPago WHERE Status = 1 ORDER BY IdEstadoPago ASC'
    );
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Error al obtener estados de pago:', error);
    return NextResponse.json({ message: 'Error al obtener los estados de pago' }, { status: 500 });
  }
}
