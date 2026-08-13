'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Users, PawPrint, CalendarDays, TrendingUp, AlertTriangle,
  Syringe, Stethoscope, CalendarClock, Banknote, CalendarSearch,
  Receipt, Wallet, type LucideIcon,
} from 'lucide-react';
import type { TipoDetalle } from '@/lib/dashboard-detalle';
import styles from './dashboard.module.css';
import {
  BarrasGastosPorDia, BarrasIngresosServicio, DonaEstadosCita,
  LineaCitasPorDia, LineaVentasPorDia, TablaRefuerzos, TreemapVentasCategoria,
} from './graficas';
import { TarjetaAlerta, TarjetaGrafica, TarjetaKpi } from './tarjetas';
import ModalDetalle, { type DetalleAbierto } from './ModalDetalle';
import { KPIS_VACIOS, type DatosDashboard, type Preset, type RangoFechas } from './tipos';
import { aFechaLocal, etiquetaDeRango, fmt } from './utiles';

// ─── Constantes ──────────────────────────────────────────────────────────────
const PRESETS: { id: Preset; etiqueta: string }[] = [
  { id: 'dia', etiqueta: 'Día' },
  { id: 'semana', etiqueta: 'Semana' },
  { id: 'mes', etiqueta: 'Mes' },
];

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

/** Configuración de una tarjeta KPI, incluido el detalle que abre al pulsarla. */
interface ConfigKpi {
  tipo: TipoDetalle;
  Icono: LucideIcon;
  color: string;
  fondo: string;
  etiqueta: string;
  valor: string;
  sub: string;
  detalle: string;
  variante?: string;
}

// ─── Página principal ────────────────────────────────────────────────────────
export default function DashboardPage() {
  const [rango, setRango] = useState<RangoFechas>(() => rangoDePreset('mes'));
  const [presetActivo, setPresetActivo] = useState<Preset | null>('mes');
  const [datos, setDatos] = useState<DatosDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detalle, setDetalle] = useState<DetalleAbierto | null>(null);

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

  const abrirDetalle = useCallback((tipo: TipoDetalle, titulo: string, subtitulo: string) => {
    setDetalle({ tipo, titulo, subtitulo });
  }, []);

  const cerrarDetalle = useCallback(() => setDetalle(null), []);

  const kpis = datos?.kpis ?? KPIS_VACIOS;
  const etiquetaPeriodo = etiquetaDeRango(rango);
  const hayPendientes = !loading && kpis.pendientesPago > 0;
  const hayGastos = !loading && kpis.gastosPeriodo > 0;
  const hayRefuerzos = !loading && kpis.proximosRefuerzos > 0;
  const balanceNegativo = !loading && kpis.balancePeriodo < 0;

  // Con la carga en curso los valores se muestran con guion largo.
  const conteo = (valor: number) => (loading ? '—' : String(valor));
  const monto = (valor: number) => (loading ? '—' : fmt(valor));

  const tarjetasKpi: ConfigKpi[] = [
    {
      tipo: 'clientes', Icono: Users, color: '#3498db', fondo: 'rgba(52,152,219,0.12)',
      etiqueta: 'Total Clientes', valor: conteo(kpis.totalClientes), sub: 'clientes activos',
      detalle: 'Padrón completo de clientes activos · no depende del período',
    },
    {
      tipo: 'mascotas', Icono: PawPrint, color: '#2a9d8f', fondo: 'rgba(42,157,143,0.12)',
      etiqueta: 'Total Mascotas', valor: conteo(kpis.totalMascotas), sub: 'mascotas activas',
      detalle: 'Padrón completo de mascotas activas · no depende del período',
    },
    {
      tipo: 'ingresos', Icono: TrendingUp, color: 'var(--gold)', fondo: 'rgba(42,157,143,0.15)',
      etiqueta: 'Ingresos del período', valor: monto(kpis.ingresosPeriodo), sub: 'Ventas POS + citas pagadas',
      detalle: `Ventas POS y citas pagadas · ${etiquetaPeriodo}`, variante: styles.kpiMain,
    },
    {
      tipo: 'gastos', Icono: Receipt, color: '#e74c3c', fondo: 'rgba(231,76,60,0.12)',
      etiqueta: 'Gastos del período', valor: monto(kpis.gastosPeriodo), sub: 'gastos registrados',
      detalle: `Gastos activos registrados · ${etiquetaPeriodo}`,
      variante: hayGastos ? styles.kpiGasto : '',
    },
    {
      tipo: 'balance', Icono: Wallet,
      color: balanceNegativo ? '#e74c3c' : '#2ecc71',
      fondo: balanceNegativo ? 'rgba(231,76,60,0.12)' : 'rgba(46,204,113,0.12)',
      etiqueta: 'Balance del período', valor: monto(kpis.balancePeriodo), sub: 'ingresos − gastos',
      detalle: `Ingresos y gastos día por día · ${etiquetaPeriodo}`,
      variante: balanceNegativo ? styles.kpiBalanceNegativo : styles.kpiBalancePositivo,
    },
    {
      tipo: 'pendientes', Icono: Banknote, color: '#f39c12', fondo: 'rgba(243,156,18,0.12)',
      etiqueta: 'Pendientes de pago', valor: monto(kpis.pendientesPago), sub: 'pendientes y parciales',
      detalle: `Citas pendientes y parciales · ${etiquetaPeriodo}`,
      variante: hayPendientes ? styles.kpiAlerta : '',
    },
    {
      tipo: 'refuerzos', Icono: Syringe, color: '#2ecc71', fondo: 'rgba(46,204,113,0.12)',
      etiqueta: 'Próximos refuerzos', valor: conteo(kpis.proximosRefuerzos), sub: 'en los próximos 30 días',
      detalle: 'Refuerzos por aplicar en los próximos 30 días · no depende del período',
    },
  ];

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
        <TarjetaAlerta
          Icono={CalendarClock}
          color="#3498db"
          etiqueta="Citas de hoy"
          valor={conteo(kpis.citasHoy)}
          activa={false}
          onDetalle={() => abrirDetalle('citasHoy', 'Citas de hoy', 'Citas activas programadas para el día de hoy')}
        />
        <TarjetaAlerta
          Icono={AlertTriangle}
          color={hayPendientes ? '#f39c12' : 'var(--text-muted)'}
          etiqueta="Pendientes de pago"
          valor={monto(kpis.pendientesPago)}
          activa={hayPendientes}
          onDetalle={() => abrirDetalle('pendientes', 'Pendientes de pago', `Citas pendientes y parciales · ${etiquetaPeriodo}`)}
        />
        <TarjetaAlerta
          Icono={Syringe}
          color={hayRefuerzos ? '#f39c12' : 'var(--text-muted)'}
          etiqueta="Refuerzos próximos (30 días)"
          valor={conteo(kpis.proximosRefuerzos)}
          activa={hayRefuerzos}
          onDetalle={() => abrirDetalle('refuerzos', 'Refuerzos próximos', 'Refuerzos por aplicar en los próximos 30 días')}
        />
      </div>

      {/* Tarjetas KPI */}
      <div className={styles.kpiGrid}>
        {tarjetasKpi.map(tarjeta => (
          <TarjetaKpi
            key={tarjeta.tipo}
            Icono={tarjeta.Icono}
            color={tarjeta.color}
            fondo={tarjeta.fondo}
            etiqueta={tarjeta.etiqueta}
            valor={tarjeta.valor}
            sub={tarjeta.sub}
            variante={tarjeta.variante}
            onDetalle={() => abrirDetalle(tarjeta.tipo, tarjeta.etiqueta, tarjeta.detalle)}
          />
        ))}
      </div>

      {/* Fila principal de ventas: línea diaria + treemap por categoría */}
      <div className={styles.chartsRow}>
        <TarjetaGrafica
          titulo="Ventas por día"
          sub={`Ventas POS no canceladas · ${etiquetaPeriodo}`}
        >
          {loading
            ? <div className={styles.chartEmpty}>Cargando...</div>
            : <LineaVentasPorDia data={datos?.ventasPorDia ?? []} />}
        </TarjetaGrafica>

        <TarjetaGrafica
          titulo="Ventas por categoría"
          sub={`Distribución del monto vendido · ${etiquetaPeriodo}`}
          onDetalle={() => abrirDetalle('ventasCategoria', 'Ventas por categoría', `Monto vendido por categoría · ${etiquetaPeriodo}`)}
        >
          {loading
            ? <div className={styles.chartEmpty}>Cargando...</div>
            : <TreemapVentasCategoria data={datos?.ventasPorCategoria ?? []} />}
        </TarjetaGrafica>
      </div>

      {/* Segunda fila: gastos diarios + ingresos por servicio */}
      <div className={styles.chartsRow2}>
        <TarjetaGrafica
          titulo="Gastos por día"
          sub={`Gastos activos · ${etiquetaPeriodo}`}
          onDetalle={() => abrirDetalle('gastosDia', 'Gastos por día', `Gasto acumulado de cada día · ${etiquetaPeriodo}`)}
        >
          {loading
            ? <div className={styles.chartEmpty}>Cargando...</div>
            : <BarrasGastosPorDia data={datos?.gastosPorDia ?? []} />}
        </TarjetaGrafica>

        <TarjetaGrafica
          titulo="Ingresos por servicio"
          sub={`Top 10 · ventas POS y citas pagadas · ${etiquetaPeriodo}`}
          onDetalle={() => abrirDetalle('ingresosServicio', 'Ingresos por servicio', `Todos los servicios cobrados · ${etiquetaPeriodo}`)}
        >
          {loading
            ? <div className={styles.chartEmpty}>Cargando...</div>
            : <BarrasIngresosServicio data={datos?.ingresosPorServicio ?? []} />}
        </TarjetaGrafica>
      </div>

      {/* ─── Sección: Citas ─── */}
      <section className={styles.seccionCitas} aria-label="Citas del período">
        <div className={styles.seccionHeader}>
          <CalendarDays size={20} color="var(--gold)" />
          <h2 className={styles.seccionTitulo}>Citas</h2>
        </div>

        <div className={styles.kpiCitasWrap}>
          <TarjetaKpi
            Icono={CalendarDays}
            color="#a78bfa"
            fondo="rgba(167,139,250,0.12)"
            etiqueta="Citas del período"
            valor={conteo(kpis.citasPeriodo)}
            sub={etiquetaPeriodo}
            onDetalle={() => abrirDetalle('citas', 'Citas del período', `Citas activas · ${etiquetaPeriodo}`)}
          />
        </div>

        <div className={styles.chartsRow}>
          <TarjetaGrafica
            titulo="Citas por día del período"
            sub={`Citas activas · ${etiquetaPeriodo}`}
          >
            {loading
              ? <div className={styles.chartEmpty}>Cargando...</div>
              : <LineaCitasPorDia data={datos?.citasPorDia ?? []} />}
          </TarjetaGrafica>

          <TarjetaGrafica
            titulo="Estados de cita"
            sub={`Distribución · ${etiquetaPeriodo}`}
            onDetalle={() => abrirDetalle('estadosCita', 'Estados de cita', `Distribución de estados · ${etiquetaPeriodo}`)}
          >
            {loading
              ? <div className={styles.chartEmpty}>Cargando...</div>
              : <DonaEstadosCita data={datos?.estadosCita ?? []} />}
          </TarjetaGrafica>
        </div>

        <TarjetaGrafica
          titulo="Top 5 próximos refuerzos"
          sub="Vacunas y desparasitaciones por aplicar"
        >
          <TablaRefuerzos data={datos?.topRefuerzos ?? []} loading={loading} />
        </TarjetaGrafica>
      </section>

      {detalle && (
        <ModalDetalle detalle={detalle} rango={rango} onCerrar={cerrarDetalle} />
      )}
    </div>
  );
}
