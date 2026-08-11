/**
 * Validaciones compartidas del módulo de historial clínico.
 *
 * Se usan en /api/historial (POST) y /api/historial/[id] (PUT). Viven en un
 * archivo aparte porque los route handlers de Next.js solo pueden exportar
 * los métodos HTTP, no utilidades.
 */

const MAX_TEXTO_CORTO = 500;
const PESO_MAXIMO_KG = 1000;

/** Carga de una visita ya validada y normalizada, lista para SQL. */
export interface CargaVisita {
  idCita: number | null;
  idVeterinario: number | null;
  fechaVisita: string | null;
  peso: number | null;
  diagnostico: string | null;
  tratamiento: string | null;
  vacunas: string | null;
  desparasitacion: string | null;
  proximoRefuerzo: string | null;
  observaciones: string | null;
}

/** Valida que el valor sea un entero positivo (ids, días). */
export function esEnteroPositivo(valor: unknown): boolean {
  const numero = Number(valor);
  return Number.isInteger(numero) && numero > 0;
}

/** Normaliza texto: recorta espacios y convierte vacío en null. */
function normalizarTexto(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const texto = valor.trim();
  return texto === '' ? null : texto;
}

/** Acepta 'YYYY-MM-DDTHH:MM[:SS]' o con espacio; regresa formato MySQL o null. */
function normalizarFechaHora(valor: unknown): string | null {
  const texto = normalizarTexto(valor);
  if (!texto) return null;
  const fecha = texto.replace('T', ' ');
  if (!/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}(:\d{2})?)?$/.test(fecha)) return null;
  // Descarta fechas imposibles (p. ej. 2026-02-31).
  if (Number.isNaN(new Date(fecha.replace(' ', 'T')).getTime())) return null;
  return fecha;
}

/** Acepta 'YYYY-MM-DD' (o ISO más largo) y regresa solo la parte de fecha, o null. */
function normalizarFecha(valor: unknown): string | null {
  const texto = normalizarTexto(valor);
  if (!texto || !/^\d{4}-\d{2}-\d{2}/.test(texto)) return null;
  const fecha = texto.slice(0, 10);
  if (Number.isNaN(new Date(`${fecha}T00:00:00`).getTime())) return null;
  return fecha;
}

/** Indica si el campo llegó con contenido (para distinguir vacío de inválido). */
function tieneValor(valor: unknown): boolean {
  return valor !== undefined && valor !== null && String(valor).trim() !== '';
}

/**
 * Valida y normaliza los campos de una visita del historial clínico.
 * Regresa la carga lista para SQL o un mensaje de error en español.
 */
export function validarCargaVisita(
  datos: Record<string, unknown>
): { carga: CargaVisita } | { error: string } {
  const fechaVisita = normalizarFechaHora(datos.FechaVisita);
  if (tieneValor(datos.FechaVisita) && fechaVisita === null) {
    return { error: 'La fecha de visita no es válida' };
  }

  const proximoRefuerzo = normalizarFecha(datos.ProximoRefuerzo);
  if (tieneValor(datos.ProximoRefuerzo) && proximoRefuerzo === null) {
    return { error: 'La fecha del próximo refuerzo no es válida' };
  }

  let peso: number | null = null;
  if (tieneValor(datos.Peso)) {
    const numero = Number(datos.Peso);
    if (!Number.isFinite(numero) || numero <= 0 || numero >= PESO_MAXIMO_KG) {
      return { error: 'El peso debe ser un número mayor a 0' };
    }
    peso = Math.round(numero * 100) / 100;
  }

  let idVeterinario: number | null = null;
  if (tieneValor(datos.IdVeterinario)) {
    if (!esEnteroPositivo(datos.IdVeterinario)) return { error: 'El veterinario no es válido' };
    idVeterinario = Number(datos.IdVeterinario);
  }

  let idCita: number | null = null;
  if (tieneValor(datos.IdCita)) {
    if (!esEnteroPositivo(datos.IdCita)) return { error: 'La cita no es válida' };
    idCita = Number(datos.IdCita);
  }

  const vacunas = normalizarTexto(datos.Vacunas);
  if (vacunas && vacunas.length > MAX_TEXTO_CORTO) {
    return { error: `Las vacunas no pueden exceder ${MAX_TEXTO_CORTO} caracteres` };
  }

  const desparasitacion = normalizarTexto(datos.Desparasitacion);
  if (desparasitacion && desparasitacion.length > MAX_TEXTO_CORTO) {
    return { error: `La desparasitación no puede exceder ${MAX_TEXTO_CORTO} caracteres` };
  }

  return {
    carga: {
      idCita,
      idVeterinario,
      fechaVisita,
      peso,
      diagnostico: normalizarTexto(datos.Diagnostico),
      tratamiento: normalizarTexto(datos.Tratamiento),
      vacunas,
      desparasitacion,
      proximoRefuerzo,
      observaciones: normalizarTexto(datos.Observaciones),
    },
  };
}
