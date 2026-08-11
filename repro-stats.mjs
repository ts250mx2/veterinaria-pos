import { readFileSync } from 'fs';
import mysql from 'mysql2/promise';

for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}

const conn = await mysql.createConnection({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: parseInt(process.env.DB_PORT || '3306'),
});

const inicio = '2026-08-01 00:00:00';
const fin = '2026-09-01 00:00:00';

const queries = [
  ['clientes', 'SELECT COUNT(*) AS total FROM tblClientes WHERE Status = 1', []],
  ['mascotas', 'SELECT COUNT(*) AS total FROM tblMascotas WHERE Status = 1', []],
  ['citasPeriodo', 'SELECT COUNT(*) AS total FROM tblCitas WHERE Status = 1 AND FechaCita >= ? AND FechaCita < ?', [inicio, fin]],
  ['ingresos', 'SELECT COALESCE(SUM(Costo), 0) AS total FROM tblCitas WHERE Status = 1 AND IdEstadoPago = ? AND FechaCita >= ? AND FechaCita < ?', [2, inicio, fin]],
  ['pendientes', 'SELECT COALESCE(SUM(Costo), 0) AS total FROM tblCitas WHERE Status = 1 AND IdEstadoPago IN (?, ?) AND FechaCita >= ? AND FechaCita < ?', [1, 3, inicio, fin]],
  ['refuerzos', `SELECT COUNT(*) AS total FROM tblHistorialClinico h JOIN tblMascotas m ON m.IdMascota = h.IdMascota AND m.Status = 1 WHERE h.Status = 1 AND h.ProximoRefuerzo BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)`, [30]],
  ['citasHoy', 'SELECT COUNT(*) AS total FROM tblCitas WHERE Status = 1 AND DATE(FechaCita) = CURDATE()', []],
  ['citasPorDia', `SELECT DAY(FechaCita) AS dia, COUNT(*) AS total FROM tblCitas WHERE Status = 1 AND FechaCita >= ? AND FechaCita < ? GROUP BY DAY(FechaCita) ORDER BY dia ASC`, [inicio, fin]],
  ['estadosCita', `SELECT e.IdEstadoCita, e.EstadoCita, COUNT(c.IdCita) AS total FROM tblEstadosCita e LEFT JOIN tblCitas c ON c.IdEstadoCita = e.IdEstadoCita AND c.Status = 1 AND c.FechaCita >= ? AND c.FechaCita < ? WHERE e.Status = 1 GROUP BY e.IdEstadoCita, e.EstadoCita ORDER BY e.IdEstadoCita ASC`, [inicio, fin]],
  ['ingresosServicio', `SELECT p.Producto AS Servicio, COALESCE(SUM(c.Costo), 0) AS total FROM tblCitas c JOIN tblProductos p ON p.IdProducto = c.IdServicio WHERE c.Status = 1 AND c.IdEstadoPago = ? AND c.FechaCita >= ? AND c.FechaCita < ? GROUP BY p.IdProducto, p.Producto ORDER BY total DESC LIMIT 10`, [2, inicio, fin]],
  ['topRefuerzos', `SELECT h.IdMascota, m.NombreMascota, cl.NombreCliente, DATE_FORMAT(h.ProximoRefuerzo, '%Y-%m-%d') AS ProximoRefuerzo, DATEDIFF(h.ProximoRefuerzo, CURDATE()) AS diasFaltantes FROM tblHistorialClinico h JOIN tblMascotas m ON m.IdMascota = h.IdMascota AND m.Status = 1 JOIN tblClientes cl ON cl.IdCliente = m.IdCliente WHERE h.Status = 1 AND h.ProximoRefuerzo IS NOT NULL AND h.ProximoRefuerzo >= DATE_SUB(CURDATE(), INTERVAL ? DAY) ORDER BY h.ProximoRefuerzo ASC LIMIT 5`, [7]],
];

for (const [nombre, sql, vals] of queries) {
  try {
    const [rows] = await conn.query(sql, vals);
    console.log(`OK   ${nombre}: ${rows.length} filas`);
  } catch (e) {
    console.log(`FALLA ${nombre}: ${e.code} ${e.sqlMessage || e.message}`);
  }
}
await conn.end();
