'use client';

import { useEffect, useState } from 'react';
import {
  BookMarked, Stethoscope, PawPrint, Dog,
  Plus, Edit2, Trash2, X, Save,
} from 'lucide-react';
import { especieConEmoji } from '@/lib/especies';
import styles from './catalogos.module.css';

// Nota: los servicios ya no se administran aquí. Viven en el catálogo
// unificado (tblProductos con EsServicio = 1) y se gestionan desde la
// página "Productos y Servicios" (/servicios).

interface Veterinario {
  IdVeterinario: number;
  NombreVeterinario: string;
  CedulaProfesional: string | null;
  Especialidad: string | null;
  Telefono: string | null;
  CorreoElectronico: string | null;
}

interface Especie {
  IdEspecie: number;
  Especie: string;
}

interface Raza {
  IdRaza: number;
  IdEspecie: number;
  Raza: string;
  Especie: string | null;
}

type TabKey = 'veterinarios' | 'especies' | 'razas';

const RUTAS_API: Record<TabKey, string> = {
  veterinarios: '/api/veterinarios',
  especies: '/api/especies',
  razas: '/api/razas',
};

const TITULOS: Record<TabKey, { alta: string; edicion: string }> = {
  veterinarios: { alta: 'Nuevo Veterinario', edicion: 'Editar Veterinario' },
  especies: { alta: 'Nueva Especie', edicion: 'Editar Especie' },
  razas: { alta: 'Nueva Raza', edicion: 'Editar Raza' },
};

export default function CatalogosPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('veterinarios');
  const [veterinarios, setVeterinarios] = useState<Veterinario[]>([]);
  const [especies, setEspecies] = useState<Especie[]>([]);
  const [razas, setRazas] = useState<Raza[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modal, setModal] = useState<{ open: boolean; id: number | null }>({ open: false, id: null });

  const [formVeterinario, setFormVeterinario] = useState({
    NombreVeterinario: '', CedulaProfesional: '', Especialidad: '', Telefono: '', CorreoElectronico: '',
  });
  const [formEspecie, setFormEspecie] = useState({ Especie: '' });
  const [formRaza, setFormRaza] = useState({ IdEspecie: '', Raza: '' });

  useEffect(() => {
    const cargarTodo = async () => {
      await Promise.all([cargarVeterinarios(), cargarEspecies(), cargarRazas()]);
      setLoading(false);
    };
    cargarTodo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cargarCatalogo = async <T,>(url: string, asignar: (filas: T[]) => void) => {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        asignar(Array.isArray(data) ? data : []);
      } else {
        console.error('Error al consultar', url, 'status:', res.status);
        asignar([]);
      }
    } catch (err) {
      console.error('Error al consultar', url, err);
      asignar([]);
    }
  };

  const cargarVeterinarios = () => cargarCatalogo<Veterinario>('/api/veterinarios', setVeterinarios);
  const cargarEspecies = () => cargarCatalogo<Especie>('/api/especies', setEspecies);
  const cargarRazas = () => cargarCatalogo<Raza>('/api/razas', setRazas);

  const recargarTab = async () => {
    if (activeTab === 'veterinarios') await cargarVeterinarios();
    else if (activeTab === 'especies') await Promise.all([cargarEspecies(), cargarRazas()]);
    else await cargarRazas();
  };

  // ── Modal: alta y edición ─────────────────────────────────────────────────

  const abrirAlta = () => {
    setFormVeterinario({ NombreVeterinario: '', CedulaProfesional: '', Especialidad: '', Telefono: '', CorreoElectronico: '' });
    setFormEspecie({ Especie: '' });
    setFormRaza({ IdEspecie: '', Raza: '' });
    setModal({ open: true, id: null });
  };

  const editarVeterinario = (v: Veterinario) => {
    setFormVeterinario({
      NombreVeterinario: v.NombreVeterinario,
      CedulaProfesional: v.CedulaProfesional ?? '',
      Especialidad: v.Especialidad ?? '',
      Telefono: v.Telefono ?? '',
      CorreoElectronico: v.CorreoElectronico ?? '',
    });
    setModal({ open: true, id: v.IdVeterinario });
  };

  const editarEspecie = (e: Especie) => {
    setFormEspecie({ Especie: e.Especie });
    setModal({ open: true, id: e.IdEspecie });
  };

  const editarRaza = (r: Raza) => {
    setFormRaza({ IdEspecie: String(r.IdEspecie), Raza: r.Raza });
    setModal({ open: true, id: r.IdRaza });
  };

  const cerrarModal = () => setModal({ open: false, id: null });

  const construirBody = (): Record<string, unknown> => {
    if (activeTab === 'veterinarios') return { ...formVeterinario };
    if (activeTab === 'especies') return { Especie: formEspecie.Especie };
    return { IdEspecie: Number(formRaza.IdEspecie), Raza: formRaza.Raza };
  };

  const guardarRegistro = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const base = RUTAS_API[activeTab];
      const res = await fetch(modal.id ? `${base}/${modal.id}` : base, {
        method: modal.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(construirBody()),
      });
      if (res.ok) {
        cerrarModal();
        await recargarTab();
      } else {
        const data = await res.json().catch(() => null);
        alert(data?.message || 'Ocurrió un error al guardar');
      }
    } catch (err) {
      console.error('Error al guardar registro:', err);
      alert('Ocurrió un error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const eliminarRegistro = async (id: number) => {
    if (!confirm('¿Seguro que deseas dar de baja este registro?')) return;
    try {
      const res = await fetch(`${RUTAS_API[activeTab]}/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await recargarTab();
      } else {
        const data = await res.json().catch(() => null);
        alert(data?.message || 'No se pudo eliminar el registro');
      }
    } catch (err) {
      console.error('Error al eliminar registro:', err);
      alert('No se pudo eliminar el registro');
    }
  };

  if (loading) return <div className="flex-center" style={{ height: '100%' }}>Cargando...</div>;

  const accionesFila = (onEditar: () => void, idEliminar: number) => (
    <div className={styles.actions}>
      <button onClick={onEditar} className={styles.editBtn} title="Editar"><Edit2 size={16} /></button>
      <button onClick={() => eliminarRegistro(idEliminar)} className={styles.deleteBtn} title="Eliminar"><Trash2 size={16} /></button>
    </div>
  );

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <BookMarked size={32} color="var(--gold)" />
          <div>
            <h1>Catálogos</h1>
            <p className={styles.subtitle}>
              Administra veterinarios, especies y razas. Los servicios se administran en Productos y Servicios.
            </p>
          </div>
        </div>
        <button className={styles.addBtn} onClick={abrirAlta}>
          <Plus size={20} /> {TITULOS[activeTab].alta}
        </button>
      </header>

      <div className={styles.tabs}>
        <button
          className={`${styles.tab} ${activeTab === 'veterinarios' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('veterinarios')}
        >
          <Stethoscope size={18} /> Veterinarios
        </button>
        <button
          className={`${styles.tab} ${activeTab === 'especies' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('especies')}
        >
          <PawPrint size={18} /> Especies
        </button>
        <button
          className={`${styles.tab} ${activeTab === 'razas' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('razas')}
        >
          <Dog size={18} /> Razas
        </button>
      </div>

      <div className={`${styles.tableWrapper} glass animate-fade`}>
        {activeTab === 'veterinarios' && (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>ID</th>
                <th>Nombre</th>
                <th>Cédula</th>
                <th>Especialidad</th>
                <th>Teléfono</th>
                <th>Correo</th>
                <th style={{ textAlign: 'right' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {veterinarios.length === 0 && (
                <tr><td colSpan={7} className={styles.emptyRow}>Sin veterinarios registrados</td></tr>
              )}
              {veterinarios.map(v => (
                <tr key={v.IdVeterinario}>
                  <td>{v.IdVeterinario}</td>
                  <td style={{ fontWeight: 600 }}>{v.NombreVeterinario}</td>
                  <td>{v.CedulaProfesional || '—'}</td>
                  <td>{v.Especialidad || '—'}</td>
                  <td>{v.Telefono || '—'}</td>
                  <td>{v.CorreoElectronico || '—'}</td>
                  <td style={{ textAlign: 'right' }}>{accionesFila(() => editarVeterinario(v), v.IdVeterinario)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'especies' && (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>ID</th>
                <th>Especie</th>
                <th style={{ textAlign: 'right' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {especies.length === 0 && (
                <tr><td colSpan={3} className={styles.emptyRow}>Sin especies registradas</td></tr>
              )}
              {especies.map(esp => (
                <tr key={esp.IdEspecie}>
                  <td>{esp.IdEspecie}</td>
                  <td style={{ fontWeight: 600 }}>{especieConEmoji(esp.Especie)}</td>
                  <td style={{ textAlign: 'right' }}>{accionesFila(() => editarEspecie(esp), esp.IdEspecie)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'razas' && (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>ID</th>
                <th>Raza</th>
                <th>Especie</th>
                <th style={{ textAlign: 'right' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {razas.length === 0 && (
                <tr><td colSpan={4} className={styles.emptyRow}>Sin razas registradas</td></tr>
              )}
              {razas.map(r => (
                <tr key={r.IdRaza}>
                  <td>{r.IdRaza}</td>
                  <td style={{ fontWeight: 600 }}>{r.Raza}</td>
                  <td>{r.Especie ? especieConEmoji(r.Especie) : '—'}</td>
                  <td style={{ textAlign: 'right' }}>{accionesFila(() => editarRaza(r), r.IdRaza)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal.open && (
        <div className={styles.modalOverlay}>
          <form onSubmit={guardarRegistro} className={`${styles.modal} glass animate-scale`}>
            <div className={styles.modalHeader}>
              <h3>{modal.id ? TITULOS[activeTab].edicion : TITULOS[activeTab].alta}</h3>
              <button type="button" onClick={cerrarModal}><X size={20} /></button>
            </div>
            <div className={styles.modalBody}>
              {activeTab === 'veterinarios' && (
                <>
                  <div className={styles.inputGroup}>
                    <label>Nombre</label>
                    <input
                      type="text"
                      value={formVeterinario.NombreVeterinario}
                      onChange={(e) => setFormVeterinario({ ...formVeterinario, NombreVeterinario: e.target.value })}
                      required
                    />
                  </div>
                  <div className={styles.inputGroup}>
                    <label>Cédula profesional</label>
                    <input
                      type="text"
                      value={formVeterinario.CedulaProfesional}
                      onChange={(e) => setFormVeterinario({ ...formVeterinario, CedulaProfesional: e.target.value })}
                    />
                  </div>
                  <div className={styles.inputGroup}>
                    <label>Especialidad</label>
                    <input
                      type="text"
                      value={formVeterinario.Especialidad}
                      onChange={(e) => setFormVeterinario({ ...formVeterinario, Especialidad: e.target.value })}
                    />
                  </div>
                  <div className={styles.inputGroup}>
                    <label>Teléfono</label>
                    <input
                      type="tel"
                      value={formVeterinario.Telefono}
                      onChange={(e) => setFormVeterinario({ ...formVeterinario, Telefono: e.target.value })}
                    />
                  </div>
                  <div className={styles.inputGroup}>
                    <label>Correo electrónico</label>
                    <input
                      type="email"
                      value={formVeterinario.CorreoElectronico}
                      onChange={(e) => setFormVeterinario({ ...formVeterinario, CorreoElectronico: e.target.value })}
                    />
                  </div>
                </>
              )}

              {activeTab === 'especies' && (
                <div className={styles.inputGroup}>
                  <label>Nombre de la especie</label>
                  <input
                    type="text"
                    value={formEspecie.Especie}
                    onChange={(e) => setFormEspecie({ Especie: e.target.value })}
                    required
                  />
                </div>
              )}

              {activeTab === 'razas' && (
                <>
                  <div className={styles.inputGroup}>
                    <label>Especie</label>
                    <select
                      value={formRaza.IdEspecie}
                      onChange={(e) => setFormRaza({ ...formRaza, IdEspecie: e.target.value })}
                      required
                    >
                      <option value="">Selecciona una especie</option>
                      {especies.map(esp => (
                        <option key={esp.IdEspecie} value={esp.IdEspecie}>{especieConEmoji(esp.Especie)}</option>
                      ))}
                    </select>
                  </div>
                  <div className={styles.inputGroup}>
                    <label>Nombre de la raza</label>
                    <input
                      type="text"
                      value={formRaza.Raza}
                      onChange={(e) => setFormRaza({ ...formRaza, Raza: e.target.value })}
                      required
                    />
                  </div>
                </>
              )}
            </div>
            <div className={styles.modalFooter}>
              <button type="button" className={styles.cancelBtn} onClick={cerrarModal}>Cancelar</button>
              <button type="submit" className={styles.saveBtn} disabled={saving}>
                <Save size={18} /> {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
