'use client';

import { useState, useEffect, useCallback } from 'react';
import type { ComponentType } from 'react';
import {
  BarChart3, CalendarDays, TrendingUp, Users, Syringe, ClipboardList,
  CreditCard, Download, Printer, Search, PawPrint, Inbox, X,
} from 'lucide-react';
import styles from './reportes.module.css';

interface Columna {
  key: string;
  label: string;
  format?: 'moneda' | 'fecha' | 'numero';
}

interface ResultadoReporte {
  columns: Columna[];
  rows: Record<string, unknown>[];
}

interface MascotaBusqueda {
  IdMascota: number;
  NombreMascota: string;
  NombreCliente: string;
}

type FiltroTipo = 'anio' | 'mes' | 'dias' | 'mascota';

interface DefinicionReporte {
  id: string;
  nombre: string;
  descripcion: string;
  icono: ComponentType<{ size?: number | string }>;
  filtros: FiltroTipo[];
}

const REPORTES: DefinicionReporte[] = [
  { id: 'citas-mes', nombre: 'Citas por mes', descripcion: 'Actividad y ingresos mensuales del año', icono: CalendarDays, filtros: ['anio'] },
  { id: 'ingresos-servicio', nombre: 'Ingresos por servicio', descripcion: 'Qué servicios generan más ingresos', icono: TrendingUp, filtros: ['anio', 'mes'] },
  { id: 'clientes-frecuentes', nombre: 'Clientes frecuentes', descripcion: 'Top 20 clientes por número de citas', icono: Users, filtros: ['anio', 'mes'] },
  { id: 'vacunas-proximas', nombre: 'Vacunas próximas', descripcion: 'Refuerzos que vencen en los próximos días', icono: Syringe, filtros: ['dias'] },
  { id: 'historial-mascota', nombre: 'Historial de mascota', descripcion: 'Todas las visitas de una mascota', icono: ClipboardList, filtros: ['mascota'] },
  { id: 'pendientes-pago', nombre: 'Pendientes de pago', descripcion: 'Citas con pago pendiente o parcial', icono: CreditCard, filtros: [] },
];

const MESES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const ANIOS_HACIA_ATRAS = 10;
const RETRASO_BUSQUEDA_MS = 300;
const MINIMO_CARACTERES_BUSQUEDA = 2;

/** Formatea un monto en pesos mexicanos ($1,234.50). */
function formatearMoneda(valor: unknown): string {
  const numero = Number(valor);
  if (valor === null || valor === undefined || valor === '' || Number.isNaN(numero)) return '—';
  return numero.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
}

/** Convierte una fecha yyyy-mm-dd (del API) a dd/mm/yyyy sin problemas de zona horaria. */
function formatearFecha(valor: unknown): string {
  if (typeof valor !== 'string' || valor === '') return '—';
  const partes = valor.slice(0, 10).split('-');
  if (partes.length !== 3) return valor;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

/** Formatea un número con separadores de miles es-MX. */
function formatearNumero(valor: unknown): string {
  const numero = Number(valor);
  if (valor === null || valor === undefined || valor === '' || Number.isNaN(numero)) return '—';
  return numero.toLocaleString('es-MX');
}

/** Aplica el formato indicado por la columna a una celda. */
function formatearCelda(valor: unknown, formato?: Columna['format']): string {
  if (formato === 'moneda') return formatearMoneda(valor);
  if (formato === 'fecha') return formatearFecha(valor);
  if (formato === 'numero') return formatearNumero(valor);
  if (valor === null || valor === undefined || valor === '') return '—';
  return String(valor);
}

/** Escapa una celda para CSV: comillas dobles y separadores. */
function escaparCsv(texto: string): string {
  if (/[",\n\r]/.test(texto)) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

export default function ReportesPage() {
  const anioActual = new Date().getFullYear();

  const [tipoActivo, setTipoActivo] = useState<string>(REPORTES[0].id);
  const [anio, setAnio] = useState<number>(anioActual);
  const [mes, setMes] = useState<string>('');
  const [dias, setDias] = useState<number>(30);

  const [busquedaMascota, setBusquedaMascota] = useState('');
  const [resultadosMascota, setResultadosMascota] = useState<MascotaBusqueda[]>([]);
  const [mascotaSeleccionada, setMascotaSeleccionada] = useState<MascotaBusqueda | null>(null);

  const [resultado, setResultado] = useState<ResultadoReporte | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  const definicionActiva = REPORTES.find((r) => r.id === tipoActivo) ?? REPORTES[0];
  const anios = Array.from({ length: ANIOS_HACIA_ATRAS + 1 }, (_, i) => anioActual - i);

  // Búsqueda de mascotas con retraso (debounce) contra /api/mascotas?q=
  useEffect(() => {
    const texto = busquedaMascota.trim();
    if (tipoActivo !== 'historial-mascota' || texto.length < MINIMO_CARACTERES_BUSQUEDA) {
      setResultadosMascota([]);
      return;
    }
    const temporizador = setTimeout(async () => {
      try {
        const res = await fetch(`/api/mascotas?q=${encodeURIComponent(texto)}`);
        if (res.ok) {
          const data = await res.json();
          setResultadosMascota(Array.isArray(data) ? data : []);
        } else {
          setResultadosMascota([]);
        }
      } catch {
        setResultadosMascota([]);
      }
    }, RETRASO_BUSQUEDA_MS);
    return () => clearTimeout(temporizador);
  }, [busquedaMascota, tipoActivo]);

  const generarReporte = useCallback(async (senal: AbortSignal) => {
    const definicion = REPORTES.find((r) => r.id === tipoActivo);
    if (!definicion) return;

    // El historial requiere mascota seleccionada antes de consultar.
    if (definicion.filtros.includes('mascota') && !mascotaSeleccionada) {
      setResultado(null);
      setError('');
      return;
    }

    const parametros = new URLSearchParams({ tipo: definicion.id });
    if (definicion.filtros.includes('anio')) parametros.set('anio', String(anio));
    if (definicion.filtros.includes('mes') && mes !== '') parametros.set('mes', mes);
    if (definicion.filtros.includes('dias')) parametros.set('dias', String(dias));
    if (definicion.filtros.includes('mascota') && mascotaSeleccionada) {
      parametros.set('mascota', String(mascotaSeleccionada.IdMascota));
    }

    setCargando(true);
    setError('');
    try {
      const res = await fetch(`/api/reportes?${parametros.toString()}`, { signal: senal });
      if (res.ok) {
        const data = await res.json();
        setResultado(data);
      } else {
        const data = await res.json().catch(() => null);
        setResultado(null);
        setError(data?.message || 'Error al generar el reporte');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setResultado(null);
      setError('No se pudo conectar con el servidor');
    } finally {
      if (!senal.aborted) setCargando(false);
    }
  }, [tipoActivo, anio, mes, dias, mascotaSeleccionada]);

  useEffect(() => {
    const controlador = new AbortController();
    generarReporte(controlador.signal);
    return () => controlador.abort();
  }, [generarReporte]);

  const seleccionarMascota = (mascota: MascotaBusqueda) => {
    setMascotaSeleccionada(mascota);
    setBusquedaMascota('');
    setResultadosMascota([]);
  };

  const exportarCsv = () => {
    if (!resultado || resultado.rows.length === 0) return;
    const encabezado = resultado.columns.map((c) => escaparCsv(c.label)).join(',');
    const lineas = resultado.rows.map((fila) =>
      resultado.columns.map((c) => escaparCsv(formatearCelda(fila[c.key], c.format))).join(',')
    );
    // BOM UTF-8 para que Excel reconozca acentos y eñes.
    const contenido = '\uFEFF' + [encabezado, ...lineas].join('\r\n');
    const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    const hoy = new Date().toISOString().slice(0, 10);
    enlace.href = url;
    enlace.download = `reporte-${tipoActivo}-${hoy}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={styles.container}>
      <header className={`${styles.header} ${styles.noImprimir}`}>
        <div className={styles.titleGroup}>
          <BarChart3 size={32} color="var(--gold)" />
          <div>
            <h1>Reportes</h1>
            <p className={styles.subtitle}>Análisis de citas, ingresos y seguimiento clínico</p>
          </div>
        </div>
      </header>

      {/* Selector de tipo de reporte */}
      <div className={`${styles.selectorGrid} ${styles.noImprimir}`}>
        {REPORTES.map((reporte) => {
          const Icono = reporte.icono;
          const activo = reporte.id === tipoActivo;
          return (
            <button
              key={reporte.id}
              type="button"
              className={`${styles.card} ${activo ? styles.cardActiva : ''} glass`}
              onClick={() => setTipoActivo(reporte.id)}
            >
              <span className={styles.cardIcono}><Icono size={22} /></span>
              <span className={styles.cardNombre}>{reporte.nombre}</span>
              <span className={styles.cardDescripcion}>{reporte.descripcion}</span>
            </button>
          );
        })}
      </div>

      {/* Filtros contextuales */}
      {definicionActiva.filtros.length > 0 && (
        <div className={`${styles.filtros} glass ${styles.noImprimir}`}>
          {definicionActiva.filtros.includes('anio') && (
            <div className={styles.filtroGroup}>
              <label htmlFor="filtroAnio">Año</label>
              <select id="filtroAnio" value={anio} onChange={(e) => setAnio(Number(e.target.value))}>
                {anios.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          )}

          {definicionActiva.filtros.includes('mes') && (
            <div className={styles.filtroGroup}>
              <label htmlFor="filtroMes">Mes</label>
              <select id="filtroMes" value={mes} onChange={(e) => setMes(e.target.value)}>
                <option value="">Todos</option>
                {MESES_ES.map((nombre, indice) => (
                  <option key={nombre} value={indice + 1}>{nombre}</option>
                ))}
              </select>
            </div>
          )}

          {definicionActiva.filtros.includes('dias') && (
            <div className={styles.filtroGroup}>
              <label htmlFor="filtroDias">Próximos días</label>
              <input
                id="filtroDias"
                type="number"
                min={1}
                max={365}
                value={dias}
                onChange={(e) => setDias(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
              />
            </div>
          )}

          {definicionActiva.filtros.includes('mascota') && (
            <div className={`${styles.filtroGroup} ${styles.filtroMascota}`}>
              <label htmlFor="filtroMascota">Mascota</label>
              {mascotaSeleccionada ? (
                <div className={styles.chipMascota}>
                  <PawPrint size={16} />
                  <span>{mascotaSeleccionada.NombreMascota} — {mascotaSeleccionada.NombreCliente}</span>
                  <button
                    type="button"
                    aria-label="Quitar mascota"
                    onClick={() => { setMascotaSeleccionada(null); setResultado(null); }}
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <div className={styles.buscador}>
                  <Search size={16} className={styles.buscadorIcono} />
                  <input
                    id="filtroMascota"
                    type="text"
                    placeholder="Buscar por nombre de mascota o dueño..."
                    value={busquedaMascota}
                    onChange={(e) => setBusquedaMascota(e.target.value)}
                    autoComplete="off"
                  />
                  {resultadosMascota.length > 0 && (
                    <ul className={`${styles.dropdown} glass`}>
                      {resultadosMascota.map((mascota) => (
                        <li key={mascota.IdMascota}>
                          <button type="button" onClick={() => seleccionarMascota(mascota)}>
                            <PawPrint size={14} />
                            <span className={styles.dropdownNombre}>{mascota.NombreMascota}</span>
                            <span className={styles.dropdownDueno}>{mascota.NombreCliente}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Barra de acciones y contador */}
      <div className={`${styles.toolbar} ${styles.noImprimir}`}>
        <span className={styles.contador}>
          {resultado ? `${resultado.rows.length} ${resultado.rows.length === 1 ? 'registro' : 'registros'}` : 'Sin datos'}
        </span>
        <div className={styles.acciones}>
          <button
            type="button"
            className={styles.btnSecundario}
            onClick={() => window.print()}
            disabled={!resultado || resultado.rows.length === 0}
          >
            <Printer size={18} /> Imprimir
          </button>
          <button
            type="button"
            className={styles.btnPrimario}
            onClick={exportarCsv}
            disabled={!resultado || resultado.rows.length === 0}
          >
            <Download size={18} /> Exportar CSV
          </button>
        </div>
      </div>

      {/* Título visible solo al imprimir */}
      <div className={styles.tituloImpresion}>
        <h2>{definicionActiva.nombre}</h2>
        <p>{definicionActiva.descripcion}</p>
      </div>

      {/* Resultados */}
      {cargando ? (
        <div className={`${styles.estado} glass`}>Cargando reporte...</div>
      ) : error ? (
        <div className={`${styles.estado} ${styles.estadoError} glass`}>{error}</div>
      ) : !resultado ? (
        <div className={`${styles.estado} glass`}>
          <Inbox size={40} />
          <p>
            {definicionActiva.filtros.includes('mascota')
              ? 'Busca y selecciona una mascota para ver su historial'
              : 'Selecciona un reporte para comenzar'}
          </p>
        </div>
      ) : resultado.rows.length === 0 ? (
        <div className={`${styles.estado} glass`}>
          <Inbox size={40} />
          <p>No hay resultados con los filtros actuales</p>
        </div>
      ) : (
        <div className={`${styles.tableWrapper} glass animate-fade`}>
          <table className={styles.table}>
            <thead>
              <tr>
                {resultado.columns.map((columna) => (
                  <th
                    key={columna.key}
                    className={columna.format === 'moneda' || columna.format === 'numero' ? styles.colNumerica : undefined}
                  >
                    {columna.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {resultado.rows.map((fila, indice) => (
                <tr key={indice}>
                  {resultado.columns.map((columna) => (
                    <td
                      key={columna.key}
                      className={columna.format === 'moneda' || columna.format === 'numero' ? styles.colNumerica : undefined}
                    >
                      {formatearCelda(fila[columna.key], columna.format)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
