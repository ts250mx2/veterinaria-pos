# Veterinaria POS

Sistema web de punto de venta y administración para clínicas veterinarias
(clientes, mascotas, agenda de citas, historial clínico y dashboard ejecutivo).
Basado en la arquitectura de **integra-estetica**: Next.js + TypeScript + MySQL,
multiproyecto con BD plantilla.

## Arquitectura de bases de datos

- **BDVeterinariaBase** — BD base/plantilla. Se usa en modo clásico (una sola
  clínica) y como plantilla: al crear un proyecto nuevo, su BD se genera con
  `CREATE TABLE ... LIKE` a partir de esta y se copian los catálogos iniciales.
- **BDVeterinariaProjects** — BD maestra multiproyecto: `tblProyectos` (BD,
  servidor y credenciales de cada proyecto), `tblUsuarios` (dueños) y
  `tblProyectosUsuarios` (relación).

## Esquema de la BD base

| Módulo | Tablas |
|---|---|
| Seguridad | `tblUsuarios`, `tblPuestos` (Administrador, Recepcion, Veterinario) |
| Catálogos | `tblClientes`, `tblEspecies`, `tblRazas`, `tblMascotas`, `tblVeterinarios`, `tblMetodosPago`, `tblEstadosCita`, `tblEstadosPago`, `tblFotos` (imágenes BLOB) |
| Agenda | `tblCitas` (estado, pago, próxima cita, recordatorio; `IdServicio` apunta al catálogo unificado) |
| Historial clínico | `tblHistorialClinico` (peso, diagnóstico, tratamiento, vacunas, desparasitación, próximo refuerzo) |
| Punto de venta | `tblCategorias`, `tblProductos` (catálogo unificado: `EsServicio` 1/0; los servicios exigen cliente y mascota), `tblVentas` (con `IdCliente`/`IdMascota`), `tblDetalleVentas`, `tblAperturasCierres`, `tblMovimientos`, `tblConfigTicket` |

Convenciones (heredadas de integra-estetica): tablas `tblPascalCase`, columnas
`PascalCase`, baja lógica con `Status TINYINT` (1 activo / 0 baja), sin llaves
foráneas físicas (solo índices), `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.

## Inicializar la base de datos

```bash
npm install
npm run seed
```

El seed es idempotente: crea `BDVeterinariaBase` y `BDVeterinariaProjects` si
no existen y solo inserta catálogos en tablas vacías. Credenciales vía `.env`
(ver `.env.example`). Usuario inicial: `admin` / `admin123`.

## Ejecutar la aplicación

```bash
npm run dev     # desarrollo (puerto 3035)
npm run build && npm run start   # producción (puerto 3036)
```

## Módulos

| Ruta | Módulo | Roles |
|---|---|---|
| `/` | POS / Venta (productos, carrito, ticket) | Admin, Recepción |
| `/dashboard` | Dashboard ejecutivo: KPIs, gráficas (línea/dona/barras), top refuerzos, filtros año/mes | Admin |
| `/agenda` | Agenda de citas: calendario, estados, pagos, acciones rápidas | Admin, Recepción, Veterinario |
| `/clientes` | Clientes (WhatsApp, dirección, observaciones) | Admin, Recepción |
| `/mascotas` | Mascotas (especie/raza, foto, esterilizado, peso) | Admin, Recepción, Veterinario |
| `/historial` | Historial clínico por mascota (diagnóstico, vacunas, refuerzos) | Admin, Veterinario |
| `/reportes` | 6 reportes con export CSV e impresión | Admin |
| `/catalogos` | Veterinarios, especies y razas | Admin |
| `/servicios` | Catálogo unificado de productos y servicios (imagen guardada en BD) | Admin |
| `/movimientos` | Historial de movimientos (ventas, gastos, aperturas) con filtros de período, detalle de ticket y registro de gastos | Admin |
| `/cash`, `/categorias`, `/usuarios`, `/configuracion` | POS y administración (heredados de integra-estetica; la caja registra gastos en lugar de entradas/salidas) | Admin |

Roles (`tblPuestos`): 1 Administrador, 2 Recepción, 3 Veterinario. El menú
lateral se filtra por rol; login clásico `admin`/`admin123` o multiproyecto
`usuario@dominio.vet` (el dominio resuelve la BD del proyecto).
