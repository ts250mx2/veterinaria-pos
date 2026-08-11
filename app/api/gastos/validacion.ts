/**
 * Validación compartida del módulo de gastos (POST /api/gastos y PUT /api/gastos/[id]).
 *
 * Los campos aceptados en el cuerpo replican las columnas de tblGastos:
 * Concepto (obligatorio), Monto (obligatorio, > 0), FechaGasto (opcional),
 * IdApertura (opcional), IdUsuario (opcional) y Observaciones (opcional).
 */

export interface CargaGasto {
  concepto: string;
  monto: number;
  /** 'YYYY-MM-DD HH:mm:ss' normalizada, o null si no se envió (usar NOW()/conservar). */
  fechaGasto: string | null;
  idApertura: number | null;
  idUsuario: number | null;
  observaciones: string | null;
}

export type ResultadoValidacion = { error: string } | { gasto: CargaGasto };

const REGEX_FECHA = /^\d{4}-\d{2}-\d{2}$/;
// Acepta 'YYYY-MM-DD', 'YYYY-MM-DDTHH:mm' (datetime-local), con espacio y/o segundos.
const REGEX_FECHA_HORA = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$/;
const MS_POR_DIA = 86_400_000;

const MAX_CONCEPTO = 255;
const MAX_OBSERVACIONES = 500;
// Límite de DECIMAL(10,2): hasta 8 dígitos enteros.
const MONTO_MAXIMO = 99_999_999.99;

/** Valida que 'YYYY-MM-DD' sea una fecha real (rechaza p. ej. 2026-02-30). */
export function esFechaValida(fecha: string): boolean {
  if (!REGEX_FECHA.test(fecha)) return false;
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const verificacion = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    verificacion.getUTCFullYear() === anio &&
    verificacion.getUTCMonth() === mes - 1 &&
    verificacion.getUTCDate() === dia
  );
}

/** Día siguiente a 'YYYY-MM-DD' (para rangos semiabiertos [inicio, fin)). */
export function diaSiguiente(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const siguiente = new Date(Date.UTC(anio, mes - 1, dia) + MS_POR_DIA);
  const mesTexto = String(siguiente.getUTCMonth() + 1).padStart(2, '0');
  const diaTexto = String(siguiente.getUTCDate()).padStart(2, '0');
  return `${siguiente.getUTCFullYear()}-${mesTexto}-${diaTexto}`;
}

/** Normaliza un id opcional: null si no viene; error si viene pero no es entero positivo. */
function idOpcional(valor: unknown): number | null | 'invalido' {
  if (valor === undefined || valor === null || valor === '') return null;
  const numero = Number(valor);
  return Number.isInteger(numero) && numero > 0 ? numero : 'invalido';
}

/**
 * Normaliza FechaGasto a 'YYYY-MM-DD HH:mm:ss'.
 * Devuelve null si no se envió, o 'invalida' si el formato/fecha no es real.
 */
function normalizarFechaGasto(valor: unknown): string | null | 'invalida' {
  if (valor === undefined || valor === null || valor === '') return null;
  if (typeof valor !== 'string' || !REGEX_FECHA_HORA.test(valor)) return 'invalida';

  let normalizada = valor.replace('T', ' ');
  if (normalizada.length === 10) normalizada += ' 00:00:00';
  else if (normalizada.length === 16) normalizada += ':00';

  // Con formato ISO, los componentes fuera de rango producen NaN.
  if (Number.isNaN(Date.parse(normalizada.replace(' ', 'T')))) return 'invalida';
  return normalizada;
}

/** Valida y normaliza el cuerpo de un gasto. La misma regla aplica en alta y edición. */
export function validarGasto(body: unknown): ResultadoValidacion {
  if (!body || typeof body !== 'object') {
    return { error: 'Cuerpo de la petición inválido' };
  }
  const { Concepto, Monto, FechaGasto, IdApertura, IdUsuario, Observaciones } =
    body as Record<string, unknown>;

  const concepto = typeof Concepto === 'string' ? Concepto.trim() : '';
  if (!concepto) return { error: 'El concepto es obligatorio' };
  if (concepto.length > MAX_CONCEPTO) {
    return { error: `El concepto no puede exceder ${MAX_CONCEPTO} caracteres` };
  }

  const monto = Number(Monto);
  if (!Number.isFinite(monto) || monto <= 0) {
    return { error: 'El monto es obligatorio y debe ser mayor a 0' };
  }
  if (monto > MONTO_MAXIMO) {
    return { error: 'El monto excede el máximo permitido' };
  }

  const fechaGasto = normalizarFechaGasto(FechaGasto);
  if (fechaGasto === 'invalida') {
    return { error: 'FechaGasto inválida: se espera YYYY-MM-DD HH:mm' };
  }

  const idApertura = idOpcional(IdApertura);
  if (idApertura === 'invalido') return { error: 'IdApertura inválido' };

  const idUsuario = idOpcional(IdUsuario);
  if (idUsuario === 'invalido') return { error: 'IdUsuario inválido' };

  let observaciones: string | null = null;
  if (Observaciones !== undefined && Observaciones !== null && Observaciones !== '') {
    if (typeof Observaciones !== 'string') return { error: 'Observaciones inválidas' };
    observaciones = Observaciones.trim().slice(0, MAX_OBSERVACIONES) || null;
  }

  return {
    gasto: {
      concepto,
      monto: Math.round(monto * 100) / 100,
      fechaGasto,
      idApertura,
      idUsuario,
      observaciones,
    },
  };
}
