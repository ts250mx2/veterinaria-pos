import { NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2';
import db from '@/lib/db';

interface FotoRow extends RowDataPacket {
  Foto: Buffer;
  MimeType: string;
}

/**
 * Sirve una foto genérica guardada en BD (tblFotos) por su IdFoto. La ruta
 * que se guarda p. ej. en tblProductos.ArchivoImagen apunta aquí, así que
 * la imagen sale de la base de datos del proyecto activo, no del disco.
 * Convive con /api/fotos/mascota/[id]: el segmento estático "mascota" tiene
 * prioridad sobre este dinámico, así que no hay conflicto de rutas.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const idFoto = Number.parseInt(id, 10);
  if (!Number.isInteger(idFoto) || idFoto <= 0) {
    return NextResponse.json({ message: 'Foto inválida' }, { status: 400 });
  }

  try {
    const [rows] = await db.query(
      'SELECT Foto, MimeType FROM tblFotos WHERE IdFoto = ?',
      [idFoto]
    ) as [FotoRow[], unknown];

    if (rows.length === 0) {
      return NextResponse.json({ message: 'Foto no encontrada' }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(rows[0].Foto), {
      headers: {
        'Content-Type': rows[0].MimeType || 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (error) {
    console.error('Error al servir foto:', error);
    return NextResponse.json({ message: 'Error al obtener la foto' }, { status: 500 });
  }
}
