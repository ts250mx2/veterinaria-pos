import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { esEnteroPositivo, validarCargaVisita } from './validaciones';

/**
 * API del historial clínico de mascotas.
 *
 * GET  /api/historial?mascota=ID   → visitas activas de la mascota (recientes primero).
 * GET  /api/historial?refuerzos=N  → refuerzos programados entre hoy y hoy+N días.
 * POST /api/historial              → registra una nueva visita; si trae Peso,
 *                                    actualiza también el peso vigente en tblMascotas.
 */

const MAX_DIAS_REFUERZOS = 365;

/** Visitas activas de una mascota, con el nombre del veterinario. */
async function obtenerVisitasDeMascota(idMascota: number): Promise<unknown> {
  const [filas] = await db.query(
    `SELECT h.*, v.NombreVeterinario
     FROM tblHistorialClinico h
     LEFT JOIN tblVeterinarios v ON v.IdVeterinario = h.IdVeterinario
     WHERE h.IdMascota = ? AND h.Status = 1
     ORDER BY h.FechaVisita DESC, h.IdHistorial DESC`,
    [idMascota]
  );
  return filas;
}

/** Refuerzos de mascotas activas programados entre hoy y hoy+N días. */
async function obtenerRefuerzosProximos(dias: number): Promise<unknown> {
  const [filas] = await db.query(
    `SELECT h.IdHistorial, h.IdMascota, h.IdVeterinario, h.FechaVisita,
            h.Vacunas, h.Desparasitacion, h.ProximoRefuerzo,
            m.NombreMascota, c.NombreCliente
     FROM tblHistorialClinico h
     INNER JOIN tblMascotas m ON m.IdMascota = h.IdMascota AND m.Status = 1
     LEFT JOIN tblClientes c ON c.IdCliente = m.IdCliente
     WHERE h.Status = 1
       AND h.ProximoRefuerzo IS NOT NULL
       AND h.ProximoRefuerzo BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)
     ORDER BY h.ProximoRefuerzo ASC, m.NombreMascota ASC`,
    [dias]
  );
  return filas;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const mascota = searchParams.get('mascota');
    const refuerzos = searchParams.get('refuerzos');

    if (mascota !== null) {
      if (!esEnteroPositivo(mascota)) {
        return NextResponse.json({ message: 'El parámetro mascota no es válido' }, { status: 400 });
      }
      return NextResponse.json(await obtenerVisitasDeMascota(Number(mascota)));
    }

    if (refuerzos !== null) {
      if (!esEnteroPositivo(refuerzos)) {
        return NextResponse.json({ message: 'El parámetro refuerzos no es válido' }, { status: 400 });
      }
      const dias = Math.min(Number(refuerzos), MAX_DIAS_REFUERZOS);
      return NextResponse.json(await obtenerRefuerzosProximos(dias));
    }

    return NextResponse.json(
      { message: 'Indica el parámetro mascota o refuerzos' },
      { status: 400 }
    );
  } catch (error) {
    return NextResponse.json({ message: 'Error al consultar el historial' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const datos = await request.json();

    if (!esEnteroPositivo(datos.IdMascota)) {
      return NextResponse.json({ message: 'La mascota es obligatoria' }, { status: 400 });
    }
    const idMascota = Number(datos.IdMascota);

    // La visita solo puede registrarse para una mascota activa.
    const [mascotas] = await db.query(
      'SELECT IdMascota FROM tblMascotas WHERE IdMascota = ? AND Status = 1',
      [idMascota]
    );
    if ((mascotas as unknown[]).length === 0) {
      return NextResponse.json({ message: 'La mascota no existe o está inactiva' }, { status: 404 });
    }

    const resultado = validarCargaVisita(datos);
    if ('error' in resultado) {
      return NextResponse.json({ message: resultado.error }, { status: 400 });
    }
    const carga = resultado.carga;

    // Sin FechaVisita se usa NOW() (COALESCE con el parámetro en null).
    const [insercion] = await db.query(
      `INSERT INTO tblHistorialClinico
        (IdMascota, IdCita, IdVeterinario, FechaVisita, Peso, Diagnostico, Tratamiento,
         Vacunas, Desparasitacion, ProximoRefuerzo, Observaciones, Status)
       VALUES (?, ?, ?, COALESCE(?, NOW()), ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        idMascota,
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
      ]
    );

    // Mantiene el peso vigente en la ficha de la mascota.
    if (carga.peso !== null) {
      await db.query('UPDATE tblMascotas SET Peso = ? WHERE IdMascota = ?', [carga.peso, idMascota]);
    }

    const id = (insercion as { insertId: number }).insertId;
    return NextResponse.json({ success: true, id });
  } catch (error) {
    return NextResponse.json({ message: 'Error al registrar la visita' }, { status: 500 });
  }
}
