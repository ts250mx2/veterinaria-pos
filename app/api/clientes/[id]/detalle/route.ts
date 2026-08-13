import { NextResponse } from 'next/server';
import db from '@/lib/db';
import {
  obtenerCitas,
  obtenerVentas,
  obtenerVisitas,
  construirResumen,
} from '@/lib/detalle-consultas';

/**
 * Ficha completa de un cliente.
 *
 * GET /api/clientes/[id]/detalle
 * → { cliente, resumen, mascotas, citas, ventas, historial }
 *
 * Mismas secciones que la ficha de mascota, pero acotadas al cliente: sus
 * citas y ventas salen de tblCitas/tblVentas.IdCliente, y el historial clínico
 * reúne las visitas de todas sus mascotas.
 *
 * Las mascotas dadas de baja (Status = 0) se incluyen para no perder su
 * historial; la ficha las marca como inactivas.
 */

interface FilaMascota {
  IdMascota: number;
  Status: number;
}

/** Id de ruta: número entero positivo o null si es inválido. */
function parsearId(id: string): number | null {
  const numero = Number(id);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const idCliente = parsearId(id);
    if (idCliente === null) {
      return NextResponse.json({ message: 'Id de cliente inválido' }, { status: 400 });
    }

    const [clienteRows] = await db.query(
      'SELECT * FROM tblClientes WHERE IdCliente = ?',
      [idCliente]
    );
    const cliente = (clienteRows as unknown[])[0];
    if (!cliente) {
      return NextResponse.json({ message: 'Cliente no encontrado' }, { status: 404 });
    }

    const [mascotaRows] = await db.query(
      `SELECT m.IdMascota, m.NombreMascota, m.Sexo, m.Edad, m.Peso, m.Color,
              m.Esterilizado, m.ArchivoImagen, m.Status,
              DATE_FORMAT(m.FechaNacimiento, '%Y-%m-%d') AS FechaNacimiento,
              e.Especie,
              r.Raza
       FROM tblMascotas m
       LEFT JOIN tblEspecies e ON e.IdEspecie = m.IdEspecie
       LEFT JOIN tblRazas r ON r.IdRaza = m.IdRaza
       WHERE m.IdCliente = ?
       ORDER BY m.Status DESC, m.NombreMascota ASC`,
      [idCliente]
    );
    const mascotas = mascotaRows as FilaMascota[];

    const [citas, ventas, historial] = await Promise.all([
      obtenerCitas('IdCliente', idCliente),
      obtenerVentas('IdCliente', idCliente),
      obtenerVisitas(mascotas.map((mascota) => mascota.IdMascota)),
    ]);

    return NextResponse.json({
      cliente,
      resumen: construirResumen(citas, ventas, historial),
      mascotas,
      citas,
      ventas,
      historial,
    });
  } catch (error) {
    console.error('Detalle de cliente GET error:', error);
    return NextResponse.json(
      { message: 'Error al obtener la ficha del cliente' },
      { status: 500 }
    );
  }
}
