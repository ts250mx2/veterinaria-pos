import { readFileSync } from 'fs';
import { join } from 'path';
import mysql from 'mysql2/promise';

/**
 * Seed de la BD base/plantilla del sistema de veterinarias.
 *
 * Crea BDVeterinariaBase (misma arquitectura que integra-estetica): esta BD
 * es la plantilla que se replica con CREATE TABLE ... LIKE al crear cada
 * proyecto nuevo, copiando también sus catálogos iniciales. Además asegura
 * la BD maestra BDVeterinariaProjects (tblProyectos, tblUsuarios,
 * tblProyectosUsuarios) donde se registran los proyectos creados.
 *
 * Idempotente: CREATE IF NOT EXISTS en BDs y tablas; los catálogos solo se
 * insertan cuando la tabla está vacía.
 */

// Carga .env manualmente (el seed corre con tsx, fuera de Next.js).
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
    // Sin archivo .env: se usan las variables ya presentes en el entorno.
  }
}

async function ensureBaseDatabase(): Promise<void> {
  const dbName = process.env.DB_NAME || 'BDVeterinariaBase';

  // Primera conexión sin BD para poder crearla.
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: parseInt(process.env.DB_PORT || '3306'),
  });

  console.log(`Creando base de datos ${dbName} si no existe...`);
  await connection.query(
    `CREATE DATABASE IF NOT EXISTS \`${dbName}\` DEFAULT CHARACTER SET utf8mb4`
  );
  await connection.end();

  const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: dbName,
    port: parseInt(process.env.DB_PORT || '3306'),
  });

  console.log('Iniciando tablas...');

  // ── Seguridad ───────────────────────────────────────────────────────────

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblUsuarios (
      IdUsuario INT PRIMARY KEY,
      Usuario VARCHAR(100),
      IdPuesto INT,
      Login VARCHAR(50),
      Password VARCHAR(50),
      Status TINYINT DEFAULT 1
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblPuestos (
      IdPuesto INT PRIMARY KEY,
      Puesto VARCHAR(100),
      Status TINYINT DEFAULT 1
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // ── Catálogos ───────────────────────────────────────────────────────────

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

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblEspecies (
      IdEspecie INT AUTO_INCREMENT PRIMARY KEY,
      Especie VARCHAR(100) NOT NULL,
      Status TINYINT DEFAULT 1
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblRazas (
      IdRaza INT AUTO_INCREMENT PRIMARY KEY,
      IdEspecie INT NOT NULL,
      Raza VARCHAR(150) NOT NULL,
      Status TINYINT DEFAULT 1,
      KEY idx_especie (IdEspecie)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblMascotas (
      IdMascota INT AUTO_INCREMENT PRIMARY KEY,
      IdCliente INT NOT NULL,
      NombreMascota VARCHAR(255) NOT NULL,
      IdEspecie INT,
      IdRaza INT,
      Sexo CHAR(1) COMMENT 'M=Macho, H=Hembra',
      Edad VARCHAR(30),
      Peso DECIMAL(10,2),
      FechaNacimiento DATE,
      Color VARCHAR(100),
      Esterilizado TINYINT DEFAULT 0,
      ArchivoImagen VARCHAR(500),
      FechaRegistro DATETIME DEFAULT NOW(),
      Status TINYINT DEFAULT 1,
      KEY idx_cliente (IdCliente),
      KEY idx_especie (IdEspecie)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Fotos (mascotas, catálogo, etc.) guardadas en BD como BLOB: cada proyecto
  // conserva sus imágenes en su propia base, sin depender del disco.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblFotos (
      IdFoto INT AUTO_INCREMENT PRIMARY KEY,
      Foto MEDIUMBLOB NOT NULL,
      MimeType VARCHAR(50) NOT NULL,
      FechaRegistro DATETIME DEFAULT NOW()
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblVeterinarios (
      IdVeterinario INT AUTO_INCREMENT PRIMARY KEY,
      NombreVeterinario VARCHAR(255) NOT NULL,
      CedulaProfesional VARCHAR(50),
      Especialidad VARCHAR(150),
      Telefono VARCHAR(30),
      CorreoElectronico VARCHAR(255),
      Status TINYINT DEFAULT 1
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblMetodosPago (
      IdMetodoPago INT PRIMARY KEY,
      MetodoPago VARCHAR(100),
      Status TINYINT DEFAULT 1
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblEstadosCita (
      IdEstadoCita INT PRIMARY KEY,
      EstadoCita VARCHAR(100),
      Status TINYINT DEFAULT 1
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblEstadosPago (
      IdEstadoPago INT PRIMARY KEY,
      EstadoPago VARCHAR(100),
      Status TINYINT DEFAULT 1
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // ── Agenda de citas ─────────────────────────────────────────────────────

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblCitas (
      IdCita INT AUTO_INCREMENT PRIMARY KEY,
      FechaCita DATETIME NOT NULL,
      Duracion INT DEFAULT 30,
      IdMascota INT NOT NULL,
      IdCliente INT NOT NULL,
      IdVeterinario INT,
      IdServicio INT,
      Costo DECIMAL(10,2) DEFAULT 0,
      IdMetodoPago INT,
      IdEstadoCita INT DEFAULT 1,
      IdEstadoPago INT DEFAULT 1,
      ProximaCita DATETIME,
      Recordatorio TINYINT DEFAULT 0,
      Observaciones TEXT,
      IdVenta INT,
      IdUsuario INT,
      FechaRegistro DATETIME DEFAULT NOW(),
      Status TINYINT DEFAULT 1,
      KEY idx_fecha (FechaCita),
      KEY idx_mascota (IdMascota),
      KEY idx_cliente (IdCliente),
      KEY idx_veterinario (IdVeterinario),
      KEY idx_estado_cita (IdEstadoCita),
      KEY idx_estado_pago (IdEstadoPago)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // ── Historial clínico ───────────────────────────────────────────────────

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblHistorialClinico (
      IdHistorial INT AUTO_INCREMENT PRIMARY KEY,
      IdMascota INT NOT NULL,
      IdCita INT,
      IdVeterinario INT,
      FechaVisita DATETIME DEFAULT NOW(),
      Peso DECIMAL(10,2),
      Diagnostico TEXT,
      Tratamiento TEXT,
      Vacunas VARCHAR(500),
      Desparasitacion VARCHAR(500),
      ProximoRefuerzo DATE,
      Observaciones TEXT,
      Status TINYINT DEFAULT 1,
      KEY idx_mascota (IdMascota),
      KEY idx_cita (IdCita),
      KEY idx_refuerzo (ProximoRefuerzo)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // ── Punto de venta (misma estructura que integra-estetica) ──────────────

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblCategorias (
      IdCategoria INT PRIMARY KEY,
      Categoria VARCHAR(100),
      EsExtra TINYINT DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Catálogo unificado del POS: productos y servicios en la misma tabla.
  // EsServicio=1 exige cliente y mascota al vender (y alimenta la agenda).
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblProductos (
      IdProducto INT PRIMARY KEY,
      Producto VARCHAR(255),
      Precio1 DECIMAL(10,2),
      Precio2 DECIMAL(10,2) DEFAULT 0,
      Precio3 DECIMAL(10,2) DEFAULT 0,
      IVA DECIMAL(10,2) DEFAULT 0,
      Status TINYINT DEFAULT 1,
      Multiple TINYINT DEFAULT 0,
      IdCategoria INT,
      ArchivoImagen VARCHAR(500),
      EsServicio TINYINT DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblVentas (
      IdVenta INT PRIMARY KEY,
      IdApertura INT,
      IdComputadora INT DEFAULT 1,
      Folio VARCHAR(20),
      Total DECIMAL(10,2),
      FechaVenta DATETIME,
      IdAperturaPago INT,
      Efectivo DECIMAL(10,2),
      Tarjeta DECIMAL(10,2),
      Transferencia DECIMAL(10,2),
      Cancelada TINYINT DEFAULT 0,
      VentaEn TINYINT DEFAULT 1,
      Cliente VARCHAR(255),
      IdCliente INT,
      IdMascota INT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblDetalleVentas (
      IdDetalleVenta INT AUTO_INCREMENT PRIMARY KEY,
      IdVenta INT,
      IdProducto INT,
      Cantidad DECIMAL(10,2),
      Precio DECIMAL(10,2),
      Fecha DATETIME,
      Folio VARCHAR(20),
      IdApertura INT,
      TipoPrecio INT,
      Descuento DECIMAL(10,2),
      EsExtra TINYINT DEFAULT 0,
      IdDetallePadre INT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblAperturasCierres (
      IdApertura INT AUTO_INCREMENT PRIMARY KEY,
      IdUsuarioApertura INT,
      FechaApertura DATETIME,
      FondoCaja DECIMAL(10,2),
      IdSupervisorCierre INT DEFAULT 0,
      FechaCierre DATETIME,
      Efectivo DECIMAL(10,2),
      Tarjeta DECIMAL(10,2),
      TotalVentas DECIMAL(10,2),
      Cancelados INT DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblMovimientos (
      IdMovimiento INT AUTO_INCREMENT PRIMARY KEY,
      IdApertura INT,
      Concepto VARCHAR(255),
      Efectivo DECIMAL(10,2),
      FechaRetiro DATETIME
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Gastos de la clínica. IdApertura opcional: si viene, el gasto salió de la
  // caja abierta y se descuenta del efectivo esperado en el corte.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblGastos (
      IdGasto INT AUTO_INCREMENT PRIMARY KEY,
      Concepto VARCHAR(255) NOT NULL,
      Monto DECIMAL(10,2) NOT NULL,
      FechaGasto DATETIME DEFAULT NOW(),
      IdApertura INT,
      IdUsuario INT,
      Observaciones VARCHAR(500),
      Status TINYINT DEFAULT 1,
      KEY idx_fecha (FechaGasto),
      KEY idx_apertura (IdApertura)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblConfigTicket (
      Id INT PRIMARY KEY DEFAULT 1,
      Header1 VARCHAR(255),
      Header2 VARCHAR(255),
      Header3 VARCHAR(255),
      Header4 VARCHAR(255),
      Header5 VARCHAR(255),
      Footer1 VARCHAR(255),
      Footer2 VARCHAR(255),
      Footer3 VARCHAR(255),
      PrintKitchenDefault TINYINT DEFAULT 0,
      RequireCustomerName TINYINT DEFAULT 1,
      LogoPath VARCHAR(500),
      AppTitle VARCHAR(255),
      PrimaryColor VARCHAR(20),
      PrimaryHover VARCHAR(20),
      AccentColor VARCHAR(20),
      BgColor VARCHAR(20),
      SurfaceColor VARCHAR(20)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // ── Seeds (solo si la tabla está vacía) ─────────────────────────────────

  async function isEmpty(table: string): Promise<boolean> {
    const [rows] = await pool.query(`SELECT COUNT(*) AS total FROM \`${table}\``) as [{ total: number }[], unknown];
    return rows[0].total === 0;
  }

  if (await isEmpty('tblPuestos')) {
    console.log('Seeding puestos...');
    await pool.query('INSERT INTO tblPuestos (IdPuesto, Puesto, Status) VALUES ?', [[
      [1, 'Administrador', 1],
      [2, 'Recepcion', 1],
      [3, 'Veterinario', 1],
    ]]);
  }

  if (await isEmpty('tblUsuarios')) {
    console.log('Seeding default admin...');
    await pool.query(
      'INSERT INTO tblUsuarios (IdUsuario, Usuario, IdPuesto, Login, Password, Status) VALUES (?, ?, ?, ?, ?, ?)',
      [1, 'Administrador', 1, 'admin', 'admin123', 1]
    );
  }

  if (await isEmpty('tblEspecies')) {
    console.log('Seeding especies...');
    await pool.query('INSERT INTO tblEspecies (IdEspecie, Especie) VALUES ?', [[
      [1, 'Perro'],
      [2, 'Gato'],
      [3, 'Ave'],
      [4, 'Conejo'],
      [5, 'Roedor'],
      [6, 'Reptil'],
      [7, 'Otro'],
    ]]);
  }

  if (await isEmpty('tblRazas')) {
    console.log('Seeding razas...');
    await pool.query('INSERT INTO tblRazas (IdRaza, IdEspecie, Raza) VALUES ?', [[
      [1, 1, 'Mestizo'],
      [2, 1, 'Labrador'],
      [3, 1, 'Chihuahua'],
      [4, 1, 'Poodle'],
      [5, 1, 'Pastor Alemán'],
      [6, 1, 'Bulldog Francés'],
      [7, 1, 'Schnauzer'],
      [8, 1, 'Golden Retriever'],
      [9, 2, 'Mestizo'],
      [10, 2, 'Siamés'],
      [11, 2, 'Persa'],
      [12, 2, 'Angora'],
      [13, 2, 'Maine Coon'],
      [14, 3, 'Periquito'],
      [15, 3, 'Canario'],
      [16, 4, 'Conejo doméstico'],
      [17, 5, 'Hámster'],
      [18, 5, 'Cuyo'],
      [19, 6, 'Tortuga'],
      [20, 7, 'Otro'],
    ]]);
  }

  if (await isEmpty('tblMetodosPago')) {
    console.log('Seeding métodos de pago...');
    await pool.query('INSERT INTO tblMetodosPago (IdMetodoPago, MetodoPago) VALUES ?', [[
      [1, 'Efectivo'],
      [2, 'Tarjeta'],
      [3, 'Transferencia'],
    ]]);
  }

  if (await isEmpty('tblEstadosCita')) {
    console.log('Seeding estados de cita...');
    await pool.query('INSERT INTO tblEstadosCita (IdEstadoCita, EstadoCita) VALUES ?', [[
      [1, 'Programada'],
      [2, 'Confirmada'],
      [3, 'Completada'],
      [4, 'Cancelada'],
      [5, 'Reprogramada'],
    ]]);
  }

  if (await isEmpty('tblEstadosPago')) {
    console.log('Seeding estados de pago...');
    await pool.query('INSERT INTO tblEstadosPago (IdEstadoPago, EstadoPago) VALUES ?', [[
      [1, 'Pendiente'],
      [2, 'Pagado'],
      [3, 'Parcial'],
      [4, 'Cancelado'],
    ]]);
  }

  if (await isEmpty('tblCategorias')) {
    console.log('Seeding categorías...');
    await pool.query('INSERT INTO tblCategorias (IdCategoria, Categoria, EsExtra) VALUES ?', [[
      [1, 'Consultas', 0],
      [2, 'Vacunas y Desparasitación', 0],
      [3, 'Estética y Baño', 0],
      [4, 'Cirugías', 0],
      [5, 'Farmacia', 0],
      [6, 'Alimentos y Accesorios', 0],
      [7, 'Extras', 1],
    ]]);
  }

  if (await isEmpty('tblProductos')) {
    console.log('Seeding catálogo unificado (productos y servicios)...');
    await pool.query(
      'INSERT INTO tblProductos (IdProducto, Producto, Precio1, Precio2, Precio3, IVA, Status, Multiple, IdCategoria, EsServicio) VALUES ?', [[
      // Servicios (EsServicio=1): exigen cliente y mascota en el POS.
      [1, 'Consulta General', 350, 0, 0, 0, 1, 0, 1, 1],
      [2, 'Consulta de Seguimiento', 250, 0, 0, 0, 1, 0, 1, 1],
      [3, 'Vacuna Séxtuple Canina', 450, 0, 0, 0, 1, 0, 2, 1],
      [4, 'Vacuna Triple Felina', 450, 0, 0, 0, 1, 0, 2, 1],
      [5, 'Vacuna Antirrábica', 250, 0, 0, 0, 1, 0, 2, 1],
      [6, 'Desparasitación', 150, 0, 0, 0, 1, 0, 2, 1],
      [7, 'Baño Completo', 250, 0, 0, 0, 1, 0, 3, 1],
      [8, 'Baño y Corte', 350, 0, 0, 0, 1, 0, 3, 1],
      [9, 'Corte de Uñas', 80, 0, 0, 0, 1, 0, 3, 1],
      [10, 'Esterilización', 1500, 0, 0, 0, 1, 0, 4, 1],
      [11, 'Limpieza Dental', 800, 0, 0, 0, 1, 0, 4, 1],
      [12, 'Cirugía Menor', 2000, 0, 0, 0, 1, 0, 4, 1],
      // Productos (EsServicio=0): venta libre.
      [13, 'Desparasitante Oral', 150, 0, 0, 0, 1, 0, 5, 0],
      [14, 'Alimento Premium 1kg', 180, 0, 0, 0, 1, 0, 6, 0],
      [15, 'Collar Antipulgas', 220, 0, 0, 0, 1, 0, 6, 0],
    ]]);
  }

  if (await isEmpty('tblVeterinarios')) {
    console.log('Seeding veterinarios...');
    await pool.query(
      'INSERT INTO tblVeterinarios (IdVeterinario, NombreVeterinario, Especialidad) VALUES ?', [[
      [1, 'Veterinario General', 'Medicina General'],
    ]]);
  }

  if (await isEmpty('tblConfigTicket')) {
    console.log('Seeding default config...');
    await pool.query('INSERT INTO tblConfigTicket SET ?', [{
      Id: 1,
      Header1: 'Veterinaria',
      Header2: 'Clínica Veterinaria',
      Header3: 'Tel: 123-456-7890',
      Footer1: 'Gracias por su preferencia',
      Footer2: '¡Vuelva pronto!',
      RequireCustomerName: 1,
      AppTitle: 'Veterinaria POS',
      PrimaryColor: '#2a9d8f',
      PrimaryHover: '#1f7a70',
      AccentColor: '#6fc7ba',
    }]);
  }

  await pool.end();
  console.log(`Base de datos ${dbName} inicializada y seedeada correctamente.`);
}

async function ensureProjectsDatabase(): Promise<void> {
  const dbName = process.env.DB_NAME_PROJECTS || 'BDVeterinariaProjects';

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST_PROJECTS,
    user: process.env.DB_USER_PROJECTS,
    password: process.env.DB_PASSWORD_PROJECTS,
    port: parseInt(process.env.DB_PORT_PROJECTS || '3306'),
  });

  console.log(`Creando BD maestra ${dbName} si no existe...`);
  await connection.query(
    `CREATE DATABASE IF NOT EXISTS \`${dbName}\` DEFAULT CHARACTER SET utf8mb4`
  );
  await connection.end();

  const pool = mysql.createPool({
    host: process.env.DB_HOST_PROJECTS,
    user: process.env.DB_USER_PROJECTS,
    password: process.env.DB_PASSWORD_PROJECTS,
    database: dbName,
    port: parseInt(process.env.DB_PORT_PROJECTS || '3306'),
  });

  // Dueños de proyectos (registro público del sistema multiproyecto).
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblUsuarios (
      IdUsuario INT NOT NULL AUTO_INCREMENT,
      Usuario VARCHAR(150) NOT NULL,
      CorreoElectronico VARCHAR(255) NOT NULL,
      Telefono VARCHAR(30) DEFAULT NULL,
      Passwd VARCHAR(255) NOT NULL,
      FechaAct DATETIME DEFAULT NULL,
      Status INT NOT NULL DEFAULT 0,
      PRIMARY KEY (IdUsuario),
      UNIQUE KEY uq_correo (CorreoElectronico)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblProyectos (
      IdProyecto INT NOT NULL AUTO_INCREMENT,
      Proyecto VARCHAR(255) NOT NULL,
      Dominio VARCHAR(150) DEFAULT NULL,
      BaseDatos VARCHAR(150) DEFAULT NULL,
      Servidor VARCHAR(150) DEFAULT NULL,
      UsuarioBD VARCHAR(150) DEFAULT NULL,
      PasswordBD VARCHAR(150) DEFAULT NULL,
      UUID VARCHAR(64) DEFAULT NULL,
      FechaAct DATETIME DEFAULT NULL,
      Status INT NOT NULL DEFAULT 0,
      PRIMARY KEY (IdProyecto)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tblProyectosUsuarios (
      IdProyectoUsuario INT NOT NULL AUTO_INCREMENT,
      IdProyecto INT NOT NULL,
      IdUsuario INT NOT NULL,
      FechaAct DATETIME DEFAULT NULL,
      PRIMARY KEY (IdProyectoUsuario),
      KEY idx_proyecto (IdProyecto),
      KEY idx_usuario (IdUsuario)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.end();
  console.log(`BD maestra ${dbName} lista.`);
}

async function seed() {
  loadEnvFile();

  // Credenciales SOLO por variables de entorno (ver .env.example).
  if (!process.env.DB_HOST || !process.env.DB_USER || !process.env.DB_PASSWORD) {
    console.error('Faltan DB_HOST / DB_USER / DB_PASSWORD en el entorno (ver .env.example)');
    process.exit(1);
  }

  try {
    await ensureBaseDatabase();

    if (process.env.DB_HOST_PROJECTS && process.env.DB_USER_PROJECTS && process.env.DB_PASSWORD_PROJECTS) {
      await ensureProjectsDatabase();
    } else {
      console.log('Sin variables DB_*_PROJECTS: se omite la BD maestra de proyectos.');
    }
  } catch (error) {
    console.error('Error seeding database:', error);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
}

seed();
