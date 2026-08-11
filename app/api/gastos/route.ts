import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { validarGasto, esFechaValida, diaSiguiente } from './validacion';

/**
 * Gastos de la clínica (tblGastos).
 *
 * GET  /api/gastos?desde=YYYY-MM-DD&hasta=YYYY-MM-DD → gastos activos del rango (inclusivo)
 * GET  /api/gastos?apertura=N                        → gastos activos ligados a esa apertura de caja
 * POST /api/gastos                                   → registra un gasto; responde { success, id }
 *
 * NOTA: este contrato lo consume también el módulo de Caja; no cambiar la forma
 * de los parámetros ni de las respuestas.
 */

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const apertura = searchParams.get('apertura');
    const desde = searchParams.get('desde');
    const hasta = searchParams.get('hasta');

    // Modo 1: gastos de una apertura de caja específica.
    if (apertura !== null) {
      const idApertura = Number(apertura);
      if (!Number.isInteger(idApertura) || idApertura <= 0) {
        return NextResponse.json({ message: 'Parámetro apertura inválido' }, { status: 400 });
      }
      const [rows] = await db.query(
        'SELECT * FROM tblGastos WHERE Status = 1 AND IdApertura = ? ORDER BY FechaGasto DESC',
        [idApertura]
      );
      return NextResponse.json(rows);
    }

    // Modo 2: gastos por rango de fechas inclusivo [desde, hasta].
    if (desde === null || hasta === null) {
      return NextResponse.json(
        { message: 'Se requieren desde y hasta (YYYY-MM-DD), o el parámetro apertura' },
        { status: 400 }
      );
    }
    if (!esFechaValida(desde)) {
      return NextResponse.json({ message: 'Parámetro desde inválido (YYYY-MM-DD)' }, { status: 400 });
    }
    if (!esFechaValida(hasta)) {
      return NextResponse.json({ message: 'Parámetro hasta inválido (YYYY-MM-DD)' }, { status: 400 });
    }
    if (desde > hasta) {
      return NextResponse.json(
        { message: 'El parámetro desde debe ser menor o igual que hasta' },
        { status: 400 }
      );
    }

    // Rango semiabierto [inicio, fin) para aprovechar el índice de FechaGasto.
    const [rows] = await db.query(
      'SELECT * FROM tblGastos WHERE Status = 1 AND FechaGasto >= ? AND FechaGasto < ? ORDER BY FechaGasto DESC',
      [`${desde} 00:00:00`, `${diaSiguiente(hasta)} 00:00:00`]
    );
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Gastos GET error:', error);
    return NextResponse.json({ message: 'Error al consultar los gastos' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const resultado = validarGasto(body);
    if ('error' in resultado) {
      return NextResponse.json({ message: resultado.error }, { status: 400 });
    }
    const { concepto, monto, fechaGasto, idApertura, idUsuario, observaciones } = resultado.gasto;

    // FechaGasto es opcional: sin valor se registra con NOW().
    const [res] = await db.query(
      `INSERT INTO tblGastos (Concepto, Monto, FechaGasto, IdApertura, IdUsuario, Observaciones, Status)
       VALUES (?, ?, COALESCE(?, NOW()), ?, ?, ?, 1)`,
      [concepto, monto, fechaGasto, idApertura, idUsuario, observaciones]
    );

    return NextResponse.json({ success: true, id: (res as { insertId: number }).insertId });
  } catch (error) {
    console.error('Gastos POST error:', error);
    return NextResponse.json({ message: 'Error al registrar el gasto' }, { status: 500 });
  }
}
