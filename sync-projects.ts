import { readFileSync } from 'fs';
import { join } from 'path';
import mysql, { Connection, RowDataPacket } from 'mysql2/promise';

/**
 * Sincroniza el esquema de la BD plantilla (BDVeterinariaBase) hacia las BDs
 * de todos los proyectos activos registrados en BDVeterinariaProjects:
 *
 *  1. Tablas faltantes    → CREATE TABLE ... LIKE plantilla
 *  2. Columnas faltantes  → ALTER TABLE ... ADD COLUMN (tipo/null/default y
 *                           posición iguales a la plantilla)
 *  3. Índices faltantes   → ALTER TABLE ... ADD [UNIQUE] KEY
 *  4. Catálogos vacíos    → se copian de la plantilla (solo si están vacíos)
 *
 * Idempotente: correrlo de nuevo no duplica nada. Nunca borra ni modifica
 * columnas/tablas existentes (solo agrega). Uso: npm run sync
 */

// Catálogos que se copian de la plantilla cuando el proyecto los tiene vacíos
// (misma lista que lib/db-init.ts usa al crear un proyecto nuevo).
const SEED_TABLES = [
  'tblUsuarios',
  'tblPuestos',
  'tblCategorias',
  'tblProductos',
  'tblConfigTicket',
  'tblEspecies',
  'tblRazas',
  'tblVeterinarios',
  'tblMetodosPago',
  'tblEstadosCita',
  'tblEstadosPago',
];

function loadEnvFile(): void {
  try {
    const content = readFileSync(join(__dirname, '.env'), 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (match && !process.env[match[1]]) {
        process.env[match[1]] = match[2];
      }
    }
  } catch {
    // Sin .env: se usan las variables ya presentes en el entorno.
  }
}

interface ColumnRow extends RowDataPacket {
  COLUMN_NAME: string;
  COLUMN_TYPE: string;
  IS_NULLABLE: string;
  COLUMN_DEFAULT: string | null;
  EXTRA: string;
}

interface IndexRow extends RowDataPacket {
  INDEX_NAME: string;
  NON_UNIQUE: number;
  COLUMN_NAME: string;
}

async function getColumns(conn: Connection, db: string, table: string): Promise<ColumnRow[]> {
  const [rows] = await conn.query<ColumnRow[]>(
    `SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, EXTRA
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
     ORDER BY ORDINAL_POSITION`,
    [db, table]
  );
  return rows;
}

/** Arma la definición SQL de una columna a partir de information_schema. */
function columnDefinition(conn: Connection, col: ColumnRow): string {
  let def = `\`${col.COLUMN_NAME}\` ${col.COLUMN_TYPE}`;
  if (col.IS_NULLABLE === 'NO') def += ' NOT NULL';

  const rawDefault = col.COLUMN_DEFAULT;
  if (rawDefault !== null && rawDefault !== undefined) {
    const texto = String(rawDefault);
    if (/^current_timestamp/i.test(texto)) {
      def += ' DEFAULT CURRENT_TIMESTAMP';
    } else if (/^'.*'$/.test(texto)) {
      // MariaDB entrega los defaults de texto ya entrecomillados.
      def += ` DEFAULT ${texto}`;
    } else if (texto !== '' && !Number.isNaN(Number(texto))) {
      def += ` DEFAULT ${texto}`;
    } else {
      def += ` DEFAULT ${conn.escape(texto)}`;
    }
  }
  return def;
}

async function syncProject(
  conn: Connection,
  templateDb: string,
  projectDb: string,
  templateTables: string[]
): Promise<void> {
  // 1) Tablas faltantes.
  for (const table of templateTables) {
    const [exists] = await conn.query<RowDataPacket[]>(
      `SHOW TABLES FROM \`${projectDb}\` LIKE ?`, [table]
    );
    if (exists.length === 0) {
      await conn.query(`CREATE TABLE \`${projectDb}\`.\`${table}\` LIKE \`${templateDb}\`.\`${table}\``);
      console.log(`  + tabla creada: ${table}`);
    }
  }

  // 2) Columnas faltantes (misma posición que en la plantilla).
  for (const table of templateTables) {
    const templateCols = await getColumns(conn, templateDb, table);
    const projectCols = await getColumns(conn, projectDb, table);
    const existentes = new Set(projectCols.map((c) => c.COLUMN_NAME));

    let previa: string | null = null;
    for (const col of templateCols) {
      if (!existentes.has(col.COLUMN_NAME)) {
        if (/auto_increment/i.test(col.EXTRA)) {
          console.log(`  ⚠ ${table}.${col.COLUMN_NAME} es AUTO_INCREMENT: agrégala manualmente`);
          previa = col.COLUMN_NAME;
          continue;
        }
        const posicion = previa ? ` AFTER \`${previa}\`` : ' FIRST';
        await conn.query(
          `ALTER TABLE \`${projectDb}\`.\`${table}\` ADD COLUMN ${columnDefinition(conn, col)}${posicion}`
        );
        console.log(`  + columna: ${table}.${col.COLUMN_NAME}`);
      }
      previa = col.COLUMN_NAME;
    }
  }

  // 3) Índices faltantes (excepto PRIMARY).
  for (const table of templateTables) {
    const leerIndices = async (db: string) => {
      const [rows] = await conn.query<IndexRow[]>(
        `SELECT INDEX_NAME, NON_UNIQUE, COLUMN_NAME
         FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME <> 'PRIMARY'
         ORDER BY INDEX_NAME, SEQ_IN_INDEX`,
        [db, table]
      );
      return rows;
    };

    const templateIdx = await leerIndices(templateDb);
    const projectIdx = await leerIndices(projectDb);
    const existentes = new Set(projectIdx.map((i) => i.INDEX_NAME));

    const agrupados = new Map<string, { unique: boolean; cols: string[] }>();
    for (const idx of templateIdx) {
      if (!agrupados.has(idx.INDEX_NAME)) {
        agrupados.set(idx.INDEX_NAME, { unique: idx.NON_UNIQUE === 0, cols: [] });
      }
      agrupados.get(idx.INDEX_NAME)!.cols.push(idx.COLUMN_NAME);
    }

    for (const [nombre, info] of agrupados) {
      if (existentes.has(nombre)) continue;
      const columnas = info.cols.map((c) => `\`${c}\``).join(', ');
      await conn.query(
        `ALTER TABLE \`${projectDb}\`.\`${table}\` ADD ${info.unique ? 'UNIQUE ' : ''}KEY \`${nombre}\` (${columnas})`
      );
      console.log(`  + índice: ${table}.${nombre}`);
    }
  }

  // 4) Catálogos vacíos: copiarlos de la plantilla.
  for (const table of SEED_TABLES) {
    if (!templateTables.includes(table)) continue;
    const [countRows] = await conn.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM \`${projectDb}\`.\`${table}\``
    );
    if (countRows[0].total === 0) {
      await conn.query(
        `INSERT INTO \`${projectDb}\`.\`${table}\` SELECT * FROM \`${templateDb}\`.\`${table}\``
      );
      console.log(`  + catálogo copiado: ${table}`);
    }
  }
}

async function main() {
  loadEnvFile();

  if (!process.env.DB_HOST || !process.env.DB_USER || !process.env.DB_PASSWORD) {
    console.error('Faltan DB_HOST / DB_USER / DB_PASSWORD en el entorno (ver .env.example)');
    process.exit(1);
  }

  const templateDb = process.env.DB_NAME || 'BDVeterinariaBase';
  const projectsDb = process.env.DB_NAME_PROJECTS || 'BDVeterinariaProjects';

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: parseInt(process.env.DB_PORT || '3306'),
  });

  try {
    const [tableRows] = await conn.query<RowDataPacket[]>(
      `SHOW FULL TABLES FROM \`${templateDb}\` WHERE Table_type = 'BASE TABLE'`
    );
    const templateTables = tableRows.map((row) => String(Object.values(row)[0]));
    console.log(`Plantilla ${templateDb}: ${templateTables.length} tablas`);

    const [projects] = await conn.query<RowDataPacket[]>(
      `SELECT IdProyecto, Proyecto, BaseDatos FROM \`${projectsDb}\`.tblProyectos
       WHERE Status = 0 AND BaseDatos IS NOT NULL AND BaseDatos <> ''`
    );

    if (projects.length === 0) {
      console.log('No hay proyectos activos que sincronizar.');
      return;
    }

    for (const project of projects) {
      const [dbExists] = await conn.query<RowDataPacket[]>(
        'SHOW DATABASES LIKE ?', [project.BaseDatos]
      );
      if (dbExists.length === 0) {
        console.log(`\n⚠ ${project.Proyecto}: la BD ${project.BaseDatos} no existe en este servidor, omitida`);
        continue;
      }
      console.log(`\n— Proyecto: ${project.Proyecto} (${project.BaseDatos})`);
      await syncProject(conn, templateDb, String(project.BaseDatos), templateTables);
    }

    console.log('\nSincronización completada.');
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error('Error en la sincronización:', error);
  process.exit(1);
});
