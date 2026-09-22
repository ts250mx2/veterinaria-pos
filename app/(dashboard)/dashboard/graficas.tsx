'use client';

import { PawPrint } from 'lucide-react';
import styles from './dashboard.module.css';
import { aFechaLegible, ejeXFechas, fmt, fmtCompacto, fmtFecha } from './utiles';
import type {
  CitaDia, EstadoCita, GastoDia, IngresoServicio, Refuerzo, VentaCategoria, VentaDia,
} from './tipos';

/** Gráficas SVG del dashboard: todas se dibujan a mano, sin librerías. */

// Colores fijos por estado de cita (catálogo tblEstadosCita).
const COLORES_ESTADO: Record<number, string> = {
  1: '#3498db', // Programada — azul
  2: '#00aebe', // Confirmada — teal
  3: '#2ecc71', // Completada — verde
  4: '#e74c3c', // Cancelada — rojo
  5: '#f39c12', // Reprogramada — ámbar
};

const COLORES_BARRAS = [
  'var(--gold)', '#00aebe', '#3498db', '#2ecc71', '#f39c12',
  '#a78bfa', '#fb923c', '#60a5fa', '#f472b6', '#34d399',
];

// Paleta del treemap de ventas por categoría (teal y variaciones del tema).
const COLORES_TREEMAP = ['#00aebe', '#007e8d', '#58dbe1', '#8ab17d', '#e9c46a', '#f4a261', '#e76f51'];
const COLOR_SIN_CATEGORIA = '#7f8c8d';
/** Rellenos claros del treemap que necesitan texto oscuro para contraste. */
const RELLENOS_CLAROS = new Set(['#58dbe1', '#8ab17d', '#e9c46a', '#f4a261']);

// Lienzo del treemap y umbrales para dibujar la etiqueta dentro del rectángulo.
const TREEMAP_W = 600;
const TREEMAP_H = 280;
const MIN_ANCHO_ETIQUETA = 84;
const MIN_ALTO_ETIQUETA = 40;
const ANCHO_APROX_CARACTER = 7.5;

// Umbrales del badge de refuerzos (en días faltantes).
const DIAS_BADGE_ROJO = 7;
const DIAS_BADGE_AMBAR = 15;

// ─── Gráfica de línea: citas por día del período ─────────────────────────────
export function LineaCitasPorDia({ data }: { data: CitaDia[] }) {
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
export function LineaVentasPorDia({ data }: { data: VentaDia[] }) {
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
          <stop offset="0%" stopColor="#00aebe" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#00aebe" stopOpacity="0.02" />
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
      <polyline points={points} fill="none" stroke="#00aebe" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

      {/* Puntos + etiquetas de fecha espaciadas para no saturar */}
      {data.map((d, i) => (
        <g key={d.fecha}>
          <circle cx={toX(i)} cy={toY(d.total)} r="3.5" fill="#00aebe" stroke="var(--surface)" strokeWidth="2">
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

export function TreemapVentasCategoria({ data }: { data: VentaCategoria[] }) {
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
export function BarrasGastosPorDia({ data }: { data: GastoDia[] }) {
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
export function DonaEstadosCita({ data }: { data: EstadoCita[] }) {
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
export function BarrasIngresosServicio({ data }: { data: IngresoServicio[] }) {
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

export function TablaRefuerzos({ data, loading }: { data: Refuerzo[]; loading: boolean }) {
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
