import { NextResponse } from 'next/server';
import pool from '@/lib/db';

export async function POST(request: Request) {
  try {
    const { cart, total, idApertura, efectivo, tarjeta, transferencia, cliente, idCliente, idMascota } = await request.json();

    if (!Array.isArray(cart) || cart.length === 0) {
      return NextResponse.json({ message: 'El carrito está vacío.' }, { status: 400 });
    }

    const [sessionRows] = await pool.query(
      'SELECT IdApertura FROM tblAperturasCierres WHERE (IdSupervisorCierre = 0 OR IdSupervisorCierre IS NULL) AND IdApertura = ?',
      [idApertura]
    );
    if ((sessionRows as any[]).length === 0) {
      return NextResponse.json({ message: 'No hay caja abierta. Abre la caja antes de vender.' }, { status: 400 });
    }

    const paid = (efectivo || 0) + (tarjeta || 0) + (transferencia || 0);
    if (paid < total - 0.01) {
      return NextResponse.json({ message: 'El monto pagado no cubre el total.' }, { status: 400 });
    }

    // ── Cliente y mascota (opcionales; obligatorios si la venta incluye servicios) ──
    const ventaIdCliente = Number.isInteger(Number(idCliente)) && Number(idCliente) > 0 ? Number(idCliente) : null;
    const ventaIdMascota = Number.isInteger(Number(idMascota)) && Number(idMascota) > 0 ? Number(idMascota) : null;

    // Ids de productos vendidos (renglones y extras). La detección de servicios
    // se hace contra tblProductos: no se confía en banderas enviadas por el cliente.
    const idsProductos = Array.from(new Set(
      (cart as any[])
        .flatMap(item => [
          Number(item.productId),
          ...(Array.isArray(item.extras) ? item.extras.map((ex: any) => Number(ex.IdProducto)) : []),
        ])
        .filter(id => Number.isInteger(id) && id > 0)
    ));

    let ventaConServicios = false;
    if (idsProductos.length > 0) {
      const [servicioRows] = await pool.query(
        'SELECT IdProducto FROM tblProductos WHERE EsServicio = 1 AND IdProducto IN (?)',
        [idsProductos]
      );
      ventaConServicios = (servicioRows as any[]).length > 0;
    }

    if (ventaConServicios && (!ventaIdCliente || !ventaIdMascota)) {
      return NextResponse.json(
        { message: 'La venta incluye servicios: selecciona el cliente y su mascota antes de cobrar.' },
        { status: 400 }
      );
    }

    // Si viene mascota se valida que exista, esté activa y pertenezca al cliente.
    if (ventaIdMascota) {
      if (!ventaIdCliente) {
        return NextResponse.json({ message: 'Selecciona también el cliente dueño de la mascota.' }, { status: 400 });
      }
      const [mascotaRows] = await pool.query(
        'SELECT IdMascota, IdCliente, Status FROM tblMascotas WHERE IdMascota = ?',
        [ventaIdMascota]
      );
      const mascota = (mascotaRows as any[])[0];
      if (!mascota) {
        return NextResponse.json({ message: 'La mascota seleccionada no existe.' }, { status: 400 });
      }
      if (Number(mascota.Status) !== 1) {
        return NextResponse.json({ message: 'La mascota seleccionada está dada de baja.' }, { status: 400 });
      }
      if (Number(mascota.IdCliente) !== ventaIdCliente) {
        return NextResponse.json({ message: 'La mascota seleccionada no pertenece a ese cliente.' }, { status: 400 });
      }
    }

    const [maxVenta] = await pool.query('SELECT MAX(IdVenta) as maxId FROM tblVentas');
    const idVenta = ((maxVenta as any[])[0].maxId || 0) + 1;

    const [maxFolio] = await pool.query(
      'SELECT MAX(CAST(Folio AS UNSIGNED)) as maxFolio FROM tblVentas WHERE IdApertura = ?',
      [idApertura]
    );
    const folio = ((maxFolio as any[])[0].maxFolio || 0) + 1;
    const folioStr = String(folio).padStart(6, '0');

    // Asegura las columnas de cliente y mascota en BDs creadas antes de la migración.
    try {
        await pool.query('ALTER TABLE tblVentas ADD COLUMN IF NOT EXISTS IdCliente INT NULL');
        await pool.query('ALTER TABLE tblVentas ADD COLUMN IF NOT EXISTS IdMascota INT NULL');
    } catch(e) {}

    await pool.query(`
      INSERT INTO tblVentas
        (IdVenta, IdApertura, IdComputadora, Folio, Total, FechaVenta,
         IdAperturaPago, Efectivo, Tarjeta, Transferencia, Cancelada, VentaEn, Cliente, IdCliente, IdMascota)
      VALUES (?, ?, 1, ?, ?, NOW(), ?, ?, ?, ?, 0, 1, ?, ?, ?)
    `, [idVenta, idApertura, folioStr, total, idApertura,
        efectivo || 0, tarjeta || 0, transferencia || 0, cliente || '', ventaIdCliente, ventaIdMascota]);

    for (const item of cart) {
      const [mainRes] = await pool.query(`
        INSERT INTO tblDetalleVentas
          (IdVenta, IdProducto, Cantidad, Precio, Fecha, Folio, IdApertura, TipoPrecio, Descuento, EsExtra)
        VALUES (?, ?, ?, ?, NOW(), ?, ?, ?, 0, ?)
      `, [idVenta, item.productId, item.quantity, item.price, folio, idApertura, item.typePrice, item.isExtra || 0]);

      const parentId = (mainRes as any).insertId;

      for (const extra of item.extras) {
        await pool.query(`
          INSERT INTO tblDetalleVentas
            (IdVenta, IdProducto, Cantidad, Precio, Fecha, Folio, IdApertura, TipoPrecio, Descuento, EsExtra, IdDetallePadre)
          VALUES (?, ?, ?, ?, NOW(), ?, ?, 1, 0, 1, ?)
        `, [idVenta, extra.IdProducto, item.quantity, extra.Precio1, folio, idApertura, parentId]);
      }
    }

    return NextResponse.json({ success: true, idVenta, folio: folioStr });
  } catch (error) {
    console.error('Sales POST error:', error);
    return NextResponse.json({ message: 'Error al procesar la venta' }, { status: 500 });
  }
}
