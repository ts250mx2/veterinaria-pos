import { NextResponse } from 'next/server';
import db from '@/lib/db';
import {
  obtenerCitas,
  obtenerVentas,
  obtenerVisitas,
  construirResumen,
} from '@/lib/detalle-consultas';

/**
 * Ficha completa de una mascota.
 *
 * GET /api/mascotas/[id]/detalle
 * → { mascota, resumen, citas, ventas, historial }
 *
 * Reúne en una sola respuesta todo lo que la ficha muestra: los datos de la
 * mascota, su historial clínico, sus citas y sus ventas (las ventas ligadas a
 * la mascota por tblVentas.IdMascota).
 */

/** Id de ruta: número entero positivo o null si es inválido. */
function parsearId(id: string): number | null {
  const numero = Number(id);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idMascota = parsearId(id);
    if (idMascota === null) {
      return NextResponse.json({ message: 'Id de mascota inválido' }, { status: 400 });
    }

    const [mascotaRows] = await db.query(
      `SELECT m.*,
              DATE_FORMAT(m.FechaNacimiento, '%Y-%m-%d') AS FechaNacimiento,
              c.NombreCliente, c.Telefono, c.WhatsApp, c.CorreoElectronico,
              e.Especie,
              r.Raza
       FROM tblMascotas m
       LEFT JOIN tblClientes c ON c.IdCliente = m.IdCliente
       LEFT JOIN tblEspecies e ON e.IdEspecie = m.IdEspecie
       LEFT JOIN tblRazas r ON r.IdRaza = m.IdRaza
       WHERE m.IdMascota = ?`,
      [idMascota]
    );
    const mascota = (mascotaRows as unknown[])[0];
    if (!mascota) {
      return NextResponse.json({ message: 'Mascota no encontrada' }, { status: 404 });
    }

    const [citas, ventas, historial] = await Promise.all([
      obtenerCitas('IdMascota', idMascota),
      obtenerVentas('IdMascota', idMascota),
      obtenerVisitas([idMascota]),
    ]);

    return NextResponse.json({
      mascota,
      resumen: construirResumen(citas, ventas, historial),
      citas,
      ventas,
      historial,
    });
  } catch (error) {
    console.error('Detalle de mascota GET error:', error);
    return NextResponse.json(
      { message: 'Error al obtener la ficha de la mascota' },
      { status: 500 }
    );
  }
}
