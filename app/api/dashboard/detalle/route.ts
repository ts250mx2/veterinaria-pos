import { NextResponse } from 'next/server';
import { resolverRango } from '@/lib/dashboard-rango';
import {
  esTipoDetalle, LARGO_MAXIMO_CLAVE, TIPOS_CON_CLAVE, TIPOS_DETALLE,
} from '@/lib/dashboard-detalle';
import { construirDetalle, contextoDetalle } from './consultas';

/**
 * Drill-down del dashboard: los renglones que explican cada KPI y cada gráfica.
 *
 * GET /api/dashboard/detalle?tipo=<tipo>&desde=YYYY-MM-DD&hasta=YYYY-MM-DD[&clave=]
 *
 * `tipo` debe ser uno de TIPOS_DETALLE. El rango se valida igual que en
 * /api/dashboard/stats (inclusivo, máximo 366 días); los detalles de universo
 * global (clientes, mascotas, refuerzos, citas de hoy) lo ignoran.
 *
 * `clave` es obligatoria en los detalles de segundo nivel (TIPOS_CON_CLAVE) e
 * identifica el renglón abierto: un día, una categoría, un servicio o un
 * estado de cita. Siempre viaja como parámetro preparado hacia MySQL.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const tipo = searchParams.get('tipo');
    if (!esTipoDetalle(tipo)) {
      return NextResponse.json(
        { message: `Parámetro tipo inválido: se espera uno de ${TIPOS_DETALLE.join(', ')}` },
        { status: 400 }
      );
    }

    const clave = searchParams.get('clave') ?? '';
    if (TIPOS_CON_CLAVE.has(tipo) && clave === '') {
      return NextResponse.json(
        { message: `El detalle ${tipo} requiere el parámetro clave` },
        { status: 400 }
      );
    }
    if (clave.length > LARGO_MAXIMO_CLAVE) {
      return NextResponse.json(
        { message: `El parámetro clave supera los ${LARGO_MAXIMO_CLAVE} caracteres` },
        { status: 400 }
      );
    }

    const rango = resolverRango(searchParams);
    if ('error' in rango) {
      return NextResponse.json({ message: rango.error }, { status: 400 });
    }

    return NextResponse.json(await construirDetalle(tipo, contextoDetalle(rango, clave)));
  } catch (error) {
    console.error('Dashboard detalle GET error:', error);
    return NextResponse.json(
      { message: 'Error al obtener el detalle del dashboard' },
      { status: 500 }
    );
  }
}
