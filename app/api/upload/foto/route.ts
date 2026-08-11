import { NextResponse } from 'next/server';
import type { ResultSetHeader } from 'mysql2';
import db from '@/lib/db';

/**
 * Sube una imagen genérica (data URL base64) y la guarda EN BASE DE DATOS
 * (tblFotos, MEDIUMBLOB) — no en disco. Se usa para el catálogo unificado
 * (productos y servicios) y cualquier otra imagen que no sea de mascota.
 * Devuelve la ruta del endpoint que la sirve (/api/fotos/<IdFoto>) para
 * guardarla p. ej. en tblProductos.ArchivoImagen. Al usar el pool por
 * request, la foto queda en la BD del proyecto activo (multiproyecto).
 */

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

const IMAGE_RULES_MESSAGE = 'Usa una imagen PNG, JPG, WEBP o GIF';
const IMAGE_SIZE_MESSAGE = 'La imagen no debe pesar más de 5 MB';

/** Extrae MIME y bytes de un data URL de imagen soportada; null si no es válido. */
function parseImagenDataUrl(dataUrl: string): { mime: string; buffer: Buffer } | null {
  const match = dataUrl.match(/^data:([a-z0-9.+/-]+);base64,(.+)$/i);
  if (!match) return null;

  const mime = match[1].toLowerCase();
  if (!IMAGE_MIMES.has(mime)) return null;

  try {
    return { mime, buffer: Buffer.from(match[2], 'base64') };
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const { imagenBase64 } = await request.json();

    if (!imagenBase64 || typeof imagenBase64 !== 'string') {
      return NextResponse.json({ success: false, message: 'No se recibió ninguna imagen' }, { status: 400 });
    }

    const parsed = parseImagenDataUrl(imagenBase64);
    if (!parsed) {
      return NextResponse.json({ success: false, message: IMAGE_RULES_MESSAGE }, { status: 400 });
    }
    if (parsed.buffer.length > MAX_IMAGE_BYTES) {
      return NextResponse.json({ success: false, message: IMAGE_SIZE_MESSAGE }, { status: 400 });
    }

    const [result] = await db.query(
      'INSERT INTO tblFotos (Foto, MimeType, FechaRegistro) VALUES (?, ?, NOW())',
      [parsed.buffer, parsed.mime]
    );

    const idFoto = (result as ResultSetHeader).insertId;
    return NextResponse.json({ success: true, path: `/api/fotos/${idFoto}` });
  } catch (error) {
    console.error('Upload foto error:', error);
    return NextResponse.json({ success: false, message: 'Error al subir la imagen' }, { status: 500 });
  }
}
