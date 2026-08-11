import { NextResponse } from 'next/server';
import db from '@/lib/db';

// GET /api/catalogos/estados-cita — lista los estados de cita activos.
export async function GET() {
  try {
    const [rows] = await db.query(
      'SELECT IdEstadoCita, EstadoCita FROM tblEstadosCita WHERE Status = 1 ORDER BY IdEstadoCita ASC'
    );
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Error al obtener estados de cita:', error);
    return NextResponse.json({ message: 'Error al obtener los estados de cita' }, { status: 500 });
  }
}
