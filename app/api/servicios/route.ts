import { NextResponse } from 'next/server';
import db from '@/lib/db';

/**
 * GET /api/servicios — alias de solo lectura sobre el catálogo unificado.
 *
 * tblServicios ya no existe: los servicios viven en tblProductos con
 * EsServicio = 1. Este endpoint conserva el contrato que consume la agenda
 * ([{ IdServicio, Servicio, Precio1, ... }]) exponiendo IdProducto como
 * IdServicio y Producto como Servicio. La administración (altas, ediciones
 * y bajas) se hace en la página "Productos y Servicios" vía /api/products.
 */
export async function GET() {
  try {
    const [rows] = await db.query(
      `SELECT IdProducto AS IdServicio, Producto AS Servicio,
              Precio1, Precio2, Precio3, IVA, IdCategoria
       FROM tblProductos
       WHERE EsServicio = 1 AND Status = 1
       ORDER BY Producto ASC`
    );
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Error al obtener servicios:', error);
    return NextResponse.json({ message: 'Error al obtener los servicios' }, { status: 500 });
  }
}
