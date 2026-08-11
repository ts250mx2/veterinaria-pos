import mysql, { Pool } from 'mysql2/promise';
import { requireEnv } from '@/lib/env';

// Pool a la BD base/plantilla (BDVeterinariaBase). Se usa como fallback
// cuando no hay proyecto seleccionado (modo clásico de una sola clínica)
// y como plantilla al crear la BD de un proyecto nuevo.
//
// Memoizado en globalThis: en desarrollo, cada hot-reload de Next re-evalúa
// este módulo; sin la memoización se crearía un pool nuevo por recompilación
// sin cerrar el anterior, hasta agotar las conexiones del servidor MySQL
// ("Too many connections").
const globalPools = globalThis as unknown as { vetBasePool?: Pool };

const basePool =
  globalPools.vetBasePool ??
  mysql.createPool({
    host: requireEnv('DB_HOST'),
    user: requireEnv('DB_USER'),
    password: requireEnv('DB_PASSWORD'),
    database: requireEnv('DB_NAME'),
    port: parseInt(process.env.DB_PORT || '3306'),
    waitForConnections: true,
    connectionLimit: parseInt(process.env.DB_CONNECTION_LIMIT || '10'),
    queueLimit: 0,
    // DECIMAL como número JS: sin esto llegan como string y las sumas en el
    // frontend concatenan texto (ej. "350.00" + "330.00" → NaN).
    decimalNumbers: true,
  });

globalPools.vetBasePool = basePool;

export default basePool;
