'use client';

import { useState, useEffect } from 'react';
import {
  CalendarDays, ChevronLeft, ChevronRight, Plus, Clock, X, Check, CheckCheck,
  Ban, RotateCcw, Banknote, PawPrint, User as UserIcon, Stethoscope, Bell,
} from 'lucide-react';
import { emojiEspecie } from '@/lib/especies';
import styles from './agenda.module.css';

interface Cita {
  IdCita: number;
  FechaCita: string;
  Duracion: number;
  IdMascota: number;
  IdCliente: number;
  IdVeterinario: number | null;
  IdServicio: number | null;
  Costo: number | string | null;
  IdMetodoPago: number | null;
  IdEstadoCita: number;
  IdEstadoPago: number;
  ProximaCita: string | null;
  Recordatorio: number;
  Observaciones: string | null;
  NombreMascota: string;
  Especie: string | null;
  Raza: string | null;
  NombreCliente: string;
  Telefono: string | null;
  NombreVeterinario: string | null;
  Servicio: string | null;
  EstadoCita: string;
  EstadoPago: string;
  MetodoPago: string | null;
}

interface Mascota {
  IdMascota: number;
  NombreMascota: string;
  IdCliente: number;
  NombreCliente: string;
  Especie?: string | null;
  Raza?: string | null;
}

interface Veterinario { IdVeterinario: number; NombreVeterinario: string; }
interface Servicio { IdServicio: number; Servicio: string; Precio1: number | string; }
interface MetodoPago { IdMetodoPago: number; MetodoPago: string; }
interface EstadoCita { IdEstadoCita: number; EstadoCita: string; }
interface EstadoPago { IdEstadoPago: number; EstadoPago: string; }

// Rango base del calendario de horas del día (se amplía si hay citas fuera).
const DAY_START_HOUR = 8;
const DAY_END_HOUR = 21;

const FORM_VACIO = {
  Fecha: '', Hora: '10:00', Duracion: '30', IdVeterinario: '', IdServicio: '',
  Costo: '', IdMetodoPago: '', IdEstadoCita: '1', IdEstadoPago: '1',
  ProximaCita: '', Recordatorio: false, Observaciones: '',
};

// Helpers de fecha en horario local (toISOString desplaza el día en UTC).
const pad = (n: number) => String(n).padStart(2, '0');
const fechaLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const horaLocal = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

const aInputDateTime = (valor: string | null): string => {
  if (!valor) return '';
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return '';
  return `${fechaLocal(d)}T${horaLocal(d)}`;
};

const formatoCosto = (costo: number | string | null): string | null => {
  if (costo === null || costo === undefined || costo === '') return null;
  const numero = Number(costo);
  return Number.isFinite(numero) ? `$${numero.toFixed(2)}` : null;
};

export default function AgendaPage() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [citas, setCitas] = useState<Cita[]>([]);
  const [citasHoy, setCitasHoy] = useState<Cita[]>([]);
  const [loading, setLoading] = useState(true);
  const [dayView, setDayView] = useState<Date | null>(null);
  const [modal, setModal] = useState<{ open: boolean; cita: Cita | null }>({ open: false, cita: null });
  const [pagoModal, setPagoModal] = useState<{ cita: Cita; IdMetodoPago: string } | null>(null);

  // Catálogos para los selects del modal.
  const [veterinarios, setVeterinarios] = useState<Veterinario[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [metodosPago, setMetodosPago] = useState<MetodoPago[]>([]);
  const [estadosCita, setEstadosCita] = useState<EstadoCita[]>([]);
  const [estadosPago, setEstadosPago] = useState<EstadoPago[]>([]);

  // Buscador de mascotas del modal.
  const [busquedaMascota, setBusquedaMascota] = useState('');
  const [resultadosMascota, setResultadosMascota] = useState<Mascota[]>([]);
  const [mascotaSeleccionada, setMascotaSeleccionada] = useState<Mascota | null>(null);

  const [formData, setFormData] = useState(FORM_VACIO);
  const [formError, setFormError] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    fetchCitas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDate]);

  useEffect(() => {
    fetchCitasHoy();
    cargarCatalogos();
  }, []);

  // Búsqueda de mascotas con debounce contra /api/mascotas?q=
  useEffect(() => {
    if (!busquedaMascota.trim()) {
      setResultadosMascota([]);
      return;
    }
    const controlador = new AbortController();
    const temporizador = setTimeout(async () => {
      try {
        const res = await fetch(`/api/mascotas?q=${encodeURIComponent(busquedaMascota.trim())}`, {
          signal: controlador.signal,
        });
        if (res.ok) {
          const data = await res.json();
          setResultadosMascota(Array.isArray(data) ? data : []);
        }
      } catch {
        // Petición abortada o sin conexión: se conservan los resultados previos.
      }
    }, 300);
    return () => {
      clearTimeout(temporizador);
      controlador.abort();
    };
  }, [busquedaMascota]);

  const fetchCitas = async () => {
    try {
      const inicioMes = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      const finMes = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
      const res = await fetch(`/api/citas?desde=${fechaLocal(inicioMes)}&hasta=${fechaLocal(finMes)}`);
      if (res.ok) {
        const data = await res.json();
        setCitas(Array.isArray(data) ? data : []);
      } else {
        console.error('Error al obtener citas, status:', res.status);
        setCitas([]);
      }
    } catch (err) {
      console.error('Error al obtener citas:', err);
      setCitas([]);
    } finally {
      setLoading(false);
    }
  };

  // Contador "Citas de hoy": consulta propia para que sea correcto aunque
  // el calendario esté navegando otro mes.
  const fetchCitasHoy = async () => {
    try {
      const hoy = fechaLocal(new Date());
      const res = await fetch(`/api/citas?desde=${hoy}&hasta=${hoy}`);
      if (res.ok) {
        const data = await res.json();
        setCitasHoy(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error al obtener citas de hoy:', err);
    }
  };

  const obtenerLista = async <T,>(url: string): Promise<T[]> => {
    try {
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  };

  const cargarCatalogos = async () => {
    const [vets, servs, metodos, estCita, estPago] = await Promise.all([
      obtenerLista<Veterinario>('/api/veterinarios'),
      obtenerLista<Servicio>('/api/servicios'),
      obtenerLista<MetodoPago>('/api/catalogos/metodos-pago'),
      obtenerLista<EstadoCita>('/api/catalogos/estados-cita'),
      obtenerLista<EstadoPago>('/api/catalogos/estados-pago'),
    ]);
    setVeterinarios(vets);
    setServicios(servs);
    setMetodosPago(metodos);
    setEstadosCita(estCita);
    setEstadosPago(estPago);
  };

  const refrescar = () => {
    fetchCitas();
    fetchCitasHoy();
  };

  const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
  const firstDayOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1).getDay();

  const handlePrevMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  const handleNextMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));

  const handleOpenModal = (cita: Cita | null = null, date?: Date, hora?: string, estadoInicial?: number) => {
    if (cita) {
      const d = new Date(cita.FechaCita);
      setFormData({
        Fecha: fechaLocal(d),
        Hora: horaLocal(d),
        Duracion: String(cita.Duracion ?? 30),
        IdVeterinario: cita.IdVeterinario ? String(cita.IdVeterinario) : '',
        IdServicio: cita.IdServicio ? String(cita.IdServicio) : '',
        Costo: cita.Costo !== null && cita.Costo !== undefined ? String(Number(cita.Costo)) : '',
        IdMetodoPago: cita.IdMetodoPago ? String(cita.IdMetodoPago) : '',
        IdEstadoCita: String(estadoInicial ?? cita.IdEstadoCita ?? 1),
        IdEstadoPago: String(cita.IdEstadoPago ?? 1),
        ProximaCita: aInputDateTime(cita.ProximaCita),
        Recordatorio: cita.Recordatorio === 1,
        Observaciones: cita.Observaciones || '',
      });
      setMascotaSeleccionada({
        IdMascota: cita.IdMascota,
        NombreMascota: cita.NombreMascota,
        IdCliente: cita.IdCliente,
        NombreCliente: cita.NombreCliente,
        Especie: cita.Especie,
        Raza: cita.Raza,
      });
    } else {
      setFormData({
        ...FORM_VACIO,
        Fecha: date ? fechaLocal(date) : fechaLocal(new Date()),
        Hora: hora || '10:00',
      });
      setMascotaSeleccionada(null);
    }
    setBusquedaMascota('');
    setResultadosMascota([]);
    setFormError('');
    setModal({ open: true, cita });
  };

  // Al elegir servicio se autollenan el costo con el Precio1 (editable).
  const manejarCambioServicio = (valor: string) => {
    const servicio = servicios.find((s) => String(s.IdServicio) === valor);
    setFormData((prev) => ({
      ...prev,
      IdServicio: valor,
      Costo: servicio ? String(Number(servicio.Precio1)) : prev.Costo,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mascotaSeleccionada) {
      setFormError('Selecciona una mascota para la cita');
      return;
    }
    if (!formData.Fecha || !formData.Hora) {
      setFormError('La fecha y hora de la cita son obligatorias');
      return;
    }

    setFormError('');
    setGuardando(true);

    const citaData = {
      FechaCita: `${formData.Fecha} ${formData.Hora}:00`,
      Duracion: parseInt(formData.Duracion, 10) || 30,
      IdMascota: mascotaSeleccionada.IdMascota,
      IdVeterinario: formData.IdVeterinario || null,
      IdServicio: formData.IdServicio || null,
      Costo: formData.Costo === '' ? null : Number(formData.Costo),
      IdMetodoPago: formData.IdMetodoPago || null,
      IdEstadoCita: Number(formData.IdEstadoCita),
      IdEstadoPago: Number(formData.IdEstadoPago),
      ProximaCita: formData.ProximaCita || null,
      Recordatorio: formData.Recordatorio ? 1 : 0,
      Observaciones: formData.Observaciones,
    };

    try {
      const method = modal.cita ? 'PUT' : 'POST';
      const url = modal.cita ? `/api/citas/${modal.cita.IdCita}` : '/api/citas';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(citaData),
      });

      if (res.ok) {
        setModal({ open: false, cita: null });
        refrescar();
      } else {
        const data = await res.json().catch(() => null);
        setFormError(data?.message || 'Error al guardar la cita');
      }
    } catch {
      setFormError('Error de conexión al guardar la cita');
    } finally {
      setGuardando(false);
    }
  };

  // PUT parcial: las acciones rápidas solo mandan los campos que cambian.
  const actualizarCita = async (id: number, cambios: Record<string, unknown>): Promise<boolean> => {
    try {
      const res = await fetch(`/api/citas/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cambios),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        alert(data?.message || 'No se pudo actualizar la cita');
        return false;
      }
      // Si la acción rápida se disparó desde el modal de edición, se cierra
      // para no mostrar datos desactualizados de la cita.
      setModal({ open: false, cita: null });
      refrescar();
      return true;
    } catch {
      alert('Error de conexión al actualizar la cita');
      return false;
    }
  };

  const cambiarEstadoCita = (cita: Cita, nuevoEstado: number) =>
    actualizarCita(cita.IdCita, { IdEstadoCita: nuevoEstado });

  // Reprogramar abre el modal en modo edición con estado "Reprogramada"
  // preseleccionado para capturar la nueva fecha antes de guardar.
  const reprogramarCita = (cita: Cita) => handleOpenModal(cita, undefined, undefined, 5);

  const marcarPagada = (cita: Cita) => {
    if (cita.IdMetodoPago) {
      actualizarCita(cita.IdCita, { IdEstadoPago: 2 });
    } else {
      // Sin método de pago registrado: se pide antes de marcar como pagada.
      setPagoModal({ cita, IdMetodoPago: '' });
    }
  };

  const confirmarPago = async () => {
    if (!pagoModal) return;
    if (!pagoModal.IdMetodoPago) {
      alert('Selecciona el método de pago');
      return;
    }
    const ok = await actualizarCita(pagoModal.cita.IdCita, {
      IdEstadoPago: 2,
      IdMetodoPago: Number(pagoModal.IdMetodoPago),
    });
    if (ok) setPagoModal(null);
  };

  const claseEstadoCita = (id: number) => styles[`estadoCita${id}`] || styles.estadoCita1;
  const claseEstadoPago = (id: number) => styles[`estadoPago${id}`] || styles.estadoPago1;
  const claseBorde = (id: number) => styles[`borde${id}`] || styles.borde1;

  const renderAccionesRapidas = (cita: Cita) => {
    const activa = cita.IdEstadoCita !== 3 && cita.IdEstadoCita !== 4;
    return (
      <div className={styles.quickActions}>
        {(cita.IdEstadoCita === 1 || cita.IdEstadoCita === 5) && (
          <button
            type="button" className={`${styles.qBtn} ${styles.qConfirmar}`} title="Confirmar cita"
            onClick={(e) => { e.stopPropagation(); cambiarEstadoCita(cita, 2); }}
          >
            <Check size={14} /> Confirmar
          </button>
        )}
        {activa && (
          <button
            type="button" className={`${styles.qBtn} ${styles.qCompletar}`} title="Marcar como completada"
            onClick={(e) => { e.stopPropagation(); cambiarEstadoCita(cita, 3); }}
          >
            <CheckCheck size={14} /> Completar
          </button>
        )}
        {activa && (
          <button
            type="button" className={`${styles.qBtn} ${styles.qReprogramar}`} title="Reprogramar cita"
            onClick={(e) => { e.stopPropagation(); reprogramarCita(cita); }}
          >
            <RotateCcw size={14} /> Reprogramar
          </button>
        )}
        {activa && (
          <button
            type="button" className={`${styles.qBtn} ${styles.qCancelar}`} title="Cancelar cita"
            onClick={(e) => { e.stopPropagation(); cambiarEstadoCita(cita, 4); }}
          >
            <Ban size={14} /> Cancelar
          </button>
        )}
        {cita.IdEstadoPago !== 2 && cita.IdEstadoCita !== 4 && (
          <button
            type="button" className={`${styles.qBtn} ${styles.qPagar}`} title="Marcar como pagada"
            onClick={(e) => { e.stopPropagation(); marcarPagada(cita); }}
          >
            <Banknote size={14} /> Pagada
          </button>
        )}
      </div>
    );
  };

  const renderCalendar = () => {
    const cells = [];
    for (let i = 0; i < firstDayOfMonth; i++) {
      cells.push(<div key={`empty-${i}`} className={styles.dayCellEmpty}></div>);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(currentDate.getFullYear(), currentDate.getMonth(), day);
      const isToday = date.toDateString() === new Date().toDateString();
      const dayCitas = citas.filter((c) => new Date(c.FechaCita).toDateString() === date.toDateString());

      cells.push(
        <div key={day} className={`${styles.dayCell} ${isToday ? styles.today : ''}`} onClick={() => setDayView(date)}>
          <span className={styles.dayNumber}>{day}</span>
          <div className={styles.dayCitas}>
            {dayCitas.map((c) => (
              <div
                key={c.IdCita}
                className={`${styles.citaBadge} ${claseEstadoCita(c.IdEstadoCita)}`}
                onClick={(e) => { e.stopPropagation(); handleOpenModal(c); }}
                title={`${c.NombreMascota} · ${c.NombreCliente}${c.Servicio ? ` · ${c.Servicio}` : ''}`}
              >
                {new Date(c.FechaCita).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} {c.NombreMascota}
              </div>
            ))}
          </div>
        </div>
      );
    }
    return cells;
  };

  // Calendario de horas del día seleccionado: rango base 8:00–21:00,
  // ampliado si existen citas más tempranas o más tardías.
  const renderDayView = () => {
    if (!dayView) return null;

    const dayCitas = citas
      .filter((c) => new Date(c.FechaCita).toDateString() === dayView.toDateString())
      .sort((a, b) => new Date(a.FechaCita).getTime() - new Date(b.FechaCita).getTime());

    const citaHours = dayCitas.map((c) => new Date(c.FechaCita).getHours());
    const startHour = Math.min(DAY_START_HOUR, ...(citaHours.length ? citaHours : [DAY_START_HOUR]));
    const endHour = Math.max(DAY_END_HOUR - 1, ...(citaHours.length ? citaHours : [DAY_END_HOUR - 1]));

    const hours = [];
    for (let h = startHour; h <= endHour; h++) hours.push(h);

    const dateTitle = dayView.toLocaleDateString('es', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    });

    return (
      <div className={styles.modalOverlay} onClick={() => setDayView(null)}>
        <div className={`${styles.dayModal} glass animate-scale`} onClick={(e) => e.stopPropagation()}>
          <div className={styles.modalHeader}>
            <h3 style={{ textTransform: 'capitalize' }}>{dateTitle}</h3>
            <div className={styles.dayModalActions}>
              <button type="button" className={styles.dayNewBtn} onClick={() => handleOpenModal(null, dayView)}>
                <Plus size={16} /> Nueva Cita
              </button>
              <button type="button" onClick={() => setDayView(null)}><X size={20} /></button>
            </div>
          </div>

          <div className={styles.dayHours}>
            {hours.map((h) => {
              const hourCitas = dayCitas.filter((c) => new Date(c.FechaCita).getHours() === h);
              const hourLabel = `${String(h).padStart(2, '0')}:00`;

              return (
                <div key={h} className={styles.hourRow}>
                  <div className={styles.hourLabel}>{hourLabel}</div>
                  <div
                    className={styles.hourSlot}
                    onClick={() => handleOpenModal(null, dayView, hourLabel)}
                    title={`Agendar a las ${hourLabel}`}
                  >
                    {hourCitas.map((c) => (
                      <div
                        key={c.IdCita}
                        className={`${styles.dayCita} ${claseBorde(c.IdEstadoCita)}`}
                        onClick={(e) => { e.stopPropagation(); handleOpenModal(c); }}
                      >
                        <div className={styles.dayCitaTop}>
                          <span className={styles.dayCitaTime}>
                            {new Date(c.FechaCita).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            {' · '}{c.Duracion} min
                          </span>
                          <span className={styles.dayCitaBadges}>
                            <span className={`${styles.estadoBadge} ${claseEstadoCita(c.IdEstadoCita)}`}>{c.EstadoCita}</span>
                            <span className={`${styles.estadoBadge} ${claseEstadoPago(c.IdEstadoPago)}`}>{c.EstadoPago}</span>
                          </span>
                        </div>
                        <span className={styles.dayCitaName}>
                          {emojiEspecie(c.Especie)} {c.NombreMascota}
                          {c.Especie && <small className={styles.dayCitaEspecie}> ({c.Especie})</small>}
                        </span>
                        <span className={styles.dayCitaDueno}><UserIcon size={12} /> {c.NombreCliente}</span>
                        {(c.Servicio || c.NombreVeterinario || formatoCosto(c.Costo)) && (
                          <span className={styles.dayCitaMeta}>
                            {c.Servicio && <span>{c.Servicio}</span>}
                            {c.NombreVeterinario && <span><Stethoscope size={12} /> {c.NombreVeterinario}</span>}
                            {formatoCosto(c.Costo) && <span className={styles.dayCitaCosto}>{formatoCosto(c.Costo)}</span>}
                          </span>
                        )}
                        {renderAccionesRapidas(c)}
                      </div>
                    ))}
                    {hourCitas.length === 0 && <span className={styles.hourEmpty}>+ Agendar</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <CalendarDays size={32} color="var(--gold)" />
          <div>
            <h1>Agenda de Citas</h1>
            <p className={styles.subtitle}>Organiza las citas de tu clínica veterinaria</p>
          </div>
        </div>
        <div className={styles.headerActions}>
          <button type="button" className={styles.todayPill} onClick={() => { setCurrentDate(new Date()); setDayView(new Date()); }}>
            <Bell size={16} />
            Citas de hoy
            <span className={styles.todayCount}>{citasHoy.length}</span>
          </button>
          <button className={styles.addBtn} onClick={() => handleOpenModal()}>
            <Plus size={20} /> Nueva Cita
          </button>
        </div>
      </header>

      <div className={`${styles.calendarWrap} glass animate-fade`}>
        <div className={styles.calendarHeader}>
          <div className={styles.monthName}>
            {currentDate.toLocaleString('es', { month: 'long', year: 'numeric' }).toUpperCase()}
          </div>
          <div className={styles.navBtns}>
            <button onClick={handlePrevMonth}><ChevronLeft size={20} /></button>
            <button onClick={() => setCurrentDate(new Date())} className={styles.todayBtn}>HOY</button>
            <button onClick={handleNextMonth}><ChevronRight size={20} /></button>
          </div>
        </div>

        <div className={styles.weekDays}>
          {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map((d) => <div key={d}>{d}</div>)}
        </div>

        <div className={styles.daysGrid}>
          {loading ? <div className={styles.loadingCell}>Cargando agenda...</div> : renderCalendar()}
        </div>
      </div>

      {renderDayView()}

      {modal.open && (
        <div className={styles.modalOverlay}>
          <form onSubmit={handleSave} className={`${styles.modal} glass animate-scale`}>
            <div className={styles.modalHeader}>
              <h3>{modal.cita ? 'Detalles de la Cita' : 'Agendar Cita'}</h3>
              <button type="button" onClick={() => setModal({ open: false, cita: null })}><X size={20} /></button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.inputGroup}>
                <label><PawPrint size={16} /> Mascota</label>
                {mascotaSeleccionada ? (
                  <div className={styles.mascotaSeleccionada}>
                    <div className={styles.mascotaInfo}>
                      <span className={styles.mascotaNombre}>
                        {emojiEspecie(mascotaSeleccionada.Especie)} {mascotaSeleccionada.NombreMascota}
                        {(mascotaSeleccionada.Especie || mascotaSeleccionada.Raza) && (
                          <small className={styles.mascotaDetalle}>
                            {' '}· {[mascotaSeleccionada.Especie, mascotaSeleccionada.Raza].filter(Boolean).join(' / ')}
                          </small>
                        )}
                      </span>
                      {/* El dueño se llena automático desde la mascota (solo lectura). */}
                      <span className={styles.duenoInfo}>
                        <UserIcon size={13} /> Dueño: {mascotaSeleccionada.NombreCliente}
                      </span>
                    </div>
                    <button type="button" onClick={() => setMascotaSeleccionada(null)} title="Cambiar mascota">
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div className={styles.searchWrap}>
                    <input
                      type="text"
                      placeholder="Buscar mascota por nombre o dueño..."
                      value={busquedaMascota}
                      onChange={(e) => setBusquedaMascota(e.target.value)}
                    />
                    {busquedaMascota.trim() && (
                      <div className={styles.dropdown}>
                        {resultadosMascota.map((m) => (
                          <div
                            key={m.IdMascota}
                            className={styles.option}
                            onClick={() => { setMascotaSeleccionada(m); setBusquedaMascota(''); setResultadosMascota([]); }}
                          >
                            {emojiEspecie(m.Especie)} {m.NombreMascota}
                            <small className={styles.optionDetail}>
                              {[[m.Especie, m.Raza].filter(Boolean).join(' / '), `Dueño: ${m.NombreCliente}`]
                                .filter(Boolean).join(' · ')}
                            </small>
                          </div>
                        ))}
                        {resultadosMascota.length === 0 && (
                          <div className={styles.optionEmpty}>Sin resultados</div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className={styles.row}>
                <div className={styles.inputGroup}>
                  <label>Fecha</label>
                  <input type="date" value={formData.Fecha} onChange={(e) => setFormData({ ...formData, Fecha: e.target.value })} required />
                </div>
                <div className={styles.inputGroup}>
                  <label><Clock size={16} /> Hora</label>
                  <input type="time" value={formData.Hora} onChange={(e) => setFormData({ ...formData, Hora: e.target.value })} required />
                </div>
              </div>

              <div className={styles.row}>
                <div className={styles.inputGroup}>
                  <label>Duración (min)</label>
                  <input
                    type="number" min="5" step="5" value={formData.Duracion}
                    onChange={(e) => setFormData({ ...formData, Duracion: e.target.value })}
                  />
                </div>
                <div className={styles.inputGroup}>
                  <label><Stethoscope size={16} /> Veterinario</label>
                  <select value={formData.IdVeterinario} onChange={(e) => setFormData({ ...formData, IdVeterinario: e.target.value })}>
                    <option value="">Sin asignar</option>
                    {veterinarios.map((v) => (
                      <option key={v.IdVeterinario} value={v.IdVeterinario}>{v.NombreVeterinario}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={styles.row}>
                <div className={styles.inputGroup}>
                  <label>Servicio</label>
                  <select value={formData.IdServicio} onChange={(e) => manejarCambioServicio(e.target.value)}>
                    <option value="">Sin servicio</option>
                    {servicios.map((s) => (
                      <option key={s.IdServicio} value={s.IdServicio}>{s.Servicio}</option>
                    ))}
                  </select>
                </div>
                <div className={styles.inputGroup}>
                  <label>Costo ($)</label>
                  <input
                    type="number" min="0" step="0.01" value={formData.Costo} placeholder="0.00"
                    onChange={(e) => setFormData({ ...formData, Costo: e.target.value })}
                  />
                </div>
              </div>

              <div className={styles.row}>
                <div className={styles.inputGroup}>
                  <label><Banknote size={16} /> Método de pago</label>
                  <select value={formData.IdMetodoPago} onChange={(e) => setFormData({ ...formData, IdMetodoPago: e.target.value })}>
                    <option value="">Sin definir</option>
                    {metodosPago.map((mp) => (
                      <option key={mp.IdMetodoPago} value={mp.IdMetodoPago}>{mp.MetodoPago}</option>
                    ))}
                  </select>
                </div>
                <div className={styles.inputGroup}>
                  <label>Estado de pago</label>
                  <select value={formData.IdEstadoPago} onChange={(e) => setFormData({ ...formData, IdEstadoPago: e.target.value })}>
                    {estadosPago.map((ep) => (
                      <option key={ep.IdEstadoPago} value={ep.IdEstadoPago}>{ep.EstadoPago}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={styles.row}>
                <div className={styles.inputGroup}>
                  <label>Estado de la cita</label>
                  <select value={formData.IdEstadoCita} onChange={(e) => setFormData({ ...formData, IdEstadoCita: e.target.value })}>
                    {estadosCita.map((ec) => (
                      <option key={ec.IdEstadoCita} value={ec.IdEstadoCita}>{ec.EstadoCita}</option>
                    ))}
                  </select>
                </div>
                <div className={styles.inputGroup}>
                  <label>Próxima cita (opcional)</label>
                  <input
                    type="datetime-local" value={formData.ProximaCita}
                    onChange={(e) => setFormData({ ...formData, ProximaCita: e.target.value })}
                  />
                </div>
              </div>

              <label className={styles.checkboxRow}>
                <input
                  type="checkbox" checked={formData.Recordatorio}
                  onChange={(e) => setFormData({ ...formData, Recordatorio: e.target.checked })}
                />
                <Bell size={15} /> Enviar recordatorio al cliente
              </label>

              <div className={styles.inputGroup}>
                <label>Observaciones</label>
                <textarea
                  value={formData.Observaciones} rows={2}
                  onChange={(e) => setFormData({ ...formData, Observaciones: e.target.value })}
                  placeholder="Síntomas, indicaciones, notas de la visita..."
                />
              </div>

              {formError && <div className={styles.formError}>{formError}</div>}
            </div>

            <div className={styles.modalFooter}>
              {modal.cita && renderAccionesRapidas(modal.cita)}
              <button type="submit" className={styles.saveBtn} disabled={guardando}>
                {guardando ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {pagoModal && (
        <div className={styles.modalOverlay} onClick={() => setPagoModal(null)}>
          <div className={`${styles.pagoModal} glass animate-scale`} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3>Marcar como pagada</h3>
              <button type="button" onClick={() => setPagoModal(null)}><X size={20} /></button>
            </div>
            <div className={styles.modalBody}>
              <p className={styles.pagoDetalle}>
                {pagoModal.cita.NombreMascota} · {pagoModal.cita.NombreCliente}
                {formatoCosto(pagoModal.cita.Costo) && <strong> · {formatoCosto(pagoModal.cita.Costo)}</strong>}
              </p>
              <div className={styles.inputGroup}>
                <label><Banknote size={16} /> Método de pago</label>
                <select
                  value={pagoModal.IdMetodoPago}
                  onChange={(e) => setPagoModal({ ...pagoModal, IdMetodoPago: e.target.value })}
                  autoFocus
                >
                  <option value="">Selecciona...</option>
                  {metodosPago.map((mp) => (
                    <option key={mp.IdMetodoPago} value={mp.IdMetodoPago}>{mp.MetodoPago}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <button type="button" className={styles.saveBtn} onClick={confirmarPago}>
                <Check size={16} /> Confirmar pago
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
