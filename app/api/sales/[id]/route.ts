import { NextResponse } from 'next/server';
import pool from '@/lib/db';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    // Encabezado de la venta enriquecido con el nombre del cliente y de la
    // mascota (LEFT JOIN: las ventas de mostrador pueden no tenerlos).
    const [sales] = await pool.query(
      `SELECT v.*, c.NombreCliente, ms.NombreMascota
       FROM tblVentas v
       LEFT JOIN tblClientes c ON c.IdCliente = v.IdCliente
       LEFT JOIN tblMascotas ms ON ms.IdMascota = v.IdMascota
       WHERE v.IdVenta = ?`,
      [id]
    );
    const venta = (sales as any[])[0];

    if (!venta) {
      return NextResponse.json({ message: 'No encontrada' }, { status: 404 });
    }

    // Orden por IdDetalleVenta: los renglones extra quedan después de su padre.
    const [details] = await pool.query(
      `SELECT d.*, p.Producto
       FROM tblDetalleVentas d
       JOIN tblProductos p ON d.IdProducto = p.IdProducto
       WHERE d.IdVenta = ?
       ORDER BY d.IdDetalleVenta`,
      [id]
    );

    return NextResponse.json({ venta, details });
  } catch (error) {
    return NextResponse.json({ message: 'Error' }, { status: 500 });
  }
}
