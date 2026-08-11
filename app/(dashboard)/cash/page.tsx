'use client';

import { useState, useEffect } from 'react';
import { TrendingUp, Plus, CheckCircle2, X } from 'lucide-react';
import styles from './cash.module.css';

export default function CashPage() {
  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState('');
  const [gastos, setGastos] = useState<any[]>([]);
  const [gastoModal, setGastoModal] = useState(false);
  const [gastoData, setGastoData] = useState({ concepto: '', monto: '', observaciones: '' });
  const [history, setHistory] = useState<any[]>([]);

  // Total de gastos de la apertura abierta (los montos siempre son positivos en BD)
  const totalGastos = gastos.reduce((acc, g) => acc + Number(g.Monto || 0), 0);

  useEffect(() => {
    fetchStatus();
    fetchHistory();
  }, []);

  const fetchStatus = async () => {
    try {
      const res = await fetch('/api/cash/status');
      const data = await res.json();

      if (!res.ok) {
        alert(data.message || 'Error al consultar el estado de la caja');
        setStatus({ isOpen: false });
        return;
      }

      setStatus(data);
      if (data.isOpen) {
        fetchGastos(data.session.IdApertura);
      }
    } catch {
      alert('Error de conexión al consultar la caja');
      setStatus({ isOpen: false });
    } finally {
      setLoading(false);
    }
  };

  const fetchGastos = async (idApertura: number) => {
    try {
      const res = await fetch(`/api/gastos?apertura=${idApertura}`);
      const data = await res.json();
      setGastos(Array.isArray(data) ? data : []);
    } catch {
      setGastos([]);
    }
  };

  const fetchHistory = async () => {
    try {
      const res = await fetch('/api/cash/list');
      if (res.ok) {
        const data = await res.json();
        setHistory(Array.isArray(data) ? data : []);
      } else {
        console.error('Failed to fetch cash/list status:', res.status);
        setHistory([]);
      }
    } catch (err) {
      console.error('Error fetching cash/list:', err);
      setHistory([]);
    }
  };

  const handleOpen = async () => {
    if (!amount) return;
    const res = await fetch('/api/cash/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open', amount: parseFloat(amount) })
    });
    if (res.ok) {
      fetchStatus();
    } else {
      alert('No se pudo abrir la caja, intenta de nuevo');
    }
  };

  const handleGasto = async (e: React.FormEvent) => {
    e.preventDefault();
    const monto = parseFloat(gastoData.monto);
    if (!gastoData.concepto.trim() || isNaN(monto) || monto <= 0) {
      alert('Ingresa un concepto y un monto mayor a cero');
      return;
    }

    const res = await fetch('/api/gastos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        Concepto: gastoData.concepto.trim(),
        Monto: monto,
        IdApertura: status.session.IdApertura,
        Observaciones: gastoData.observaciones.trim() || undefined
      })
    });

    if (res.ok) {
      setGastoModal(false);
      setGastoData({ concepto: '', monto: '', observaciones: '' });
      fetchGastos(status.session.IdApertura);
    } else {
      alert('No se pudo registrar el gasto, intenta de nuevo');
    }
  };

  const handleClose = async () => {
    if (!confirm('¿Estás seguro de cerrar la caja?')) return;

    // El efectivo reportado descuenta los gastos de la apertura,
    // igual que el "Efectivo Esperado" mostrado en pantalla
    const totals = {
      efectivo: Number(status.session.Efectivo || 0) - totalGastos,
      tarjeta: status.session.Tarjeta || 0,
      total: status.session.TotalVentas || 0,
      cancelados: status.session.Cancelados || 0
    };

    const res = await fetch('/api/cash/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'close',
        id: status.session.IdApertura,
        totals
      })
    });

    if (res.ok) {
      alert('Corte generado con éxito');
      fetchStatus();
      fetchHistory();
    } else {
      alert('No se pudo cerrar la caja, intenta de nuevo');
    }
  };

  if (loading) return <div className="flex-center" style={{ height: '100%' }}>Cargando...</div>;

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <TrendingUp size={32} color="var(--gold)" />
          <div>
            <h1>Control de Caja</h1>
            <p className={styles.subtitle}>Gestiona tus aperturas y cortes diarios</p>
          </div>
        </div>
      </header>

      {!status.isOpen ? (
        <div className={`${styles.card} glass animate-scale`}>
          <div className={styles.formIcon}><CheckCircle2 size={48} color="var(--gold)" /></div>
          <h2>Apertura de Caja</h2>
          <p>Ingresa el fondo inicial para comenzar</p>
          <div className={styles.inputGroup}>
            <label>Fondo de Caja ($)</label>
            <input
              type="number"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
          </div>
          <button className={styles.mainBtn} onClick={handleOpen}>
            Abrir Caja
          </button>
        </div>
      ) : (
        <div className={styles.dashboard}>
          <div className={styles.stats}>
            <div className={`${styles.statCard} glass`}>
              <span className={styles.statLabel}>Fondo Inicial</span>
              <span className={styles.statValue}>${Number(status.session.FondoCaja || 0).toFixed(2)}</span>
            </div>
            <div className={`${styles.statCard} glass`}>
              <span className={styles.statLabel}>Ventas Hoy</span>
              <span className={styles.statValue}>${Number(status.session.TotalVentas || 0).toFixed(2)}</span>
            </div>
            <div className={`${styles.statCard} glass`}>
              <span className={styles.statLabel}>Efectivo Esperado</span>
              <span className={styles.statValue}>${(
                Number(status.session.FondoCaja || 0) +
                Number(status.session.Efectivo || 0) -
                totalGastos
              ).toFixed(2)}</span>
            </div>
          </div>

          <div className={styles.mainGrid}>
            <div className={`${styles.section} glass`}>
              <div className={styles.sectionHeader}>
                <h3>Gastos de esta caja</h3>
                <div className={styles.actions}>
                  <button className={`${styles.actionBtn} ${styles.btnDanger}`} onClick={() => setGastoModal(true)}>
                    <Plus size={18} /> Registrar gasto
                  </button>
                </div>
              </div>
              <div className={styles.movTable}>
                {gastos.length === 0 ? (
                  <p className={styles.emptyMsg}>No hay gastos registrados</p>
                ) : (
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Hora</th>
                        <th>Concepto</th>
                        <th>Monto</th>
                      </tr>
                    </thead>
                    <tbody>
                      {gastos.map((g) => (
                        <tr key={g.IdGasto}>
                          <td>{new Date(g.FechaGasto).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                          <td>{g.Concepto}</td>
                          <td className={styles.negative}>
                            -${Number(g.Monto || 0).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <div className={`${styles.section} glass`}>
              <h3>Resumen de Corte</h3>
              <div className={styles.corteDetails}>
                <div className={styles.corteRow}>
                  <span>Efectivo</span>
                  <span>${Number(status.session.Efectivo || 0).toFixed(2)}</span>
                </div>
                <div className={styles.corteRow}>
                  <span>Tarjeta</span>
                  <span>${Number(status.session.Tarjeta || 0).toFixed(2)}</span>
                </div>
                <div className={styles.corteRow}>
                  <span>Transferencia</span>
                  <span>${Number(status.session.Transferencia || 0).toFixed(2)}</span>
                </div>
                <div className={styles.corteRow}>
                  <span>Gastos</span>
                  <span className={styles.negative}>-${totalGastos.toFixed(2)}</span>
                </div>
                <hr className={styles.divider} />
                <div className={`${styles.corteRow} ${styles.totalRow}`}>
                  <span>Total Ventas</span>
                  <span>${Number(status.session.TotalVentas || 0).toFixed(2)}</span>
                </div>
              </div>
              <div className={styles.footerBtns}>
                <button className={styles.closeCajaBtn} onClick={handleClose}>Cerrar Caja y Generar Corte</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {gastoModal && (
        <div className={styles.modalOverlay}>
          <div className={`${styles.modal} glass animate-scale`}>
            <div className={styles.modalHeader}>
              <h3>Registrar Gasto</h3>
              <button onClick={() => setGastoModal(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleGasto} className={styles.movForm}>
              <div className={styles.inputGroup}>
                <label>Concepto</label>
                <input
                  type="text"
                  value={gastoData.concepto}
                  onChange={(e) => setGastoData({ ...gastoData, concepto: e.target.value })}
                  placeholder="Ej: Compra de material de limpieza..."
                  maxLength={255}
                  required
                  autoFocus
                />
              </div>
              <div className={styles.inputGroup}>
                <label>Monto ($)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={gastoData.monto}
                  onChange={(e) => setGastoData({ ...gastoData, monto: e.target.value })}
                  required
                />
              </div>
              <div className={styles.inputGroup}>
                <label>Observaciones (opcional)</label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={gastoData.observaciones}
                  onChange={(e) => setGastoData({ ...gastoData, observaciones: e.target.value })}
                  placeholder="Detalles adicionales del gasto..."
                />
              </div>
              <button type="submit" className={`${styles.mainBtn} ${styles.btnDanger}`}>
                Guardar Gasto
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
