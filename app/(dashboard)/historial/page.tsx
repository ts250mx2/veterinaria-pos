'use client';

import { useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import {
  ClipboardList, Search, Plus, Edit2, Trash2, X, Save, PawPrint,
  Stethoscope, Scale, Syringe, Bug, CalendarClock, FileText,
} from 'lucide-react';
import { especieConEmoji } from '@/lib/especies';
import styles from './historial.module.css';

/** Mascota tal como la entrega /api/mascotas?q= */
interface Mascota {
  IdMascota: number;
  NombreMascota: string;
  IdCliente: number;
  NombreCliente: string;
  Especie: string | null;
  Raza: string | null;
  Sexo: string | null;
  Edad: string | null;
  Peso: number | string | null;
  ArchivoImagen: string | null;
}

interface Veterinario {
  IdVeterinario: number;
  NombreVeterinario: string;
}

/** Entrada del historial con el nombre del veterinario (LEFT JOIN). */
interface Visita {
  IdHistorial: number;
  IdMascota: number;
  IdCita: number | null;
  IdVeterinario: number | null;
  NombreVeterinario: string | null;
  FechaVisita: string;
  Peso: number | string | null;
  Diagnostico: string | null;
  Tratamiento: string | null;
  Vacunas: string | null;
  Desparasitacion: string | null;
  ProximoRefuerzo: string | null;
  Observaciones: string | null;
}

/** Estado del formulario del modal (todo como texto de inputs). */
interface FormVisita {
  FechaVisita: string;
  IdVeterinario: string;
  Peso: string;
  Diagnostico: string;
  Tratamiento: string;
  Vacunas: string;
  Desparasitacion: string;
  ProximoRefuerzo: string;
  Observaciones: string;
}

const DIAS_ALERTA_REFUERZO = 30;
const RETARDO_BUSQUEDA_MS = 300;
const RETARDO_CIERRE_RESULTADOS_MS = 180;
const MIN_CARACTERES_BUSQUEDA = 2;
const MS_POR_DIA = 86400000;

const FORMULARIO_VACIO: FormVisita = {
  FechaVisita: '',
  IdVeterinario: '',
  Peso: '',
  Diagnostico: '',
  Tratamiento: '',
  Vacunas: '',
  Desparasitacion: '',
  ProximoRefuerzo: '',
  Observaciones: '',
};

const rellenarCero = (numero: number): string => String(numero).padStart(2, '0');

/** Fecha local en formato para <input type="datetime-local">. */
function aFechaHoraInput(fecha: Date): string {
  return `${fecha.getFullYear()}-${rellenarCero(fecha.getMonth() + 1)}-${rellenarCero(fecha.getDate())}` +
    `T${rellenarCero(fecha.getHours())}:${rellenarCero(fecha.getMinutes())}`;
}

/** Fecha local en formato para <input type="date">. */
function aFechaInput(fecha: Date): string {
  return `${fecha.getFullYear()}-${rellenarCero(fecha.getMonth() + 1)}-${rellenarCero(fecha.getDate())}`;
}

function formatearFechaHora(valor: string): string {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return valor;
  const dia = fecha.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const hora = fecha.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
  return `${dia} · ${hora}`;
}

function formatearFechaCorta(valor: string): string {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return valor;
  return fecha.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatearPeso(valor: number | string | null): string {
  if (valor === null || valor === undefined || valor === '') return '—';
  const numero = Number(valor);
  return Number.isFinite(numero) && numero > 0 ? `${numero} kg` : '—';
}

function textoSexo(sexo: string | null): string {
  if (sexo === 'M') return 'Macho';
  if (sexo === 'H') return 'Hembra';
  return '—';
}

/** Días desde hoy (medianoche local) hasta la fecha dada; negativo = vencido. */
function diasHasta(valor: string): number {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const objetivo = new Date(valor);
  objetivo.setHours(0, 0, 0, 0);
  return Math.round((objetivo.getTime() - hoy.getTime()) / MS_POR_DIA);
}

/** Badge del próximo refuerzo: destaca si está a ≤30 días o ya venció. */
function BadgeRefuerzo({ fecha }: { fecha: string }) {
  const dias = diasHasta(fecha);
  const esVencido = dias < 0;
  const esProximo = dias >= 0 && dias <= DIAS_ALERTA_REFUERZO;
  const clase = esVencido ? styles.refuerzoVencido : esProximo ? styles.refuerzoProximo : styles.refuerzoOk;

  let detalle: string;
  if (esVencido) detalle = dias === -1 ? 'vencido hace 1 día' : `vencido hace ${-dias} días`;
  else if (dias === 0) detalle = '¡es hoy!';
  else if (dias === 1) detalle = 'mañana';
  else detalle = `en ${dias} días`;

  return (
    <span className={`${styles.refuerzoBadge} ${clase}`}>
      <CalendarClock size={14} />
      Próximo refuerzo: {formatearFechaCorta(fecha)} ({detalle})
    </span>
  );
}

/** Sección de texto de una visita (diagnóstico, tratamiento, etc.). */
function SeccionVisita({ titulo, icono, texto }: { titulo: string; icono: ReactNode; texto: string }) {
  return (
    <div className={styles.seccion}>
      <span className={styles.seccionTitulo}>{icono} {titulo}</span>
      <p>{texto}</p>
    </div>
  );
}

export default function HistorialPage() {
  const [busqueda, setBusqueda] = useState('');
  const [resultados, setResultados] = useState<Mascota[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [mostrarResultados, setMostrarResultados] = useState(false);
  const [mascota, setMascota] = useState<Mascota | null>(null);
  const [visitas, setVisitas] = useState<Visita[]>([]);
  const [cargandoVisitas, setCargandoVisitas] = useState(false);
  const [veterinarios, setVeterinarios] = useState<Veterinario[]>([]);
  const [modal, setModal] = useState<{ abierto: boolean; visita: Visita | null }>({ abierto: false, visita: null });
  const [formulario, setFormulario] = useState<FormVisita>(FORMULARIO_VACIO);
  const [guardando, setGuardando] = useState(false);

  // Catálogo de veterinarios activos (una sola vez).
  useEffect(() => {
    const cargarVeterinarios = async () => {
      try {
        const res = await fetch('/api/veterinarios');
        if (res.ok) {
          const datos = await res.json();
          setVeterinarios(Array.isArray(datos) ? datos : []);
        }
      } catch {
        setVeterinarios([]);
      }
    };
    cargarVeterinarios();
  }, []);

  // Búsqueda de mascotas con retardo y cancelación de peticiones en vuelo.
  useEffect(() => {
    const texto = busqueda.trim();
    if (texto.length < MIN_CARACTERES_BUSQUEDA) {
      setResultados([]);
      setBuscando(false);
      return;
    }

    const controlador = new AbortController();
    setBuscando(true);
    const temporizador = setTimeout(async () => {
      try {
        const res = await fetch(`/api/mascotas?q=${encodeURIComponent(texto)}`, { signal: controlador.signal });
        const datos = res.ok ? await res.json() : [];
        setResultados(Array.isArray(datos) ? datos : []);
        setBuscando(false);
      } catch {
        if (!controlador.signal.aborted) {
          setResultados([]);
          setBuscando(false);
        }
      }
    }, RETARDO_BUSQUEDA_MS);

    return () => {
      clearTimeout(temporizador);
      controlador.abort();
    };
  }, [busqueda]);

  const cargarVisitas = async (idMascota: number) => {
    setCargandoVisitas(true);
    try {
      const res = await fetch(`/api/historial?mascota=${idMascota}`);
      const datos = res.ok ? await res.json() : [];
      setVisitas(Array.isArray(datos) ? datos : []);
    } catch {
      setVisitas([]);
    } finally {
      setCargandoVisitas(false);
    }
  };

  const seleccionarMascota = (seleccionada: Mascota) => {
    setMascota(seleccionada);
    setBusqueda('');
    setResultados([]);
    setMostrarResultados(false);
    cargarVisitas(seleccionada.IdMascota);
  };

  const quitarMascota = () => {
    setMascota(null);
    setVisitas([]);
  };

  const abrirNuevaVisita = () => {
    setFormulario({ ...FORMULARIO_VACIO, FechaVisita: aFechaHoraInput(new Date()) });
    setModal({ abierto: true, visita: null });
  };

  const abrirEdicion = (visita: Visita) => {
    setFormulario({
      FechaVisita: aFechaHoraInput(new Date(visita.FechaVisita)),
      IdVeterinario: visita.IdVeterinario ? String(visita.IdVeterinario) : '',
      Peso: visita.Peso !== null && visita.Peso !== undefined && Number(visita.Peso) > 0 ? String(Number(visita.Peso)) : '',
      Diagnostico: visita.Diagnostico || '',
      Tratamiento: visita.Tratamiento || '',
      Vacunas: visita.Vacunas || '',
      Desparasitacion: visita.Desparasitacion || '',
      ProximoRefuerzo: visita.ProximoRefuerzo ? aFechaInput(new Date(visita.ProximoRefuerzo)) : '',
      Observaciones: visita.Observaciones || '',
    });
    setModal({ abierto: true, visita });
  };

  const cerrarModal = () => setModal({ abierto: false, visita: null });

  const guardarVisita = async (evento: React.FormEvent) => {
    evento.preventDefault();
    if (!mascota) return;
    setGuardando(true);
    try {
      const carga = {
        IdMascota: mascota.IdMascota,
        FechaVisita: formulario.FechaVisita || null,
        IdVeterinario: formulario.IdVeterinario ? Number(formulario.IdVeterinario) : null,
        Peso: formulario.Peso ? Number(formulario.Peso) : null,
        Diagnostico: formulario.Diagnostico || null,
        Tratamiento: formulario.Tratamiento || null,
        Vacunas: formulario.Vacunas || null,
        Desparasitacion: formulario.Desparasitacion || null,
        ProximoRefuerzo: formulario.ProximoRefuerzo || null,
        Observaciones: formulario.Observaciones || null,
      };
      const url = modal.visita ? `/api/historial/${modal.visita.IdHistorial}` : '/api/historial';
      const res = await fetch(url, {
        method: modal.visita ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(carga),
      });
      if (!res.ok) {
        const datos = await res.json();
        alert(datos.message || 'Error al guardar la visita');
        return;
      }
      // Refleja de inmediato el peso vigente en la ficha (copia inmutable).
      if (carga.Peso) setMascota({ ...mascota, Peso: carga.Peso });
      cerrarModal();
      await cargarVisitas(mascota.IdMascota);
    } catch {
      alert('Error de conexión al guardar la visita');
    } finally {
      setGuardando(false);
    }
  };

  const eliminarVisita = async (idHistorial: number) => {
    if (!mascota) return;
    if (!confirm('¿Eliminar esta entrada del historial clínico?')) return;
    try {
      const res = await fetch(`/api/historial/${idHistorial}`, { method: 'DELETE' });
      if (res.ok) {
        cargarVisitas(mascota.IdMascota);
      } else {
        const datos = await res.json();
        alert(datos.message || 'No se pudo eliminar la entrada');
      }
    } catch {
      alert('Error de conexión al eliminar la entrada');
    }
  };

  const hayBusquedaActiva = mostrarResultados && busqueda.trim().length >= MIN_CARACTERES_BUSQUEDA;

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <ClipboardList size={32} color="var(--gold)" />
          <div>
            <h1>Historial Clínico</h1>
            <p className={styles.subtitle}>Expediente médico de cada mascota</p>
          </div>
        </div>
        <button
          className={styles.addBtn}
          onClick={abrirNuevaVisita}
          disabled={!mascota}
          title={mascota ? 'Registrar una nueva visita' : 'Primero selecciona una mascota'}
        >
          <Plus size={20} /> Nueva visita
        </button>
      </header>

      <div className={styles.buscador}>
        <Search size={18} className={styles.buscadorIcono} />
        <input
          type="text"
          placeholder="Buscar mascota por nombre o dueño..."
          value={busqueda}
          onChange={(e) => { setBusqueda(e.target.value); setMostrarResultados(true); }}
          onFocus={() => setMostrarResultados(true)}
          onBlur={() => {
            // El retardo permite que el clic sobre un resultado se procese antes de cerrar.
            setTimeout(() => setMostrarResultados(false), RETARDO_CIERRE_RESULTADOS_MS);
          }}
        />
        {hayBusquedaActiva && (
          <div className={`${styles.resultados} glass`}>
            {buscando && <div className={styles.resultadoVacio}>Buscando...</div>}
            {!buscando && resultados.length === 0 && (
              <div className={styles.resultadoVacio}>Sin coincidencias para “{busqueda.trim()}”</div>
            )}
            {!buscando && resultados.map((resultado) => (
              <button
                key={resultado.IdMascota}
                type="button"
                className={styles.resultadoItem}
                onClick={() => seleccionarMascota(resultado)}
              >
                <span className={styles.resultadoAvatar}>
                  {resultado.ArchivoImagen
                    ? <img src={resultado.ArchivoImagen} alt="" />
                    : <PawPrint size={16} />}
                </span>
                <span className={styles.resultadoDatos}>
                  <strong>{resultado.NombreMascota}</strong>
                  <small>
                    {resultado.NombreCliente}
                    {resultado.Especie ? ` · ${especieConEmoji(resultado.Especie)}` : ''}
                    {resultado.Raza ? ` / ${resultado.Raza}` : ''}
                  </small>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {mascota && (
        <section className={`${styles.ficha} glass animate-fade`}>
          <div className={styles.fichaFoto}>
            {mascota.ArchivoImagen
              ? <img src={mascota.ArchivoImagen} alt={mascota.NombreMascota} />
              : <PawPrint size={36} />}
          </div>
          <div className={styles.fichaInfo}>
            <h2>{mascota.NombreMascota}</h2>
            <p className={styles.fichaDueno}>Dueño: {mascota.NombreCliente}</p>
            <div className={styles.fichaDatos}>
              <div className={styles.dato}>
                <span>Especie / Raza</span>
                <strong>{[mascota.Especie && especieConEmoji(mascota.Especie), mascota.Raza].filter(Boolean).join(' / ') || '—'}</strong>
              </div>
              <div className={styles.dato}>
                <span>Sexo</span>
                <strong>{textoSexo(mascota.Sexo)}</strong>
              </div>
              <div className={styles.dato}>
                <span>Edad</span>
                <strong>{mascota.Edad || '—'}</strong>
              </div>
              <div className={styles.dato}>
                <span>Peso actual</span>
                <strong>{formatearPeso(mascota.Peso)}</strong>
              </div>
            </div>
          </div>
          <button className={styles.quitarBtn} onClick={quitarMascota} title="Quitar mascota seleccionada">
            <X size={16} /> Quitar
          </button>
        </section>
      )}

      {!mascota ? (
        <div className={`${styles.vacio} glass animate-fade`}>
          <PawPrint size={44} />
          <h3>Sin mascota seleccionada</h3>
          <p>Busca una mascota por su nombre o el de su dueño para consultar y registrar su historial clínico.</p>
        </div>
      ) : cargandoVisitas ? (
        <div className={`${styles.vacio} glass`}>
          <p>Cargando historial...</p>
        </div>
      ) : visitas.length === 0 ? (
        <div className={`${styles.vacio} glass animate-fade`}>
          <Stethoscope size={44} />
          <h3>Aún no hay visitas registradas</h3>
          <p>Registra la primera visita de {mascota.NombreMascota} con el botón “Nueva visita”.</p>
        </div>
      ) : (
        <div className={styles.timeline}>
          {visitas.map((visita) => (
            <article key={visita.IdHistorial} className={`${styles.visita} glass animate-fade`}>
              <div className={styles.visitaMarcador} />
              <header className={styles.visitaHeader}>
                <div>
                  <h4>{formatearFechaHora(visita.FechaVisita)}</h4>
                  <p className={styles.visitaMeta}>
                    <Stethoscope size={14} /> {visita.NombreVeterinario || 'Sin veterinario asignado'}
                    {Number(visita.Peso) > 0 && (
                      <span className={styles.metaPeso}>
                        <Scale size={14} /> {formatearPeso(visita.Peso)}
                      </span>
                    )}
                  </p>
                </div>
                <div className={styles.acciones}>
                  <button className={styles.editBtn} onClick={() => abrirEdicion(visita)} title="Editar visita">
                    <Edit2 size={16} />
                  </button>
                  <button className={styles.deleteBtn} onClick={() => eliminarVisita(visita.IdHistorial)} title="Eliminar visita">
                    <Trash2 size={16} />
                  </button>
                </div>
              </header>

              {(visita.Diagnostico || visita.Tratamiento) && (
                <div className={styles.visitaCuerpo}>
                  {visita.Diagnostico && (
                    <SeccionVisita titulo="Diagnóstico" icono={<FileText size={14} />} texto={visita.Diagnostico} />
                  )}
                  {visita.Tratamiento && (
                    <SeccionVisita titulo="Tratamiento" icono={<Stethoscope size={14} />} texto={visita.Tratamiento} />
                  )}
                </div>
              )}

              {(visita.Vacunas || visita.Desparasitacion) && (
                <div className={styles.visitaCuerpo}>
                  {visita.Vacunas && (
                    <SeccionVisita titulo="Vacunas" icono={<Syringe size={14} />} texto={visita.Vacunas} />
                  )}
                  {visita.Desparasitacion && (
                    <SeccionVisita titulo="Desparasitación" icono={<Bug size={14} />} texto={visita.Desparasitacion} />
                  )}
                </div>
              )}

              {visita.Observaciones && (
                <div className={`${styles.visitaCuerpo} ${styles.unaColumna}`}>
                  <SeccionVisita titulo="Observaciones" icono={<FileText size={14} />} texto={visita.Observaciones} />
                </div>
              )}

              {visita.ProximoRefuerzo && <BadgeRefuerzo fecha={visita.ProximoRefuerzo} />}
            </article>
          ))}
        </div>
      )}

      {modal.abierto && mascota && (
        <div className={styles.modalOverlay}>
          <form onSubmit={guardarVisita} className={`${styles.modal} glass animate-scale`}>
            <div className={styles.modalHeader}>
              <h3>{modal.visita ? 'Editar visita' : `Nueva visita · ${mascota.NombreMascota}`}</h3>
              <button type="button" onClick={cerrarModal} title="Cerrar"><X size={20} /></button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.formGrid}>
                <div className={styles.inputGroup}>
                  <label>Fecha de visita</label>
                  <input
                    type="datetime-local"
                    value={formulario.FechaVisita}
                    onChange={(e) => setFormulario({ ...formulario, FechaVisita: e.target.value })}
                    required
                  />
                </div>
                <div className={styles.inputGroup}>
                  <label>Veterinario</label>
                  <select
                    value={formulario.IdVeterinario}
                    onChange={(e) => setFormulario({ ...formulario, IdVeterinario: e.target.value })}
                  >
                    <option value="">Sin asignar</option>
                    {veterinarios.map((veterinario) => (
                      <option key={veterinario.IdVeterinario} value={veterinario.IdVeterinario}>
                        {veterinario.NombreVeterinario}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.inputGroup}>
                  <label>Peso (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    placeholder="Ej. 8.5"
                    value={formulario.Peso}
                    onChange={(e) => setFormulario({ ...formulario, Peso: e.target.value })}
                  />
                </div>
                <div className={styles.inputGroup}>
                  <label>Próximo refuerzo</label>
                  <input
                    type="date"
                    value={formulario.ProximoRefuerzo}
                    onChange={(e) => setFormulario({ ...formulario, ProximoRefuerzo: e.target.value })}
                  />
                </div>
              </div>
              <div className={styles.inputGroup}>
                <label>Diagnóstico</label>
                <textarea
                  rows={3}
                  placeholder="Hallazgos y diagnóstico de la consulta"
                  value={formulario.Diagnostico}
                  onChange={(e) => setFormulario({ ...formulario, Diagnostico: e.target.value })}
                />
              </div>
              <div className={styles.inputGroup}>
                <label>Tratamiento</label>
                <textarea
                  rows={3}
                  placeholder="Medicamentos, dosis e indicaciones"
                  value={formulario.Tratamiento}
                  onChange={(e) => setFormulario({ ...formulario, Tratamiento: e.target.value })}
                />
              </div>
              <div className={styles.formGrid}>
                <div className={styles.inputGroup}>
                  <label>Vacunas</label>
                  <input
                    type="text"
                    maxLength={500}
                    placeholder="Ej. Séxtuple, Antirrábica"
                    value={formulario.Vacunas}
                    onChange={(e) => setFormulario({ ...formulario, Vacunas: e.target.value })}
                  />
                </div>
                <div className={styles.inputGroup}>
                  <label>Desparasitación</label>
                  <input
                    type="text"
                    maxLength={500}
                    placeholder="Ej. Oral, producto aplicado"
                    value={formulario.Desparasitacion}
                    onChange={(e) => setFormulario({ ...formulario, Desparasitacion: e.target.value })}
                  />
                </div>
              </div>
              <div className={styles.inputGroup}>
                <label>Observaciones</label>
                <textarea
                  rows={2}
                  placeholder="Notas adicionales"
                  value={formulario.Observaciones}
                  onChange={(e) => setFormulario({ ...formulario, Observaciones: e.target.value })}
                />
              </div>
            </div>
            <div className={styles.modalFooter}>
              <button type="button" className={styles.cancelBtn} onClick={cerrarModal}>Cancelar</button>
              <button type="submit" className={styles.saveBtn} disabled={guardando}>
                <Save size={18} /> {guardando ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
