'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Users, PawPrint, CalendarDays, TrendingUp, AlertTriangle,
  Syringe, Stethoscope, CalendarClock, Banknote, CalendarSearch,
  Receipt, Wallet,
} from 'lucide-react';
import styles from './dashboard.module.css';

// ─── Tipos ───────────────────────────────────────────────────────────────────
interface Kpis {
  totalClientes: number;
  totalMascotas: number;
  citasPeriodo: number;
  ingresosPeriodo: number;
  gastosPeriodo: number;
  balancePeriodo: number;
  pendientesPago: number;
  proximosRefuerzos: number;
  citasHoy: number;
}

interface CitaDia { fecha: string; total: number; }
interface VentaDia { fecha: string; total: number; }
interface GastoDia { fecha: string; total: number; }
interface VentaCategoria { Categoria: string; total: number; }
interface EstadoCita { IdEstadoCita: number; EstadoCita: string; total: number; }
interface IngresoServicio { Servicio: string; total: number; }
interface Refuerzo {
  IdMascota: number;
  NombreMascota: string;
  NombreCliente: string;
  ProximoRefuerzo: string;
  diasFaltantes: number;
}

interface DatosDashboard {
  kpis: Kpis;
  citasPorDia: CitaDia[];
  ventasPorDia: VentaDia[];
  gastosPorDia: GastoDia[];
  ventasPorCategoria: VentaCategoria[];
  estadosCita: EstadoCita[];
  ingresosPorServicio: IngresoServicio[];
  topRefuerzos: Refuerzo[];
}

// ─── Constantes ──────────────────────────────────────────────────────────────
type Preset = 'dia' | 'semana' | 'mes';

interface RangoFechas { desde: string; hasta: string; }

const PRESETS: { id: Preset; etiqueta: string }[] = [
  { id: 'dia', etiqueta: 'Día' },
  { id: 'semana', etiqueta: 'Semana' },
  { id: 'mes', etiqueta: 'Mes' },
];

// Eje X de la gráfica de línea: umbral de rango corto y control de saturación.
const DIAS_RANGO_CORTO = 31;
const PUNTOS_SIN_ALTERNAR = 16;
const MAX_ETIQUETAS_EJE = 11;

// Colores fijos por estado de cita (catálogo tblEstadosCita).
const COLORES_ESTADO: Record<number, string> = {
  1: '#3498db', // Programada — azul
  2: '#2a9d8f', // Confirmada — teal
  3: '#2ecc71', // Completada — verde
  4: '#e74c3c', // Cancelada — rojo
  5: '#f39c12', // Reprogramada — ámbar
};

const COLORES_BARRAS = [
  'var(--gold)', '#2a9d8f', '#3498db', '#2ecc71', '#f39c12',
  '#a78bfa', '#fb923c', '#60a5fa', '#f472b6', '#34d399',
];

// Paleta del treemap de ventas por categoría (teal y variaciones del tema).
const COLORES_TREEMAP = ['#2a9d8f', '#1f7a70', '#6fc7ba', '#8ab17d', '#e9c46a', '#f4a261', '#e76f51'];
const COLOR_SIN_CATEGORIA = '#7f8c8d';
/** Rellenos claros del treemap que necesitan texto oscuro para contraste. */
const RELLENOS_CLAROS = new Set(['#6fc7ba', '#8ab17d', '#e9c46a', '#f4a261']);

// Lienzo del treemap y umbrales para dibujar la etiqueta dentro del rectángulo.
const TREEMAP_W = 600;
const TREEMAP_H = 280;
const MIN_ANCHO_ETIQUETA = 84;
const MIN_ALTO_ETIQUETA = 40;
const ANCHO_APROX_CARACTER = 7.5;

const KPIS_VACIOS: Kpis = {
  totalClientes: 0, totalMascotas: 0, citasPeriodo: 0, ingresosPeriodo: 0,
  gastosPeriodo: 0, balancePeriodo: 0,
  pendientesPago: 0, proximosRefuerzos: 0, citasHoy: 0,
};

// Umbrales del badge de refuerzos (en días faltantes).
const DIAS_BADGE_ROJO = 7;
const DIAS_BADGE_AMBAR = 15;

// ─── Helpers ─────────────────────────────────────────────────────────────────
const fmt = (n: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 }).format(n || 0);

/** Moneda compacta para etiquetas de eje ($1.2 k) sin saturar el espacio. */
const fmtCompacto = (n: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: 'MXN', notation: 'compact', maximumFractionDigits: 1,
  }).format(n || 0);

const fmtFecha = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });

/** Formatea una fecha en horario LOCAL como 'YYYY-MM-DD' (sin toISOString, que desfasa el día). */
function aFechaLocal(fecha: Date): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/** Convierte 'YYYY-MM-DD' a 'dd/mm/yyyy' legible, sin pasar por objetos Date. */
function aFechaLegible(iso: string): string {
  const [anio, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${anio}`;
}

/** Rango [desde, hasta] en horario local: hoy / semana actual (lunes-domingo) / mes actual. */
function rangoDePreset(preset: Preset): RangoFechas {
  const hoy = new Date();
  if (preset === 'dia') {
    const fecha = aFechaLocal(hoy);
    return { desde: fecha, hasta: fecha };
  }
  if (preset === 'semana') {
    const offsetLunes = (hoy.getDay() + 6) % 7; // getDay(): 0 = domingo
    const lunes = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - offsetLunes);
    const domingo = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - offsetLunes + 6);
    return { desde: aFechaLocal(lunes), hasta: aFechaLocal(domingo) };
  }
  const primerDia = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  const ultimoDia = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);
  return { desde: aFechaLocal(primerDia), hasta: aFechaLocal(ultimoDia) };
}

/**
 * Etiquetado del eje X compartido por las gráficas diarias: número de día si el
 * rango es corto y no cruza de mes; dd/mm en caso contrario. `paso` espacia las
 * etiquetas para que no se encimen (~10-12 máx). Requiere data no vacía.
 */
function ejeXFechas(data: { fecha: string }[]): { paso: number; etiqueta: (fecha: string) => string } {
  const cruzaMes = data[0].fecha.slice(0, 7) !== data[data.length - 1].fecha.slice(0, 7);
  const esRangoCorto = data.length <= DIAS_RANGO_CORTO;
  const paso = esRangoCorto
    ? (data.length > PUNTOS_SIN_ALTERNAR ? 2 : 1)
    : Math.ceil(data.length / MAX_ETIQUETAS_EJE);
  const etiqueta = (fecha: string): string => {
    const [, mesTexto, diaTexto] = fecha.split('-');
    if (esRangoCorto && !cruzaMes) return String(Number(diaTexto));
    return `${diaTexto}/${mesTexto}`;
  };
  return { paso, etiqueta };
}

// ─── Gráfica de línea: citas por día del período ─────────────────────────────
function LineaCitasPorDia({ data }: { data: CitaDia[] }) {
  const maxTotal = Math.max(...data.map(d => d.total), 0);
  if (data.length === 0 || maxTotal === 0) {
    return <div className={styles.chartEmpty}>Sin citas en el período seleccionado</div>;
  }

  const W = 780, H = 200, PAD = { t: 16, r: 20, b: 36, l: 44 };
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;

  // Eje Y con enteros: 4 pasos limpios hacia arriba.
  const paso = Math.max(1, Math.ceil(maxTotal / 4));
  const yMax = paso * 4;

  const toX = (i: number) => PAD.l + (i / Math.max(data.length - 1, 1)) * innerW;
  const toY = (v: number) => PAD.t + innerH - (v / yMax) * innerH;

  const points = data.map((d, i) => `${toX(i)},${toY(d.total)}`).join(' ');
  const areaPoints = [
    `${PAD.l},${PAD.t + innerH}`,
    ...data.map((d, i) => `${toX(i)},${toY(d.total)}`),
    `${toX(data.length - 1)},${PAD.t + innerH}`,
  ].join(' ');

  const yTicks = [0, 1, 2, 3, 4].map(n => ({ v: n * paso, y: toY(n * paso) }));

  const { paso: pasoEtiquetas, etiqueta: etiquetaEje } = ejeXFechas(data);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} preserveAspectRatio="none">
      <defs>
        <linearGradient id="citasGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--gold)" stopOpacity="0.3" />
          <stop offset="100%" stopColor="var(--gold)" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {/* Rejilla Y */}
      {yTicks.map(({ v, y }) => (
        <g key={v}>
          <line x1={PAD.l} y1={y} x2={W - PAD.r} y2={y} stroke="var(--border)" strokeWidth="1" />
          <text x={PAD.l - 8} y={y + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">{v}</text>
        </g>
      ))}

      {/* Área */}
      <polygon points={areaPoints} fill="url(#citasGrad)" />

      {/* Línea */}
      <polyline points={points} fill="none" stroke="var(--gold)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

      {/* Puntos + etiquetas de fecha espaciadas para no saturar */}
      {data.map((d, i) => (
        <g key={d.fecha}>
          <circle cx={toX(i)} cy={toY(d.total)} r="3.5" fill="var(--gold)" stroke="var(--surface)" strokeWidth="2">
            <title>{`${aFechaLegible(d.fecha)} — ${d.total} cita${d.total === 1 ? '' : 's'}`}</title>
          </circle>
          {i % pasoEtiquetas === 0 && (
            <text x={toX(i)} y={PAD.t + innerH + 16} textAnchor="middle" fontSize="10" fill="var(--text-muted)">
              {etiquetaEje(d.fecha)}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

// ─── Gráfica de línea: ventas por día del período ────────────────────────────
function LineaVentasPorDia({ data }: { data: VentaDia[] }) {
  const maxTotal = Math.max(...data.map(d => d.total), 0);
  if (data.length === 0 || maxTotal === 0) {
    return <div className={styles.chartEmpty}>Sin ventas en el período seleccionado</div>;
  }

  const W = 780, H = 200, PAD = { t: 16, r: 20, b: 36, l: 58 };
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;

  // Eje Y monetario: 4 pasos limpios hacia arriba.
  const paso = Math.max(1, Math.ceil(maxTotal / 4));
  const yMax = paso * 4;

  const toX = (i: number) => PAD.l + (i / Math.max(data.length - 1, 1)) * innerW;
  const toY = (v: number) => PAD.t + innerH - (v / yMax) * innerH;

  const points = data.map((d, i) => `${toX(i)},${toY(d.total)}`).join(' ');
  const areaPoints = [
    `${PAD.l},${PAD.t + innerH}`,
    ...data.map((d, i) => `${toX(i)},${toY(d.total)}`),
    `${toX(data.length - 1)},${PAD.t + innerH}`,
  ].join(' ');

  const yTicks = [0, 1, 2, 3, 4].map(n => ({ v: n * paso, y: toY(n * paso) }));
  const { paso: pasoEtiquetas, etiqueta: etiquetaEje } = ejeXFechas(data);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} preserveAspectRatio="none">
      <defs>
        <linearGradient id="ventasGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2a9d8f" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#2a9d8f" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {/* Rejilla Y */}
      {yTicks.map(({ v, y }) => (
        <g key={v}>
          <line x1={PAD.l} y1={y} x2={W - PAD.r} y2={y} stroke="var(--border)" strokeWidth="1" />
          <text x={PAD.l - 8} y={y + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)">{fmtCompacto(v)}</text>
        </g>
      ))}

      {/* Área */}
      <polygon points={areaPoints} fill="url(#ventasGrad)" />

      {/* Línea */}
      <polyline points={points} fill="none" stroke="#2a9d8f" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

      {/* Puntos + etiquetas de fecha espaciadas para no saturar */}
      {data.map((d, i) => (
        <g key={d.fecha}>
          <circle cx={toX(i)} cy={toY(d.total)} r="3.5" fill="#2a9d8f" stroke="var(--surface)" strokeWidth="2">
            <title>{`${aFechaLegible(d.fecha)} — ${fmt(d.total)}`}</title>
          </circle>
          {i % pasoEtiquetas === 0 && (
            <text x={toX(i)} y={PAD.t + innerH + 16} textAnchor="middle" fontSize="10" fill="var(--text-muted)">
              {etiquetaEje(d.fecha)}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

// ─── Treemap: ventas por categoría ───────────────────────────────────────────
interface RectTreemap extends VentaCategoria {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  pct: number;
}

/**
 * Treemap slice-and-dice: ordena desc y reparte el lienzo asignando a cada
 * categoría una rebanada proporcional del rectángulo restante, cortando
 * siempre a lo largo del lado más largo (alterna horizontal/vertical solo).
 */
function construirTreemap(data: VentaCategoria[], granTotal: number): RectTreemap[] {
  const ordenadas = [...data].sort((a, b) => b.total - a.total);
  const rects: RectTreemap[] = [];
  let x = 0, y = 0, w = TREEMAP_W, h = TREEMAP_H;
  let restante = granTotal;

  ordenadas.forEach((item, i) => {
    const color = item.Categoria === 'Sin categoría'
      ? COLOR_SIN_CATEGORIA
      : COLORES_TREEMAP[i % COLORES_TREEMAP.length];
    const pct = granTotal > 0 ? (item.total / granTotal) * 100 : 0;

    // El último ocupa todo el rectángulo restante (evita huecos por redondeo).
    if (i === ordenadas.length - 1) {
      rects.push({ ...item, x, y, w, h, color, pct });
      return;
    }

    const fraccion = restante > 0 ? item.total / restante : 0;
    if (w >= h) {
      const ancho = w * fraccion;
      rects.push({ ...item, x, y, w: ancho, h, color, pct });
      x += ancho;
      w -= ancho;
    } else {
      const alto = h * fraccion;
      rects.push({ ...item, x, y, w, h: alto, color, pct });
      y += alto;
      h -= alto;
    }
    restante -= item.total;
  });

  return rects;
}

function TreemapVentasCategoria({ data }: { data: VentaCategoria[] }) {
  const conVentas = data.filter(c => c.total > 0);
  const granTotal = conVentas.reduce((acc, c) => acc + c.total, 0);
  if (conVentas.length === 0 || granTotal === 0) {
    return <div className={styles.chartEmpty}>Sin ventas en el período seleccionado</div>;
  }

  const rects = construirTreemap(conVentas, granTotal);

  return (
    <div className={styles.treemapWrap}>
      <svg viewBox={`0 0 ${TREEMAP_W} ${TREEMAP_H}`} className={styles.treemapSvg} role="img" aria-label="Ventas por categoría">
        {rects.map(r => {
          const cabeEtiqueta = r.w >= MIN_ANCHO_ETIQUETA && r.h >= MIN_ALTO_ETIQUETA;
          const colorTexto = RELLENOS_CLAROS.has(r.color) ? '#1d3d3a' : '#ffffff';
          const maxCaracteres = Math.floor((r.w - 16) / ANCHO_APROX_CARACTER);
          const nombre = r.Categoria.length > maxCaracteres
            ? `${r.Categoria.slice(0, Math.max(maxCaracteres - 1, 1))}…`
            : r.Categoria;
          return (
            <g key={r.Categoria}>
              <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={r.color} stroke="var(--surface)" strokeWidth="2">
                <title>{`${r.Categoria} — ${fmt(r.total)} (${r.pct.toFixed(1)}%)`}</title>
              </rect>
              {cabeEtiqueta && (
                <>
                  <text x={r.x + 8} y={r.y + 18} fontSize="12" fontWeight="700" fill={colorTexto} pointerEvents="none">
                    {nombre}
                  </text>
                  <text x={r.x + 8} y={r.y + 34} fontSize="11" fill={colorTexto} opacity="0.9" pointerEvents="none">
                    {fmt(r.total)}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>

      <div className={styles.treemapLegend}>
        {rects.map(r => (
          <div
            key={r.Categoria}
            className={styles.treemapLegendItem}
            title={`${r.Categoria} — ${fmt(r.total)} (${r.pct.toFixed(1)}%)`}
          >
            <span className={styles.legendDot} style={{ background: r.color }} />
            <span className={styles.treemapLegendLabel}>{r.Categoria}</span>
            <span className={styles.treemapLegendValue}>{fmt(r.total)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Barras verticales: gastos por día del período ───────────────────────────
function BarrasGastosPorDia({ data }: { data: GastoDia[] }) {
  const maxTotal = Math.max(...data.map(d => d.total), 0);
  if (data.length === 0 || maxTotal === 0) {
    return <div className={styles.chartEmpty}>Sin gastos en el período seleccionado</div>;
  }

  const W = 780, H = 200, PAD = { t: 16, r: 20, b: 36, l: 58 };
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;

  const paso = Math.max(1, Math.ceil(maxTotal / 4));
  const yMax = paso * 4;
  const toY = (v: number) => PAD.t + innerH - (v / yMax) * innerH;

  // Cada día ocupa una banda; la barra se centra dentro de su banda.
  const bandaW = innerW / data.length;
  const barraW = Math.min(Math.max(bandaW * 0.62, 2), 34);

  const yTicks = [0, 1, 2, 3, 4].map(n => ({ v: n * paso, y: toY(n * paso) }));
  const { paso: pasoEtiquetas, etiqueta: etiquetaEje } = ejeXFechas(data);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} preserveAspectRatio="none">
      <defs>
        <linearGradient id="gastosGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f39c12" />
          <stop offset="100%" stopColor="#e74c3c" />
        </linearGradient>
      </defs>

      {/* Rejilla Y */}
      {yTicks.map(({ v, y }) => (
        <g key={v}>
          <line x1={PAD.l} y1={y} x2={W - PAD.r} y2={y} stroke="var(--border)" strokeWidth="1" />
          <text x={PAD.l - 8} y={y + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)">{fmtCompacto(v)}</text>
        </g>
      ))}

      {/* Barras + etiquetas de fecha espaciadas */}
      {data.map((d, i) => {
        const xBanda = PAD.l + i * bandaW;
        const yBarra = toY(d.total);
        return (
          <g key={d.fecha}>
            {d.total > 0 && (
              <rect
                x={xBanda + (bandaW - barraW) / 2}
                y={yBarra}
                width={barraW}
                height={PAD.t + innerH - yBarra}
                rx="2"
                fill="url(#gastosGrad)"
              >
                <title>{`${aFechaLegible(d.fecha)} — ${fmt(d.total)}`}</title>
              </rect>
            )}
            {i % pasoEtiquetas === 0 && (
              <text x={xBanda + bandaW / 2} y={PAD.t + innerH + 16} textAnchor="middle" fontSize="10" fill="var(--text-muted)">
                {etiquetaEje(d.fecha)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ─── Gráfica de dona: distribución de estados de cita ────────────────────────
function DonaEstadosCita({ data }: { data: EstadoCita[] }) {
  const total = data.reduce((acc, e) => acc + e.total, 0);
  if (total === 0) return <div className={styles.chartEmpty}>Sin citas en el período</div>;

  const R = 70, GROSOR = 28;
  const C = 2 * Math.PI * R;

  // Segmentos acumulados sobre la circunferencia (técnica stroke-dasharray).
  let acumulado = 0;
  const segmentos = data
    .filter(e => e.total > 0)
    .map(e => {
      const fraccion = e.total / total;
      const segmento = { ...e, fraccion, offset: acumulado };
      acumulado += fraccion;
      return segmento;
    });

  return (
    <div className={styles.donutWrap}>
      <svg viewBox="0 0 200 200" className={styles.donutSvg}>
        <circle cx="100" cy="100" r={R} fill="none" stroke="var(--surface-2)" strokeWidth={GROSOR} />
        {segmentos.map(s => (
          <circle
            key={s.IdEstadoCita}
            cx="100" cy="100" r={R} fill="none"
            stroke={COLORES_ESTADO[s.IdEstadoCita] ?? 'var(--gold)'}
            strokeWidth={GROSOR}
            strokeDasharray={`${s.fraccion * C} ${C}`}
            strokeDashoffset={-s.offset * C}
            transform="rotate(-90 100 100)"
          >
            <title>{`${s.EstadoCita}: ${s.total} (${Math.round(s.fraccion * 100)}%)`}</title>
          </circle>
        ))}
        <text x="100" y="96" textAnchor="middle" fontSize="30" fontWeight="800" fill="var(--text)">{total}</text>
        <text x="100" y="116" textAnchor="middle" fontSize="11" fill="var(--text-muted)">citas</text>
      </svg>

      <div className={styles.donutLegend}>
        {data.map(e => (
          <div key={e.IdEstadoCita} className={styles.legendRow}>
            <span className={styles.legendDot} style={{ background: COLORES_ESTADO[e.IdEstadoCita] ?? 'var(--gold)' }} />
            <span className={styles.legendLabel}>{e.EstadoCita}</span>
            <span className={styles.legendValue}>{e.total}</span>
            <span className={styles.legendPct}>{Math.round((e.total / total) * 100)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Barras horizontales: ingresos por servicio ──────────────────────────────
function BarrasIngresosServicio({ data }: { data: IngresoServicio[] }) {
  if (data.length === 0) return <div className={styles.chartEmpty}>Sin ingresos registrados en el período</div>;
  const max = Math.max(...data.map(d => d.total), 1);

  return (
    <div className={styles.barList}>
      {data.map((item, i) => (
        <div key={item.Servicio} className={styles.barRow}>
          <div className={styles.barLabel} title={item.Servicio}>{item.Servicio}</div>
          <div className={styles.barTrack}>
            <div
              className={styles.barFill}
              style={{ width: `${(item.total / max) * 100}%`, background: COLORES_BARRAS[i % COLORES_BARRAS.length] }}
            />
          </div>
          <div className={styles.barValue}>{fmt(item.total)}</div>
        </div>
      ))}
    </div>
  );
}

// ─── Tabla: top 5 próximos refuerzos ─────────────────────────────────────────
function badgeRefuerzo(diasFaltantes: number): { clase: string; texto: string } {
  if (diasFaltantes < 0) return { clase: styles.badgeRojo, texto: 'Vencido' };
  if (diasFaltantes <= DIAS_BADGE_ROJO) return { clase: styles.badgeRojo, texto: 'Urgente' };
  if (diasFaltantes <= DIAS_BADGE_AMBAR) return { clase: styles.badgeAmbar, texto: 'Próximo' };
  return { clase: styles.badgeVerde, texto: 'A tiempo' };
}

function textoDias(diasFaltantes: number): string {
  if (diasFaltantes < 0) return `Hace ${Math.abs(diasFaltantes)} día${Math.abs(diasFaltantes) === 1 ? '' : 's'}`;
  if (diasFaltantes === 0) return 'Hoy';
  return `${diasFaltantes} día${diasFaltantes === 1 ? '' : 's'}`;
}

function TablaRefuerzos({ data, loading }: { data: Refuerzo[]; loading: boolean }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Mascota</th>
            <th>Dueño</th>
            <th>Fecha</th>
            <th>Días faltantes</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr><td colSpan={5} className={styles.tablaVacia}>Cargando...</td></tr>
          ) : data.length === 0 ? (
            <tr><td colSpan={5} className={styles.tablaVacia}>Sin refuerzos próximos registrados</td></tr>
          ) : (
            data.map((r, i) => {
              const badge = badgeRefuerzo(r.diasFaltantes);
              return (
                <tr key={`${r.IdMascota}-${r.ProximoRefuerzo}-${i}`}>
                  <td className={styles.celdaMascota}>
                    <PawPrint size={14} color="var(--gold)" /> {r.NombreMascota}
                  </td>
                  <td>{r.NombreCliente}</td>
                  <td>{fmtFecha(r.ProximoRefuerzo)}</td>
                  <td>{textoDias(r.diasFaltantes)}</td>
                  <td><span className={`${styles.badge} ${badge.clase}`}>{badge.texto}</span></td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

// ─── Página principal ────────────────────────────────────────────────────────
export default function DashboardPage() {
  const [rango, setRango] = useState<RangoFechas>(() => rangoDePreset('mes'));
  const [presetActivo, setPresetActivo] = useState<Preset | null>('mes');
  const [datos, setDatos] = useState<DatosDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDatos = useCallback(async (desde: string, hasta: string, signal: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/dashboard/stats?desde=${desde}&hasta=${hasta}`, { signal });
      if (!res.ok) {
        const cuerpo = await res.json().catch(() => null);
        throw new Error(cuerpo?.message ?? 'Error al cargar las estadísticas');
      }
      setDatos(await res.json());
    } catch (e: unknown) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      setError(e instanceof Error ? e.message : 'Error inesperado al cargar el dashboard');
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  // El rango puede quedar temporalmente incompleto o invertido mientras se edita.
  const rangoCompleto = rango.desde !== '' && rango.hasta !== '';
  const rangoInvalido = rangoCompleto && rango.desde > rango.hasta;

  useEffect(() => {
    // Validación en cliente: no se consulta con rango incompleto o invertido.
    if (!rangoCompleto || rangoInvalido) return;
    const controller = new AbortController();
    fetchDatos(rango.desde, rango.hasta, controller.signal);
    return () => controller.abort();
  }, [rango, rangoCompleto, rangoInvalido, fetchDatos]);

  /** Aplica un preset: fija ambas fechas y resalta el chip correspondiente. */
  const aplicarPreset = (preset: Preset) => {
    setPresetActivo(preset);
    setRango(rangoDePreset(preset));
  };

  /** Edición manual de una fecha: se sale del preset (modo personalizado). */
  const cambiarFecha = (campo: keyof RangoFechas, valor: string) => {
    setPresetActivo(null);
    setRango(previo => ({ ...previo, [campo]: valor }));
  };

  const kpis = datos?.kpis ?? KPIS_VACIOS;
  const etiquetaPeriodo = !rangoCompleto
    ? 'rango incompleto'
    : rango.desde === rango.hasta
      ? aFechaLegible(rango.desde)
      : `${aFechaLegible(rango.desde)} – ${aFechaLegible(rango.hasta)}`;
  const hayPendientes = !loading && kpis.pendientesPago > 0;
  const hayGastos = !loading && kpis.gastosPeriodo > 0;
  const balanceNegativo = !loading && kpis.balancePeriodo < 0;

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <Stethoscope size={32} color="var(--gold)" />
          <div>
            <h1>Dashboard Ejecutivo</h1>
            <p className={styles.subtitle}>Resumen de la clínica — {etiquetaPeriodo}</p>
          </div>
        </div>

        <div className={styles.filterRow}>
          <CalendarSearch size={16} color="var(--gold)" />

          <div className={styles.chipGroup} role="group" aria-label="Presets de período">
            {PRESETS.map(({ id, etiqueta }) => (
              <button
                key={id}
                type="button"
                className={`${styles.chip} ${presetActivo === id ? styles.chipActivo : ''}`}
                onClick={() => aplicarPreset(id)}
              >
                {etiqueta}
              </button>
            ))}
          </div>

          <div className={styles.dateDivider} />

          <label className={styles.filterLabel} htmlFor="filtroDesde">Desde</label>
          <input
            id="filtroDesde"
            type="date"
            className={styles.dateInput}
            value={rango.desde}
            onChange={e => cambiarFecha('desde', e.target.value)}
          />

          <label className={styles.filterLabel} htmlFor="filtroHasta">Hasta</label>
          <input
            id="filtroHasta"
            type="date"
            className={styles.dateInput}
            value={rango.hasta}
            onChange={e => cambiarFecha('hasta', e.target.value)}
          />

          <span className={styles.rangoResuelto}>{etiquetaPeriodo}</span>
        </div>
      </header>

      {rangoInvalido && (
        <div className={styles.errorMsg}>
          La fecha «Desde» debe ser menor o igual que la fecha «Hasta».
        </div>
      )}
      {error && <div className={styles.errorMsg}>{error}</div>}

      {/* Banda de alertas del día */}
      <div className={styles.alertGrid}>
        <div className={`${styles.alertCard} glass`}>
          <CalendarClock size={18} color="#3498db" />
          <span className={styles.alertLabel}>Citas de hoy</span>
          <span className={styles.alertValue}>{loading ? '—' : kpis.citasHoy}</span>
        </div>
        <div className={`${styles.alertCard} glass ${hayPendientes ? styles.alertActiva : ''}`}>
          <AlertTriangle size={18} color={hayPendientes ? '#f39c12' : 'var(--text-muted)'} />
          <span className={styles.alertLabel}>Pendientes de pago</span>
          <span className={styles.alertValue}>{loading ? '—' : fmt(kpis.pendientesPago)}</span>
        </div>
        <div className={`${styles.alertCard} glass ${!loading && kpis.proximosRefuerzos > 0 ? styles.alertActiva : ''}`}>
          <Syringe size={18} color={!loading && kpis.proximosRefuerzos > 0 ? '#f39c12' : 'var(--text-muted)'} />
          <span className={styles.alertLabel}>Refuerzos próximos (30 días)</span>
          <span className={styles.alertValue}>{loading ? '—' : kpis.proximosRefuerzos}</span>
        </div>
      </div>

      {/* Tarjetas KPI */}
      <div className={styles.kpiGrid}>
        <div className={`${styles.kpiCard} glass`}>
          <div className={styles.kpiIcon} style={{ background: 'rgba(52,152,219,0.12)', color: '#3498db' }}>
            <Users size={22} />
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiLabel}>Total Clientes</span>
            <span className={styles.kpiValue}>{loading ? '—' : kpis.totalClientes}</span>
            <span className={styles.kpiSub}>clientes activos</span>
          </div>
        </div>

        <div className={`${styles.kpiCard} glass`}>
          <div className={styles.kpiIcon} style={{ background: 'rgba(42,157,143,0.12)', color: '#2a9d8f' }}>
            <PawPrint size={22} />
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiLabel}>Total Mascotas</span>
            <span className={styles.kpiValue}>{loading ? '—' : kpis.totalMascotas}</span>
            <span className={styles.kpiSub}>mascotas activas</span>
          </div>
        </div>

        <div className={`${styles.kpiCard} glass ${styles.kpiMain}`}>
          <div className={styles.kpiIcon} style={{ background: 'rgba(42,157,143,0.15)', color: 'var(--gold)' }}>
            <TrendingUp size={22} />
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiLabel}>Ingresos del período</span>
            <span className={styles.kpiValue}>{loading ? '—' : fmt(kpis.ingresosPeriodo)}</span>
            <span className={styles.kpiSub}>Ventas POS + citas pagadas</span>
          </div>
        </div>

        <div className={`${styles.kpiCard} glass ${hayGastos ? styles.kpiGasto : ''}`}>
          <div className={styles.kpiIcon} style={{ background: 'rgba(231,76,60,0.12)', color: '#e74c3c' }}>
            <Receipt size={22} />
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiLabel}>Gastos del período</span>
            <span className={styles.kpiValue}>{loading ? '—' : fmt(kpis.gastosPeriodo)}</span>
            <span className={styles.kpiSub}>gastos registrados</span>
          </div>
        </div>

        <div className={`${styles.kpiCard} glass ${balanceNegativo ? styles.kpiBalanceNegativo : styles.kpiBalancePositivo}`}>
          <div
            className={styles.kpiIcon}
            style={balanceNegativo
              ? { background: 'rgba(231,76,60,0.12)', color: '#e74c3c' }
              : { background: 'rgba(46,204,113,0.12)', color: '#2ecc71' }}
          >
            <Wallet size={22} />
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiLabel}>Balance del período</span>
            <span className={styles.kpiValue}>{loading ? '—' : fmt(kpis.balancePeriodo)}</span>
            <span className={styles.kpiSub}>ingresos − gastos</span>
          </div>
        </div>

        <div className={`${styles.kpiCard} glass ${hayPendientes ? styles.kpiAlerta : ''}`}>
          <div className={styles.kpiIcon} style={{ background: 'rgba(243,156,18,0.12)', color: '#f39c12' }}>
            <Banknote size={22} />
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiLabel}>Pendientes de pago</span>
            <span className={styles.kpiValue}>{loading ? '—' : fmt(kpis.pendientesPago)}</span>
            <span className={styles.kpiSub}>pendientes y parciales</span>
          </div>
        </div>

        <div className={`${styles.kpiCard} glass`}>
          <div className={styles.kpiIcon} style={{ background: 'rgba(46,204,113,0.12)', color: '#2ecc71' }}>
            <Syringe size={22} />
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiLabel}>Próximos refuerzos</span>
            <span className={styles.kpiValue}>{loading ? '—' : kpis.proximosRefuerzos}</span>
            <span className={styles.kpiSub}>en los próximos 30 días</span>
          </div>
        </div>
      </div>

      {/* Fila principal de ventas: línea diaria + treemap por categoría */}
      <div className={styles.chartsRow}>
        <div className={`${styles.chartCard} glass`}>
          <div className={styles.chartHeader}>
            <div>
              <h3 className={styles.chartTitle}>Ventas por día</h3>
              <p className={styles.chartSub}>Ventas POS no canceladas · {etiquetaPeriodo}</p>
            </div>
          </div>
          <div className={styles.chartBody}>
            {loading
              ? <div className={styles.chartEmpty}>Cargando...</div>
              : <LineaVentasPorDia data={datos?.ventasPorDia ?? []} />}
          </div>
        </div>

        <div className={`${styles.chartCard} glass`}>
          <div className={styles.chartHeader}>
            <div>
              <h3 className={styles.chartTitle}>Ventas por categoría</h3>
              <p className={styles.chartSub}>Distribución del monto vendido · {etiquetaPeriodo}</p>
            </div>
          </div>
          <div className={styles.chartBody}>
            {loading
              ? <div className={styles.chartEmpty}>Cargando...</div>
              : <TreemapVentasCategoria data={datos?.ventasPorCategoria ?? []} />}
          </div>
        </div>
      </div>

      {/* Segunda fila: gastos diarios + ingresos por servicio */}
      <div className={styles.chartsRow2}>
        <div className={`${styles.chartCard} glass`}>
          <div className={styles.chartHeader}>
            <div>
              <h3 className={styles.chartTitle}>Gastos por día</h3>
              <p className={styles.chartSub}>Gastos activos · {etiquetaPeriodo}</p>
            </div>
          </div>
          <div className={styles.chartBody}>
            {loading
              ? <div className={styles.chartEmpty}>Cargando...</div>
              : <BarrasGastosPorDia data={datos?.gastosPorDia ?? []} />}
          </div>
        </div>

        <div className={`${styles.chartCard} glass`}>
          <div className={styles.chartHeader}>
            <div>
              <h3 className={styles.chartTitle}>Ingresos por servicio</h3>
              <p className={styles.chartSub}>Top 10 · ventas POS y citas pagadas · {etiquetaPeriodo}</p>
            </div>
          </div>
          <div className={styles.chartBody}>
            {loading
              ? <div className={styles.chartEmpty}>Cargando...</div>
              : <BarrasIngresosServicio data={datos?.ingresosPorServicio ?? []} />}
          </div>
        </div>
      </div>

      {/* ─── Sección: Citas ─── */}
      <section className={styles.seccionCitas} aria-label="Citas del período">
        <div className={styles.seccionHeader}>
          <CalendarDays size={20} color="var(--gold)" />
          <h2 className={styles.seccionTitulo}>Citas</h2>
        </div>

        <div className={styles.kpiCitasWrap}>
          <div className={`${styles.kpiCard} glass`}>
            <div className={styles.kpiIcon} style={{ background: 'rgba(167,139,250,0.12)', color: '#a78bfa' }}>
              <CalendarDays size={22} />
            </div>
            <div className={styles.kpiInfo}>
              <span className={styles.kpiLabel}>Citas del período</span>
              <span className={styles.kpiValue}>{loading ? '—' : kpis.citasPeriodo}</span>
              <span className={styles.kpiSub}>{etiquetaPeriodo}</span>
            </div>
          </div>
        </div>

        <div className={styles.chartsRow}>
          <div className={`${styles.chartCard} glass`}>
            <div className={styles.chartHeader}>
              <div>
                <h3 className={styles.chartTitle}>Citas por día del período</h3>
                <p className={styles.chartSub}>Citas activas · {etiquetaPeriodo}</p>
              </div>
            </div>
            <div className={styles.chartBody}>
              {loading
                ? <div className={styles.chartEmpty}>Cargando...</div>
                : <LineaCitasPorDia data={datos?.citasPorDia ?? []} />}
            </div>
          </div>

          <div className={`${styles.chartCard} glass`}>
            <div className={styles.chartHeader}>
              <div>
                <h3 className={styles.chartTitle}>Estados de cita</h3>
                <p className={styles.chartSub}>Distribución · {etiquetaPeriodo}</p>
              </div>
            </div>
            <div className={styles.chartBody}>
              {loading
                ? <div className={styles.chartEmpty}>Cargando...</div>
                : <DonaEstadosCita data={datos?.estadosCita ?? []} />}
            </div>
          </div>
        </div>

        <div className={`${styles.chartCard} glass`}>
          <div className={styles.chartHeader}>
            <div>
              <h3 className={styles.chartTitle}>Top 5 próximos refuerzos</h3>
              <p className={styles.chartSub}>Vacunas y desparasitaciones por aplicar</p>
            </div>
          </div>
          <div className={styles.chartBody}>
            <TablaRefuerzos data={datos?.topRefuerzos ?? []} loading={loading} />
          </div>
        </div>
      </section>
    </div>
  );
}
