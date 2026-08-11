import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { esEnteroPositivo, validarCargaVisita } from '../validaciones';

/**
 * API de una entrada del historial clínico.
 *
 * PUT    /api/historial/[id] → edita la visita; si trae Peso lo refleja en tblMascotas.
 * DELETE /api/historial/[id] → baja lógica (Status = 0).
 */

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!esEnteroPositivo(id)) {
      return NextResponse.json({ message: 'El identificador no es válido' }, { status: 400 });
    }
    const idHistorial = Number(id);

    // Se necesita la mascota de la entrada para poder reflejar el peso.
    const [existentes] = await db.query(
      'SELECT IdMascota FROM tblHistorialClinico WHERE IdHistorial = ? AND Status = 1',
      [idHistorial]
    );
    const registros = existentes as { IdMascota: number }[];
    if (registros.length === 0) {
      return NextResponse.json({ message: 'La entrada del historial no existe' }, { status: 404 });
    }

    const datos = await request.json();
    const resultado = validarCargaVisita(datos);
    if ('error' in resultado) {
      return NextResponse.json({ message: resultado.error }, { status: 400 });
    }
    const carga = resultado.carga;

    // IdCita y FechaVisita se conservan cuando no llegan en la petición.
    await db.query(
      `UPDATE tblHistorialClinico
       SET IdCita = COALESCE(?, IdCita),
           IdVeterinario = ?,
           FechaVisita = COALESCE(?, FechaVisita),
           Peso = ?,
           Diagnostico = ?,
           Tratamiento = ?,
           Vacunas = ?,
           Desparasitacion = ?,
           ProximoRefuerzo = ?,
           Observaciones = ?
       WHERE IdHistorial = ?`,
      [
        carga.idCita,
        carga.idVeterinario,
        carga.fechaVisita,
        carga.peso,
        carga.diagnostico,
        carga.tratamiento,
        carga.vacunas,
        carga.desparasitacion,
        carga.proximoRefuerzo,
        carga.observaciones,
        idHistorial,
      ]
    );

    // Mantiene el peso vigente en la ficha de la mascota.
    if (carga.peso !== null) {
      await db.query('UPDATE tblMascotas SET Peso = ? WHERE IdMascota = ?', [
        carga.peso,
        registros[0].IdMascota,
      ]);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ message: 'Error al actualizar la visita' }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!esEnteroPositivo(id)) {
      return NextResponse.json({ message: 'El identificador no es válido' }, { status: 400 });
    }

    const [resultado] = await db.query(
      'UPDATE tblHistorialClinico SET Status = 0 WHERE IdHistorial = ? AND Status = 1',
      [Number(id)]
    );
    if ((resultado as { affectedRows: number }).affectedRows === 0) {
      return NextResponse.json({ message: 'La entrada del historial no existe' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ message: 'Error al eliminar la visita' }, { status: 500 });
  }
}
