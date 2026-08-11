'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeftRight, ArrowUpRight, ArrowDownRight, Wallet, ShoppingBag, Search,
  Calendar as CalendarIcon, CalendarSearch, TrendingUp, TrendingDown, Scale,
  Plus, Pencil, Trash2, X, Receipt, Banknote, CreditCard, Landmark, PawPrint, Save,
} from 'lucide-react';
import styles from './movimientos.module.css';

// ─── Tipos ───────────────────────────────────────────────────────────────────
type TipoMovimiento = 'apertura' | 'venta' | 'gasto' | 'entrada' | 'salida';

interface Movimiento {
  Id: string;
  IdApertura: number | null;
  Tipo: TipoMovimiento;
  Concepto: string;
  Monto: number | string;
  Fecha: string;
  /** IdVenta (tipo venta) o IdGasto (tipo gasto); null en el resto. */
  Referencia: number | null;
  Observaciones: string | null;
}

interface Totales {
  totalVentas: number;
  totalGastos: number;
  balance: number;
}

interface VentaEncabezado {
  IdVenta: number;
  IdApertura: number | null;
  Folio: string | null;
  Total: number | string;
  FechaVenta: string;
  Efectivo: number | string | null;
  Tarjeta: number | string | null;
  Transferencia: number | string | null;
  Cliente: string | null;
  NombreCliente: string | null;
  NombreMascota: string | null;
}

interface PartidaVenta {
  IdDetalleVenta: number;
  Producto: string;
  Cantidad: number | string;
  Precio: number | string;
  EsExtra: number;
}

interface DetalleTicket {
  venta: VentaEncabezado;
  details: PartidaVenta[];
}

interface FormGasto {
  concepto: string;
  monto: string;
  fecha: string;
  observaciones: string;
}

// ─── Constantes ──────────────────────────────────────────────────────────────
type Preset = 'dia' | 'semana' | 'mes';

interface RangoFechas { desde: string; hasta: string; }

const PRESETS: { id: Preset; etiqueta: string }[] = [
  { id: 'dia', etiqueta: 'Día' },
  { id: 'semana', etiqueta: 'Semana' },
  { id: 'mes', etiqueta: 'Mes' },
];

const TIPOS: Record<TipoMovimiento, { etiqueta: string; clase: string }> = {
  apertura: { etiqueta: 'Apertura', clase: 'badgeApertura' },
  venta: { etiqueta: 'Venta', clase: 'badgeVenta' },
  gasto: { etiqueta: 'Gasto', clase: 'badgeGasto' },
  entrada: { etiqueta: 'Entrada', clase: 'badgeEntrada' },
  salida: { etiqueta: 'Salida', clase: 'badgeSalida' },
};

const TOTALES_VACIOS: Totales = { totalVentas: 0, totalGastos: 0, balance: 0 };

const FORM_GASTO_VACIO: FormGasto = { concepto: '', monto: '', fecha: '', observaciones: '' };

// ─── Helpers ─────────────────────────────────────────────────────────────────
const fmt = (n: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 }).format(n || 0);

/** Formatea una fecha en horario LOCAL como 'YYYY-MM-DD' (sin toISOString, que desfasa el día). */
function aFechaLocal(fecha: Date): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/** Formatea una fecha LOCAL como 'YYYY-MM-DDTHH:mm' para inputs datetime-local. */
function aFechaHoraLocal(fecha: Date): string {
  const horas = String(fecha.getHours()).padStart(2, '0');
  const minutos = String(fecha.getMinutes()).padStart(2, '0');
  return `${aFechaLocal(fecha)}T${horas}:${minutos}`;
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

function iconoTipo(tipo: TipoMovimiento) {
  switch (tipo) {
    case 'apertura': return <Wallet size={12} />;
    case 'venta': return <ShoppingBag size={12} />;
    case 'gasto': return <TrendingDown size={12} />;
    case 'entrada': return <ArrowUpRight size={12} />;
    case 'salida': return <ArrowDownRight size={12} />;
  }
}

// ─── Modal de gasto (alta y edición) ─────────────────────────────────────────
function ModalGasto({ esEdicion, form, error, guardando, onCambio, onGuardar, onCerrar }: {
  esEdicion: boolean;
  form: FormGasto;
  error: string;
  guardando: boolean;
  onCambio: (campo: keyof FormGasto, valor: string) => void;
  onGuardar: () => void;
  onCerrar: () => void;
}) {
  return (
    <div className={styles.modalOverlay} onClick={e => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className={`${styles.modal} animate-scale`}>
        <div className={styles.modalHeader}>
          <h3><TrendingDown size={18} /> {esEdicion ? 'Editar gasto' : 'Registrar gasto'}</h3>
          <button type="button" className={styles.closeBtn} onClick={onCerrar} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className={styles.modalBody}>
          {error && <div className={styles.errorMsg}>{error}</div>}

          <div className={styles.inputGroup}>
            <label htmlFor="gastoConcepto">Concepto *</label>
            <input
              id="gastoConcepto"
              type="text"
              maxLength={255}
              placeholder="Ej. Compra de material de curación"
              value={form.concepto}
              onChange={e => onCambio('concepto', e.target.value)}
            />
          </div>

          <div className={styles.inputGroup}>
            <label htmlFor="gastoMonto">Monto *</label>
            <input
              id="gastoMonto"
              type="number"
              min="0.01"
              step="0.01"
              placeholder="0.00"
              value={form.monto}
              onChange={e => onCambio('monto', e.target.value)}
            />
          </div>

          <div className={styles.inputGroup}>
            <label htmlFor="gastoFecha">Fecha y hora</label>
            <input
              id="gastoFecha"
              type="datetime-local"
              value={form.fecha}
              onChange={e => onCambio('fecha', e.target.value)}
            />
          </div>

          <div className={styles.inputGroup}>
            <label htmlFor="gastoObservaciones">Observaciones</label>
            <textarea
              id="gastoObservaciones"
              className={styles.textarea}
              maxLength={500}
              placeholder="Detalle opcional del gasto..."
              value={form.observaciones}
              onChange={e => onCambio('observaciones', e.target.value)}
            />
          </div>
        </div>

        <div className={styles.modalFooter}>
          <button type="button" className={styles.cancelBtn} onClick={onCerrar}>Cancelar</button>
          <button type="button" className={styles.saveBtn} onClick={onGuardar} disabled={guardando}>
            <Save size={16} /> {guardando ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Modal de detalle del ticket de venta ────────────────────────────────────
function ModalTicket({ cargando, error, ticket, onCerrar }: {
  cargando: boolean;
  error: string;
  ticket: DetalleTicket | null;
  onCerrar: () => void;
}) {
  const venta = ticket?.venta;
  const pagos = venta
    ? [
        { etiqueta: 'Efectivo', monto: Number(venta.Efectivo || 0), Icono: Banknote },
        { etiqueta: 'Tarjeta', monto: Number(venta.Tarjeta || 0), Icono: CreditCard },
        { etiqueta: 'Transferencia', monto: Number(venta.Transferencia || 0), Icono: Landmark },
      ].filter(p => p.monto > 0)
    : [];

  return (
    <div className={styles.modalOverlay} onClick={e => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className={`${styles.modal} ${styles.modalAncho} animate-scale`}>
        <div className={styles.modalHeader}>
          <h3>
            <Receipt size={18} />
            {venta ? `Ticket de venta ${venta.Folio || `#${venta.IdVenta}`}` : 'Ticket de venta'}
          </h3>
          <button type="button" className={styles.closeBtn} onClick={onCerrar} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className={styles.modalBody}>
          {cargando ? (
            <div className={styles.modalCargando}>Cargando ticket...</div>
          ) : error ? (
            <div className={styles.errorMsg}>{error}</div>
          ) : ticket && venta && (
            <>
              <div className={styles.ticketMeta}>
                <div className={styles.metaItem}>
                  <span className={styles.metaLabel}>Folio</span>
                  <span className={styles.metaValue}>{venta.Folio || `#${venta.IdVenta}`}</span>
                </div>
                <div className={styles.metaItem}>
                  <span className={styles.metaLabel}>Fecha</span>
                  <span className={styles.metaValue}>{new Date(venta.FechaVenta).toLocaleString('es-MX')}</span>
                </div>
                <div className={styles.metaItem}>
                  <span className={styles.metaLabel}>Caja</span>
                  <span className={styles.metaValue}>{venta.IdApertura != null ? `#${venta.IdApertura}` : '-'}</span>
                </div>
                <div className={styles.metaItem}>
                  <span className={styles.metaLabel}>Cliente</span>
                  <span className={styles.metaValue}>
                    {venta.NombreCliente || venta.Cliente || 'Público general'}
                  </span>
                </div>
                {venta.NombreMascota && (
                  <div className={styles.metaItem}>
                    <span className={styles.metaLabel}>Mascota</span>
                    <span className={styles.metaValue}><PawPrint size={12} /> {venta.NombreMascota}</span>
                  </div>
                )}
              </div>

              <div className={styles.pagoChips}>
                {pagos.length === 0
                  ? <span className={styles.pagoChip}>Sin forma de pago registrada</span>
                  : pagos.map(({ etiqueta, monto, Icono }) => (
                      <span key={etiqueta} className={styles.pagoChip}>
                        <Icono size={14} /> {etiqueta}: {fmt(monto)}
                      </span>
                    ))}
              </div>

              <div className={styles.ticketTableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th>Cantidad</th>
                      <th className={styles.alineadoDerecha}>Precio</th>
                      <th className={styles.alineadoDerecha}>Importe</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ticket.details.length === 0 ? (
                      <tr><td colSpan={4} className={styles.tablaVacia}>Sin partidas registradas</td></tr>
                    ) : ticket.details.map(p => {
                      const esExtra = Number(p.EsExtra) === 1;
                      const cantidad = Number(p.Cantidad) || 0;
                      const precio = Number(p.Precio) || 0;
                      return (
                        <tr key={p.IdDetalleVenta} className={esExtra ? styles.partidaExtra : undefined}>
                          <td>{esExtra ? '↳ ' : ''}{p.Producto}</td>
                          <td>{cantidad}</td>
                          <td className={styles.alineadoDerecha}>{fmt(precio)}</td>
                          <td className={styles.alineadoDerecha}>{fmt(cantidad * precio)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className={styles.ticketTotalRow}>
                      <td colSpan={3}>Total</td>
                      <td className={styles.alineadoDerecha}>{fmt(Number(venta.Total) || 0)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
        </div>

        <div className={styles.modalFooter}>
          <button type="button" className={styles.cancelBtn} onClick={onCerrar}>Cerrar</button>
        </div>
      </div>
    </div>
  );
}

// ─── Página principal ────────────────────────────────────────────────────────
export default function MovimientosPage() {
  // Período (mismo comportamiento que la barra del dashboard)
  const [rango, setRango] = useState<RangoFechas>(() => rangoDePreset('mes'));
  const [presetActivo, setPresetActivo] = useState<Preset | null>('mes');

  // Datos del historial
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [totales, setTotales] = useState<Totales>(TOTALES_VACIOS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [version, setVersion] = useState(0); // fuerza recarga tras crear/editar/eliminar gastos

  // Modal de gasto (alta/edición)
  const [modalGastoAbierto, setModalGastoAbierto] = useState(false);
  const [idGastoEnEdicion, setIdGastoEnEdicion] = useState<number | null>(null);
  const [formGasto, setFormGasto] = useState<FormGasto>(FORM_GASTO_VACIO);
  const [errorGasto, setErrorGasto] = useState('');
  const [guardandoGasto, setGuardandoGasto] = useState(false);

  // Modal de detalle del ticket
  const [ticketAbierto, setTicketAbierto] = useState(false);
  const [ticket, setTicket] = useState<DetalleTicket | null>(null);
  const [cargandoTicket, setCargandoTicket] = useState(false);
  const [errorTicket, setErrorTicket] = useState('');

  const fetchHistorial = useCallback(async (desde: string, hasta: string, signal: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/movements/history?desde=${desde}&hasta=${hasta}`, { signal });
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data?.rows)) {
        throw new Error(data?.message ?? 'Error al consultar el historial de movimientos');
      }
      setMovimientos(data.rows);
      setTotales(data.totales ?? TOTALES_VACIOS);
    } catch (e: unknown) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      setError(e instanceof Error ? e.message : 'Error de conexión al consultar el historial');
      setMovimientos([]);
      setTotales(TOTALES_VACIOS);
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
    fetchHistorial(rango.desde, rango.hasta, controller.signal);
    return () => controller.abort();
  }, [rango, rangoCompleto, rangoInvalido, fetchHistorial, version]);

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

  // ── Gastos ──
  const abrirNuevoGasto = () => {
    setIdGastoEnEdicion(null);
    setFormGasto({ ...FORM_GASTO_VACIO, fecha: aFechaHoraLocal(new Date()) });
    setErrorGasto('');
    setModalGastoAbierto(true);
  };

  const abrirEdicionGasto = (m: Movimiento) => {
    if (m.Referencia === null) return;
    setIdGastoEnEdicion(m.Referencia);
    setFormGasto({
      concepto: m.Concepto,
      monto: String(Math.abs(Number(m.Monto) || 0)),
      fecha: aFechaHoraLocal(new Date(m.Fecha)),
      observaciones: m.Observaciones ?? '',
    });
    setErrorGasto('');
    setModalGastoAbierto(true);
  };

  const cambiarFormGasto = (campo: keyof FormGasto, valor: string) => {
    setFormGasto(previo => ({ ...previo, [campo]: valor }));
  };

  const guardarGasto = async () => {
    const concepto = formGasto.concepto.trim();
    const monto = Number(formGasto.monto);
    if (!concepto) { setErrorGasto('El concepto es obligatorio'); return; }
    if (!Number.isFinite(monto) || monto <= 0) { setErrorGasto('El monto debe ser mayor a 0'); return; }

    setGuardandoGasto(true);
    setErrorGasto('');
    try {
      const esEdicion = idGastoEnEdicion !== null;
      const res = await fetch(esEdicion ? `/api/gastos/${idGastoEnEdicion}` : '/api/gastos', {
        method: esEdicion ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Sin IdApertura desde aquí: los gastos de caja se registran en la página de Caja.
        body: JSON.stringify({
          Concepto: concepto,
          Monto: monto,
          FechaGasto: formGasto.fecha || undefined,
          Observaciones: formGasto.observaciones.trim() || null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorGasto(data?.message || 'Error al guardar el gasto');
        return;
      }
      setModalGastoAbierto(false);
      setVersion(v => v + 1);
    } catch {
      setErrorGasto('Error de conexión al guardar el gasto');
    } finally {
      setGuardandoGasto(false);
    }
  };

  const eliminarGasto = async (m: Movimiento) => {
    if (m.Referencia === null) return;
    if (!window.confirm(`¿Eliminar el gasto "${m.Concepto}"?`)) return;
    try {
      const res = await fetch(`/api/gastos/${m.Referencia}`, { method: 'DELETE' });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.message || 'Error al eliminar el gasto');
        return;
      }
      setVersion(v => v + 1);
    } catch {
      setError('Error de conexión al eliminar el gasto');
    }
  };

  // ── Detalle del ticket ──
  const abrirDetalleVenta = async (m: Movimiento) => {
    if (m.Tipo !== 'venta' || m.Referencia === null) return;
    setTicketAbierto(true);
    setTicket(null);
    setErrorTicket('');
    setCargandoTicket(true);
    try {
      const res = await fetch(`/api/sales/${m.Referencia}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.venta) {
        setErrorTicket(data?.message || 'No se pudo cargar el detalle de la venta');
        return;
      }
      setTicket(data);
    } catch {
      setErrorTicket('Error de conexión al cargar el ticket');
    } finally {
      setCargandoTicket(false);
    }
  };

  // ── Derivados de render ──
  const filtered = movimientos.filter(m =>
    (m.Concepto || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    String(m.IdApertura ?? '').includes(searchTerm)
  );

  const etiquetaPeriodo = !rangoCompleto
    ? 'rango incompleto'
    : rango.desde === rango.hasta
      ? aFechaLegible(rango.desde)
      : `${aFechaLegible(rango.desde)} – ${aFechaLegible(rango.hasta)}`;

  const claseBalance = totales.balance < 0 ? styles.valorNegativo : styles.valorPositivo;

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <ArrowLeftRight size={32} color="var(--gold)" />
          <div>
            <h1>Historial de Movimientos</h1>
            <p className={styles.subtitle}>Aperturas, ventas y gastos — {etiquetaPeriodo}</p>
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

      {/* Tarjetas de totales del período */}
      <div className={styles.totalsGrid}>
        <div className={`${styles.totalCard} glass`}>
          <div className={`${styles.totalIcon} ${styles.iconVentas}`}><TrendingUp size={20} /></div>
          <div className={styles.totalInfo}>
            <span className={styles.totalLabel}>Ventas del período</span>
            <span className={`${styles.totalValue} ${styles.valorVentas}`}>
              {loading ? '—' : fmt(totales.totalVentas)}
            </span>
          </div>
        </div>

        <div className={`${styles.totalCard} glass`}>
          <div className={`${styles.totalIcon} ${styles.iconGastos}`}><TrendingDown size={20} /></div>
          <div className={styles.totalInfo}>
            <span className={styles.totalLabel}>Gastos del período</span>
            <span className={`${styles.totalValue} ${styles.valorGastos}`}>
              {loading ? '—' : fmt(totales.totalGastos)}
            </span>
          </div>
        </div>

        <div className={`${styles.totalCard} glass`}>
          <div className={`${styles.totalIcon} ${styles.iconBalance}`}><Scale size={20} /></div>
          <div className={styles.totalInfo}>
            <span className={styles.totalLabel}>Balance</span>
            <span className={`${styles.totalValue} ${claseBalance}`}>
              {loading ? '—' : fmt(totales.balance)}
            </span>
          </div>
        </div>
      </div>

      {/* Buscador + registrar gasto */}
      <div className={styles.toolbar}>
        <div className={styles.searchBox}>
          <Search size={18} className={styles.searchIcon} />
          <input
            type="text"
            placeholder="Buscar por concepto o folio de caja..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>

        <button type="button" className={styles.addBtn} onClick={abrirNuevoGasto}>
          <Plus size={18} /> Registrar gasto
        </button>
      </div>

      {/* Tabla de movimientos */}
      <div className={`${styles.tableWrapper} glass animate-fade`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Fecha y Hora</th>
              <th>Caja</th>
              <th>Concepto</th>
              <th>Tipo</th>
              <th className={styles.alineadoDerecha}>Monto</th>
              <th className={styles.alineadoDerecha}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className={styles.tablaVacia}>Cargando historial...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={6} className={styles.tablaVacia}>No se encontraron movimientos en el período</td></tr>
            ) : filtered.map(m => {
              const monto = Number(m.Monto) || 0;
              const esNegativo = monto < 0;
              const esVenta = m.Tipo === 'venta';
              const esGasto = m.Tipo === 'gasto';
              const tipo = TIPOS[m.Tipo] ?? TIPOS.entrada;

              return (
                <tr
                  key={m.Id}
                  className={esVenta ? styles.filaVenta : undefined}
                  onClick={esVenta ? () => abrirDetalleVenta(m) : undefined}
                  title={esVenta ? 'Ver detalle del ticket' : undefined}
                >
                  <td>
                    <div className={styles.fechaCell}>
                      <CalendarIcon size={14} color="var(--text-muted)" />
                      {new Date(m.Fecha).toLocaleString('es-MX')}
                    </div>
                  </td>
                  <td>
                    {m.IdApertura != null
                      ? <span className={`${styles.badge} ${styles.badgeCaja}`}>Caja #{m.IdApertura}</span>
                      : <span className={styles.cajaVacia}>-</span>}
                  </td>
                  <td style={{ fontWeight: 600 }}>
                    {m.Concepto}
                    {esVenta && (
                      <span className={styles.hintVenta}><Receipt size={12} /> Ver ticket</span>
                    )}
                  </td>
                  <td>
                    <span className={`${styles.badge} ${styles[tipo.clase]}`}>
                      {iconoTipo(m.Tipo)} {tipo.etiqueta}
                    </span>
                  </td>
                  <td className={esNegativo ? styles.montoNegativo : styles.montoPositivo}>
                    {fmt(monto)}
                  </td>
                  <td>
                    {esGasto ? (
                      <div className={styles.actions}>
                        <button
                          type="button"
                          className={styles.editBtn}
                          onClick={() => abrirEdicionGasto(m)}
                          title="Editar gasto"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className={styles.deleteBtn}
                          onClick={() => eliminarGasto(m)}
                          title="Eliminar gasto"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {modalGastoAbierto && (
        <ModalGasto
          esEdicion={idGastoEnEdicion !== null}
          form={formGasto}
          error={errorGasto}
          guardando={guardandoGasto}
          onCambio={cambiarFormGasto}
          onGuardar={guardarGasto}
          onCerrar={() => setModalGastoAbierto(false)}
        />
      )}

      {ticketAbierto && (
        <ModalTicket
          cargando={cargandoTicket}
          error={errorTicket}
          ticket={ticket}
          onCerrar={() => setTicketAbierto(false)}
        />
      )}
    </div>
  );
}
