import { NextResponse } from 'next/server';
import pool from '@/lib/db';

export async function GET() {
  try {
    // Asegura que la tabla exista (mismo esquema que seed.ts)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tblClientes (
        IdCliente INT AUTO_INCREMENT PRIMARY KEY,
        NombreCliente VARCHAR(255) NOT NULL,
        Telefono VARCHAR(30),
        WhatsApp VARCHAR(30),
        CorreoElectronico VARCHAR(255),
        Direccion VARCHAR(500),
        Observaciones TEXT,
        FechaRegistro DATETIME DEFAULT NOW(),
        Status TINYINT DEFAULT 1
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    const [rows] = await pool.query(
      `SELECT IdCliente, NombreCliente, Telefono, WhatsApp, CorreoElectronico,
              Direccion, Observaciones, FechaRegistro, Status
       FROM tblClientes WHERE Status = 1 ORDER BY NombreCliente ASC`
    );
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Clientes GET error:', error);
    return NextResponse.json({ message: 'Error al obtener clientes' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { NombreCliente, Telefono, WhatsApp, CorreoElectronico, Direccion, Observaciones } = await request.json();
    if (!NombreCliente || !String(NombreCliente).trim()) {
      return NextResponse.json({ message: 'Nombre es obligatorio' }, { status: 400 });
    }

    const [result] = await pool.query(
      `INSERT INTO tblClientes (NombreCliente, Telefono, WhatsApp, CorreoElectronico, Direccion, Observaciones)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        String(NombreCliente).trim(),
        Telefono || null,
        WhatsApp || null,
        CorreoElectronico || null,
        Direccion || null,
        Observaciones || null,
      ]
    );

    return NextResponse.json({ success: true, id: (result as any).insertId });
  } catch (error) {
    console.error('Clientes POST error:', error);
    return NextResponse.json({ message: 'Error al crear cliente' }, { status: 500 });
  }
}
