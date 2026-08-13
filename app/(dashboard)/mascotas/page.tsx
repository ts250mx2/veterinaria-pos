'use client';

import { useState, useEffect } from 'react';
import { PawPrint, Plus, Search, Edit2, Trash2, X, Save, Camera } from 'lucide-react';
import { especieConEmoji } from '@/lib/especies';
import DetalleModal from '@/components/Detalle/DetalleModal';
import styles from './mascotas.module.css';

interface Mascota {
  IdMascota: number;
  IdCliente: number;
  NombreMascota: string;
  IdEspecie: number | null;
  IdRaza: number | null;
  Sexo: 'M' | 'H' | null;
  Edad: string | null;
  Peso: number | string | null;
  FechaNacimiento: string | null;
  Color: string | null;
  Esterilizado: number;
  ArchivoImagen: string | null;
  NombreCliente: string | null;
  Especie: string | null;
  Raza: string | null;
}

interface Cliente {
  IdCliente: number;
  NombreCliente: string;
  Telefono: string | null;
}

interface Especie {
  IdEspecie: number;
  Especie: string;
}

interface Raza {
  IdRaza: number;
  IdEspecie: number;
  Raza: string;
}

interface MascotaForm {
  IdCliente: number;
  NombreMascota: string;
  IdEspecie: number;
  IdRaza: number;
  Sexo: '' | 'M' | 'H';
  Edad: string;
  Peso: string;
  FechaNacimiento: string;
  Color: string;
  Esterilizado: number;
  ArchivoImagen: string;
}

const FORM_VACIO: MascotaForm = {
  IdCliente: 0,
  NombreMascota: '',
  IdEspecie: 0,
  IdRaza: 0,
  Sexo: '',
  Edad: '',
  Peso: '',
  FechaNacimiento: '',
  Color: '',
  Esterilizado: 0,
  ArchivoImagen: '',
};

const MAX_FOTO_BYTES = 5 * 1024 * 1024; // 5 MB (mismo límite que el API)
const MAX_RESULTADOS_CLIENTE = 8;

/** Sexo legible para la tabla: símbolo + texto. */
function sexoLegible(sexo: 'M' | 'H' | null): string {
  if (sexo === 'M') return '♂ Macho';
  if (sexo === 'H') return '♀ Hembra';
  return '—';
}

/** Edad aproximada calculada desde la fecha de nacimiento (fallback si no hay Edad). */
function edadDesdeNacimiento(fecha: string | null): string {
  if (!fecha) return '';
  const nacimiento = new Date(`${fecha.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(nacimiento.getTime())) return '';

  const hoy = new Date();
  let meses = (hoy.getFullYear() - nacimiento.getFullYear()) * 12 + (hoy.getMonth() - nacimiento.getMonth());
  if (hoy.getDate() < nacimiento.getDate()) meses -= 1;
  if (meses < 0) return '';
  if (meses < 12) return `${meses} ${meses === 1 ? 'mes' : 'meses'}`;

  const anios = Math.floor(meses / 12);
  return `${anios} ${anios === 1 ? 'año' : 'años'}`;
}

/** Peso legible en kg; los DECIMAL de MySQL llegan como string. */
function pesoLegible(peso: number | string | null): string {
  if (peso === null || peso === undefined || peso === '') return '—';
  const num = Number(peso);
  return Number.isFinite(num) ? `${num.toFixed(1)} kg` : '—';
}

export default function MascotasPage() {
  const [mascotas, setMascotas] = useState<Mascota[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [especies, setEspecies] = useState<Especie[]>([]);
  const [razas, setRazas] = useState<Raza[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [especieFilter, setEspecieFilter] = useState('');
  const [modal, setModal] = useState<{ open: boolean; mascota: Mascota | null }>({ open: false, mascota: null });
  // Ficha de detalle: id de la mascota cuyo historial, citas y ventas se muestran.
  const [fichaMascota, setFichaMascota] = useState<number | null>(null);
  const [formData, setFormData] = useState<MascotaForm>(FORM_VACIO);
  const [clienteSearch, setClienteSearch] = useState('');
  const [showClienteList, setShowClienteList] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showNuevaRaza, setShowNuevaRaza] = useState(false);
  const [nuevaRaza, setNuevaRaza] = useState('');
  const [savingRaza, setSavingRaza] = useState(false);

  useEffect(() => {
    fetchMascotas();
    fetchCatalogos();
  }, []);

  const fetchMascotas = async () => {
    try {
      const res = await fetch('/api/mascotas');
      if (res.ok) {
        const data = await res.json();
        setMascotas(Array.isArray(data) ? data : []);
      } else {
        console.error('Failed to fetch mascotas status:', res.status);
        setMascotas([]);
      }
    } catch (err) {
      console.error('Error fetching mascotas:', err);
      setMascotas([]);
    } finally {
      setLoading(false);
    }
  };

  // Catálogos de apoyo del modal: dueños, especies y razas.
  const fetchCatalogos = async () => {
    try {
      const [resClientes, resEspecies, resRazas] = await Promise.all([
        fetch('/api/clientes'),
        fetch('/api/especies'),
        fetch('/api/razas'),
      ]);
      if (resClientes.ok) {
        const data = await resClientes.json();
        setClientes(Array.isArray(data) ? data : []);
      }
      if (resEspecies.ok) {
        const data = await resEspecies.json();
        setEspecies(Array.isArray(data) ? data : []);
      }
      if (resRazas.ok) {
        const data = await resRazas.json();
        setRazas(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching catálogos:', err);
    }
  };

  // Filtro en cliente: por nombre de mascota o dueño, y por especie.
  const term = searchTerm.trim().toLowerCase();
  const filteredMascotas = mascotas.filter(m => {
    const matchTexto = !term ||
      m.NombreMascota.toLowerCase().includes(term) ||
      (m.NombreCliente || '').toLowerCase().includes(term);
    const matchEspecie = !especieFilter || m.IdEspecie === Number(especieFilter);
    return matchTexto && matchEspecie;
  });

  // Lista del selector de dueño filtrada por lo tecleado.
  const clientesFiltrados = clientes
    .filter(c => c.NombreCliente.toLowerCase().includes(clienteSearch.trim().toLowerCase()))
    .slice(0, MAX_RESULTADOS_CLIENTE);

  // Razas dependientes de la especie elegida en el formulario.
  const razasDeEspecie = razas.filter(r => r.IdEspecie === formData.IdEspecie);

  // Alta rápida de raza desde el modal: la crea para la especie seleccionada
  // y la deja elegida en el formulario.
  const guardarNuevaRaza = async () => {
    const nombre = nuevaRaza.trim();
    if (!nombre || !formData.IdEspecie || savingRaza) return;
    setSavingRaza(true);
    try {
      const res = await fetch('/api/razas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ IdEspecie: formData.IdEspecie, Raza: nombre }),
      });
      const data = await res.json();
      if (res.ok && data.id) {
        const resRazas = await fetch('/api/razas');
        if (resRazas.ok) {
          const lista = await resRazas.json();
          setRazas(Array.isArray(lista) ? lista : []);
        }
        setFormData(prev => ({ ...prev, IdRaza: data.id }));
        setNuevaRaza('');
        setShowNuevaRaza(false);
      } else {
        alert(data.message || 'No se pudo crear la raza');
      }
    } catch {
      alert('No se pudo crear la raza');
    } finally {
      setSavingRaza(false);
    }
  };

  const handleOpenModal = (mascota: Mascota | null = null) => {
    if (mascota) {
      setFormData({
        IdCliente: mascota.IdCliente,
        NombreMascota: mascota.NombreMascota,
        IdEspecie: mascota.IdEspecie || 0,
        IdRaza: mascota.IdRaza || 0,
        Sexo: mascota.Sexo || '',
        Edad: mascota.Edad || '',
        Peso: mascota.Peso !== null && mascota.Peso !== undefined ? String(mascota.Peso) : '',
        FechaNacimiento: mascota.FechaNacimiento ? mascota.FechaNacimiento.slice(0, 10) : '',
        Color: mascota.Color || '',
        Esterilizado: mascota.Esterilizado ? 1 : 0,
        ArchivoImagen: mascota.ArchivoImagen || '',
      });
      setClienteSearch(mascota.NombreCliente || '');
    } else {
      setFormData(FORM_VACIO);
      setClienteSearch('');
    }
    setShowClienteList(false);
    setModal({ open: true, mascota });
  };

  const handleCloseModal = () => {
    setModal({ open: false, mascota: null });
    setShowClienteList(false);
  };

  const handleSelectCliente = (cliente: Cliente) => {
    setFormData(prev => ({ ...prev, IdCliente: cliente.IdCliente }));
    setClienteSearch(cliente.NombreCliente);
    setShowClienteList(false);
  };

  // Reduce la foto en el navegador (máx 1280px, JPEG): normaliza formatos
  // que el servidor no acepta (HEIC, BMP...) y evita subir fotos de celular
  // de varios MB — el resultado típico pesa unos cientos de KB.
  const comprimirImagen = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new window.Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const LADO_MAX = 1280;
        const escala = Math.min(1, LADO_MAX / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * escala));
        canvas.height = Math.max(1, Math.round(img.height * escala));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas no disponible'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('No se pudo decodificar la imagen'));
      };
      img.src = url;
    });

  // Sube la foto (comprimida en el navegador) y guarda la ruta devuelta.
  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('El archivo debe ser una imagen');
      return;
    }

    setUploading(true);
    try {
      let dataUrl: string;
      try {
        dataUrl = await comprimirImagen(file);
      } catch {
        // Si el navegador no puede decodificarla, se envía tal cual y el
        // servidor decide (respeta el límite de 5 MB).
        dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
          reader.readAsDataURL(file);
        });
      }

      // El data URL infla ~33%: estimar los bytes reales antes de enviar.
      const bytesEstimados = Math.ceil((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75);
      if (bytesEstimados > MAX_FOTO_BYTES) {
        alert('La foto no debe pesar más de 5 MB');
        return;
      }

      const res = await fetch('/api/upload/mascota', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imagenBase64: dataUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.path) {
        setFormData(prev => ({ ...prev, ArchivoImagen: data.path }));
      } else {
        alert(data.message || `Error al subir la foto (HTTP ${res.status})`);
      }
    } catch (err) {
      console.error('Error subiendo foto:', err);
      alert('Error al subir la foto: revisa tu conexión e inténtalo de nuevo');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.IdCliente) {
      alert('Selecciona el dueño de la mascota');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        IdCliente: formData.IdCliente,
        NombreMascota: formData.NombreMascota.trim(),
        IdEspecie: formData.IdEspecie || null,
        IdRaza: formData.IdRaza || null,
        Sexo: formData.Sexo || null,
        Edad: formData.Edad.trim() || null,
        Peso: formData.Peso === '' ? null : Number(formData.Peso),
        FechaNacimiento: formData.FechaNacimiento || null,
        Color: formData.Color.trim() || null,
        Esterilizado: formData.Esterilizado,
        ArchivoImagen: formData.ArchivoImagen || null,
      };

      const method = modal.mascota ? 'PUT' : 'POST';
      const url = modal.mascota ? `/api/mascotas/${modal.mascota.IdMascota}` : '/api/mascotas';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        handleCloseModal();
        fetchMascotas();
      } else {
        const data = await res.json();
        alert(data.message || 'Error al guardar la mascota');
      }
    } catch (err) {
      console.error('Error guardando mascota:', err);
      alert('Error al guardar la mascota');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (mascota: Mascota) => {
    if (!confirm(`¿Eliminar a "${mascota.NombreMascota}"? Se dará de baja del catálogo.`)) return;
    try {
      const res = await fetch(`/api/mascotas/${mascota.IdMascota}`, { method: 'DELETE' });
      if (res.ok) {
        fetchMascotas();
      } else {
        const data = await res.json();
        alert(data.message || 'No se pudo eliminar la mascota');
      }
    } catch (err) {
      console.error('Error eliminando mascota:', err);
      alert('No se pudo eliminar la mascota');
    }
  };

  if (loading) return <div className="flex-center" style={{ height: '100%' }}>Cargando mascotas...</div>;

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <PawPrint size={32} color="var(--gold)" />
          <div>
            <h1>Mascotas</h1>
            <p className={styles.subtitle}>Catálogo de pacientes de la clínica</p>
          </div>
        </div>
        <button className={styles.addBtn} onClick={() => handleOpenModal()}>
          <Plus size={20} /> Nueva Mascota
        </button>
      </header>

      <div className={styles.filtersRow}>
        <div className={`${styles.searchBox} glass`}>
          <Search size={18} className={styles.searchIcon} />
          <input
            type="text"
            placeholder="Buscar por mascota o dueño..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <select
          className={styles.especieFilter}
          value={especieFilter}
          onChange={(e) => setEspecieFilter(e.target.value)}
          aria-label="Filtrar por especie"
        >
          <option value="">Todas las especies</option>
          {especies.map(e => (
            <option key={e.IdEspecie} value={e.IdEspecie}>{especieConEmoji(e.Especie)}</option>
          ))}
        </select>
      </div>

      <div className={`${styles.tableWrapper} glass animate-fade`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Foto</th>
              <th>Nombre</th>
              <th>Dueño</th>
              <th>Especie / Raza</th>
              <th>Sexo</th>
              <th>Edad</th>
              <th>Peso</th>
              <th>Esterilizado</th>
              <th style={{ textAlign: 'right' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filteredMascotas.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                  No se encontraron mascotas
                </td>
              </tr>
            ) : (
              filteredMascotas.map(m => (
                <tr
                  key={m.IdMascota}
                  className={styles.filaClicable}
                  onClick={() => setFichaMascota(m.IdMascota)}
                  title="Ver ficha completa: historial, citas y ventas"
                >
                  <td>
                    {m.ArchivoImagen ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.ArchivoImagen} alt={m.NombreMascota} className={styles.thumb} />
                    ) : (
                      <div className={styles.thumbPlaceholder}><PawPrint size={18} /></div>
                    )}
                  </td>
                  <td className={styles.petName}>{m.NombreMascota}</td>
                  <td>{m.NombreCliente || '—'}</td>
                  <td>
                    {m.Especie ? especieConEmoji(m.Especie) : '—'}
                    {m.Raza && <div className={styles.subText}>{m.Raza}</div>}
                  </td>
                  <td>{sexoLegible(m.Sexo)}</td>
                  <td>{m.Edad || edadDesdeNacimiento(m.FechaNacimiento) || '—'}</td>
                  <td>{pesoLegible(m.Peso)}</td>
                  <td>
                    <span className={m.Esterilizado ? styles.badgeYes : styles.badgeNo}>
                      {m.Esterilizado ? 'Sí' : 'No'}
                    </span>
                  </td>
                  {/* Los botones detienen la propagación para no abrir la ficha. */}
                  <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                    <div className={styles.actions}>
                      <button onClick={() => handleOpenModal(m)} className={styles.editBtn} title="Editar">
                        <Edit2 size={16} />
                      </button>
                      <button onClick={() => handleDelete(m)} className={styles.deleteBtn} title="Eliminar">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {fichaMascota !== null && (
        <DetalleModal
          ambitoInicial={{ tipo: 'mascota', id: fichaMascota }}
          onCerrar={() => setFichaMascota(null)}
        />
      )}

      {modal.open && (
        <div className={styles.modalOverlay}>
          <form onSubmit={handleSave} className={`${styles.modal} glass animate-scale`}>
            <div className={styles.modalHeader}>
              <h3>{modal.mascota ? 'Editar Mascota' : 'Nueva Mascota'}</h3>
              <button type="button" onClick={handleCloseModal}><X size={20} /></button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.inputGroup}>
                <label>Dueño *</label>
                <div className={styles.clienteSelect}>
                  <input
                    type="text"
                    placeholder="Escribe para buscar al cliente..."
                    value={clienteSearch}
                    onChange={(e) => {
                      setClienteSearch(e.target.value);
                      // Al teclear se invalida la selección anterior.
                      setFormData(prev => ({ ...prev, IdCliente: 0 }));
                      setShowClienteList(true);
                    }}
                    onFocus={() => setShowClienteList(true)}
                    onBlur={() => setTimeout(() => setShowClienteList(false), 150)}
                    autoFocus={!modal.mascota}
                  />
                  {showClienteList && (
                    <div className={styles.clienteList}>
                      {clientesFiltrados.length === 0 ? (
                        <div className={styles.clienteEmpty}>Sin clientes que coincidan</div>
                      ) : (
                        clientesFiltrados.map(c => (
                          <button
                            key={c.IdCliente}
                            type="button"
                            className={styles.clienteItem}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleSelectCliente(c)}
                          >
                            <span>{c.NombreCliente}</span>
                            {c.Telefono && <span className={styles.subText}>{c.Telefono}</span>}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
                {formData.IdCliente > 0 && (
                  <span className={styles.selectedHint}>✓ Cliente seleccionado</span>
                )}
              </div>

              <div className={styles.inputGroup}>
                <label>Nombre de la mascota *</label>
                <input
                  type="text"
                  value={formData.NombreMascota}
                  onChange={(e) => setFormData({ ...formData, NombreMascota: e.target.value })}
                  required
                  maxLength={255}
                />
              </div>

              <div className={styles.formRow}>
                <div className={styles.inputGroup}>
                  <label>Especie</label>
                  <select
                    value={formData.IdEspecie || ''}
                    onChange={(e) => setFormData({ ...formData, IdEspecie: Number(e.target.value) || 0, IdRaza: 0 })}
                  >
                    <option value="">Sin especificar</option>
                    {especies.map(es => (
                      <option key={es.IdEspecie} value={es.IdEspecie}>{especieConEmoji(es.Especie)}</option>
                    ))}
                  </select>
                </div>
                <div className={styles.inputGroup}>
                  <div className={styles.labelRow}>
                    <label>Raza</label>
                    {formData.IdEspecie > 0 && (
                      <button
                        type="button"
                        className={styles.linkBtn}
                        onClick={() => { setShowNuevaRaza(v => !v); setNuevaRaza(''); }}
                      >
                        {showNuevaRaza ? 'Cancelar' : '+ Nueva raza'}
                      </button>
                    )}
                  </div>
                  <select
                    value={formData.IdRaza || ''}
                    onChange={(e) => setFormData({ ...formData, IdRaza: Number(e.target.value) || 0 })}
                    disabled={!formData.IdEspecie}
                  >
                    <option value="">{formData.IdEspecie ? 'Sin especificar' : 'Elige una especie primero'}</option>
                    {razasDeEspecie.map(r => (
                      <option key={r.IdRaza} value={r.IdRaza}>{r.Raza}</option>
                    ))}
                  </select>
                  {showNuevaRaza && (
                    <div className={styles.nuevaRazaRow}>
                      <input
                        type="text"
                        placeholder="Nombre de la nueva raza"
                        value={nuevaRaza}
                        onChange={(e) => setNuevaRaza(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); guardarNuevaRaza(); }
                        }}
                        autoFocus
                      />
                      <button
                        type="button"
                        className={styles.nuevaRazaBtn}
                        onClick={guardarNuevaRaza}
                        disabled={!nuevaRaza.trim() || savingRaza}
                      >
                        {savingRaza ? 'Guardando...' : 'Agregar'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className={styles.formRow}>
                <div className={styles.inputGroup}>
                  <label>Sexo</label>
                  <select
                    value={formData.Sexo}
                    onChange={(e) => setFormData({ ...formData, Sexo: e.target.value as '' | 'M' | 'H' })}
                  >
                    <option value="">Sin especificar</option>
                    <option value="M">♂ Macho</option>
                    <option value="H">♀ Hembra</option>
                  </select>
                </div>
                <div className={styles.inputGroup}>
                  <label>Fecha de nacimiento</label>
                  <input
                    type="date"
                    value={formData.FechaNacimiento}
                    onChange={(e) => setFormData({ ...formData, FechaNacimiento: e.target.value })}
                  />
                </div>
              </div>

              <div className={styles.formRow}>
                <div className={styles.inputGroup}>
                  <label>Edad (texto libre)</label>
                  <input
                    type="text"
                    placeholder="Ej. 3 años, 8 meses"
                    value={formData.Edad}
                    onChange={(e) => setFormData({ ...formData, Edad: e.target.value })}
                    maxLength={30}
                  />
                </div>
                <div className={styles.inputGroup}>
                  <label>Peso (kg)</label>
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    placeholder="Ej. 4.5"
                    value={formData.Peso}
                    onChange={(e) => setFormData({ ...formData, Peso: e.target.value })}
                  />
                </div>
              </div>

              <div className={styles.formRow}>
                <div className={styles.inputGroup}>
                  <label>Color</label>
                  <input
                    type="text"
                    placeholder="Ej. Café con blanco"
                    value={formData.Color}
                    onChange={(e) => setFormData({ ...formData, Color: e.target.value })}
                    maxLength={100}
                  />
                </div>
                <div className={styles.checkboxRow}>
                  <input
                    type="checkbox"
                    id="chkEsterilizado"
                    checked={formData.Esterilizado === 1}
                    onChange={(e) => setFormData({ ...formData, Esterilizado: e.target.checked ? 1 : 0 })}
                  />
                  <label htmlFor="chkEsterilizado">Esterilizado(a)</label>
                </div>
              </div>

              <div className={styles.inputGroup}>
                <label>Foto</label>
                <div className={styles.photoRow}>
                  {formData.ArchivoImagen ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={formData.ArchivoImagen} alt="Foto de la mascota" className={styles.photoPreview} />
                  ) : (
                    <div className={styles.photoPlaceholder}><PawPrint size={24} /></div>
                  )}
                  <div>
                    <label className={styles.photoBtn}>
                      <Camera size={16} /> {uploading ? 'Subiendo...' : 'Subir foto'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handlePhotoChange}
                        disabled={uploading}
                        hidden
                      />
                    </label>
                    <div className={styles.photoHint}>PNG, JPG, WEBP o GIF · máx. 5 MB</div>
                  </div>
                </div>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <button type="button" className={styles.cancelBtn} onClick={handleCloseModal}>
                Cancelar
              </button>
              <button type="submit" className={styles.saveBtn} disabled={saving || uploading}>
                <Save size={18} /> {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
