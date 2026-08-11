'use client';

import { useState, useEffect } from 'react';
import { Package, Plus, Edit2, Trash2, X, Save, Image as ImageIcon, Camera } from 'lucide-react';
import styles from '../clientes/clientes.module.css';

interface Product {
  IdProducto: number;
  Producto: string;
  Precio1: number;
  Precio2: number;
  Precio3: number;
  IdCategoria: number;
  Categoria?: string;
  Status: number;
  Multiple: number;
  ArchivoImagen: string | null;
  EsServicio: number;
}

const MAX_FOTO_BYTES = 5 * 1024 * 1024; // 5 MB (mismo límite que el API)

type FiltroTipo = 'todos' | 'servicios' | 'productos';

export default function ServicesPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<{ open: boolean; product: Product | null }>({ open: false, product: null });
  const [formData, setFormData] = useState<any>({
    Producto: '', Precio1: '', Precio2: '', Precio3: '',
    IdCategoria: '', Status: 1, Multiple: 0, ArchivoImagen: '', EsServicio: 0
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>('todos');
  const [filtroCategoria, setFiltroCategoria] = useState('');

  useEffect(() => {
    fetchProducts();
    fetchCategories();
  }, []);

  const fetchProducts = async () => {
    try {
      const res = await fetch('/api/products/manage');
      if (res.ok) {
        const data = await res.json();
        setProducts(Array.isArray(data) ? data : []);
      } else {
        console.error('Failed to fetch products/manage status:', res.status);
        setProducts([]);
      }
    } catch (err) {
      console.error('Error fetching products/manage:', err);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const res = await fetch('/api/categories');
      if (res.ok) {
        const data = await res.json();
        setCategories(Array.isArray(data) ? data : []);
      } else {
        console.error('Failed to fetch categories status:', res.status);
        setCategories([]);
      }
    } catch (err) {
      console.error('Error fetching categories:', err);
      setCategories([]);
    }
  };

  // Reduce la imagen en el navegador (máx 1280px, JPEG): normaliza formatos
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

  // Sube la imagen (comprimida en el navegador) a BD y guarda la ruta devuelta
  // (/api/fotos/<id>) en ArchivoImagen.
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
        alert('La imagen no debe pesar más de 5 MB');
        return;
      }

      const res = await fetch('/api/upload/foto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imagenBase64: dataUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.path) {
        setFormData((prev: any) => ({ ...prev, ArchivoImagen: data.path }));
      } else {
        alert(data.message || `Error al subir la imagen (HTTP ${res.status})`);
      }
    } catch (err) {
      console.error('Error subiendo imagen:', err);
      alert('Error al subir la imagen: revisa tu conexión e inténtalo de nuevo');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const method = modal.product ? 'PUT' : 'POST';
    const url = modal.product ? `/api/products/manage/${modal.product.IdProducto}` : '/api/products/manage';

    const body = {
        ...formData,
        Precio1: parseFloat(formData.Precio1) || 0,
        Precio2: parseFloat(formData.Precio2) || 0,
        Precio3: parseFloat(formData.Precio3) || 0,
        IdCategoria: parseInt(formData.IdCategoria),
        ArchivoImagen: formData.ArchivoImagen || null,
        EsServicio: formData.EsServicio ? 1 : 0
    };

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (res.ok) {
      setModal({ open: false, product: null });
      fetchProducts();
    } else {
      alert('Error al guardar');
    }
    setSaving(false);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Seguro?')) return;
    const res = await fetch(`/api/products/manage/${id}`, { method: 'DELETE' });
    if (res.ok) fetchProducts();
  };

  // Catálogo unificado: filtra activos por tipo (EsServicio) y por categoría.
  const productosFiltrados = products
    .filter(p => p.Status === 1)
    .filter(p => {
      if (filtroTipo === 'servicios') return Number(p.EsServicio) === 1;
      if (filtroTipo === 'productos') return Number(p.EsServicio) !== 1;
      return true;
    })
    .filter(p => !filtroCategoria || String(p.IdCategoria) === filtroCategoria);

  if (loading) return <div className="flex-center" style={{ height: '100%' }}>Cargando...</div>;

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <Package size={32} color="var(--gold)" />
          <div>
            <h1>Productos y Servicios</h1>
            <p className={styles.subtitle}>Catálogo unificado del punto de venta. Los servicios requieren cliente y mascota en el POS.</p>
          </div>
        </div>
        <button className={styles.addBtn} onClick={() => {
            setFormData({ Producto: '', Precio1: '', Precio2: '', Precio3: '', IdCategoria: categories[0]?.IdCategoria || '', Status: 1, Multiple: 0, ArchivoImagen: '', EsServicio: 0 });
            setModal({ open: true, product: null });
        }}>
          <Plus size={20} /> Nuevo
        </button>
      </header>

      <div className={styles.filtersRow}>
        <div className={styles.filterGroup}>
          <label htmlFor="filtroTipo">Tipo</label>
          <select id="filtroTipo" value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value as FiltroTipo)}>
            <option value="todos">Todos</option>
            <option value="servicios">Servicios</option>
            <option value="productos">Productos</option>
          </select>
        </div>
        <div className={styles.filterGroup}>
          <label htmlFor="filtroCategoria">Categoría</label>
          <select id="filtroCategoria" value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}>
            <option value="">Todas</option>
            {categories.map(c => <option key={c.IdCategoria} value={c.IdCategoria}>{c.Categoria}</option>)}
          </select>
        </div>
      </div>

      <div className={`${styles.tableWrapper} glass animate-fade`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Producto</th>
              <th>Tipo</th>
              <th>Categoría</th>
              <th>Precio Principal</th>
              <th>Estado</th>
              <th style={{ textAlign: 'right' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {productosFiltrados.map(p => (
              <tr key={p.IdProducto}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {p.ArchivoImagen ? (
                        <img src={p.ArchivoImagen} alt="" style={{ width: '32px', height: '32px', borderRadius: '4px', objectFit: 'cover' }} />
                    ) : (
                        <div style={{ width: '32px', height: '32px', borderRadius: '4px', background: 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyItems: 'center', justifyContent: 'center' }}>
                            <Package size={14} color="var(--text-muted)" />
                        </div>
                    )}
                    <span style={{ fontWeight: 600 }}>{p.Producto}</span>
                  </div>
                </td>
                <td>
                  {Number(p.EsServicio) === 1
                    ? <span className={styles.badgeServicio}>Servicio</span>
                    : <span className={styles.badgeProducto}>Producto</span>}
                </td>
                <td><span className="badge-info" style={{ fontSize: '0.7rem' }}>{p.Categoria}</span></td>
                <td style={{ fontWeight: 700 }}>${Number(p.Precio1).toFixed(2)}</td>
                <td><span className="badge-success" style={{ fontSize: '0.7rem' }}>Activo</span></td>
                <td style={{ textAlign: 'right' }}>
                  <div className={styles.actions}>
                    <button onClick={() => {
                        setFormData({ ...p, ArchivoImagen: p.ArchivoImagen || '', EsServicio: Number(p.EsServicio) === 1 ? 1 : 0 });
                        setModal({ open: true, product: p });
                    }} className={styles.editBtn}><Edit2 size={16} /></button>
                    <button onClick={() => handleDelete(p.IdProducto)} className={styles.deleteBtn}><Trash2 size={16} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal.open && (
        <div className={styles.modalOverlay}>
          <form onSubmit={handleSave} className={`${styles.modal} glass animate-scale`}>
            <div className={styles.modalHeader}>
              <h3>{modal.product ? 'Editar producto o servicio' : 'Nuevo producto o servicio'}</h3>
              <button type="button" onClick={() => setModal({ open: false, product: null })}><X size={20} /></button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.inputGroup}>
                <label>Nombre</label>
                <input type="text" value={formData.Producto} onChange={(e) => setFormData({ ...formData, Producto: e.target.value })} required />
              </div>

              <div className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  id="chkEsServicio"
                  checked={formData.EsServicio === 1}
                  onChange={(e) => setFormData({ ...formData, EsServicio: e.target.checked ? 1 : 0 })}
                />
                <label htmlFor="chkEsServicio">Es servicio (requiere cliente y mascota en el POS)</label>
              </div>

              <div className="grid-responsive" style={{ gap: '15px' }}>
                <div className={styles.inputGroup}>
                    <label>Categoría</label>
                    <select value={formData.IdCategoria} onChange={(e) => setFormData({ ...formData, IdCategoria: e.target.value })} required>
                        {categories.map(c => <option key={c.IdCategoria} value={c.IdCategoria}>{c.Categoria}</option>)}
                    </select>
                </div>
                <div className={styles.inputGroup}>
                    <label>Precio Principal ($)</label>
                    <input type="number" step="0.01" value={formData.Precio1} onChange={(e) => setFormData({ ...formData, Precio1: e.target.value })} required />
                </div>
              </div>

              <div className="grid-responsive" style={{ gap: '15px' }}>
                <div className={styles.inputGroup}>
                    <label>Precio Opcional 2 ($)</label>
                    <input type="number" step="0.01" value={formData.Precio2} onChange={(e) => setFormData({ ...formData, Precio2: e.target.value })} placeholder="0.00" />
                </div>
                <div className={styles.inputGroup}>
                    <label>Precio Opcional 3 ($)</label>
                    <input type="number" step="0.01" value={formData.Precio3} onChange={(e) => setFormData({ ...formData, Precio3: e.target.value })} placeholder="0.00" />
                </div>
              </div>

              <div className={styles.inputGroup}>
                <label>Imagen (opcional)</label>
                <div className={styles.photoRow}>
                  {formData.ArchivoImagen ? (
                    // Se muestra tal cual: soporta rutas nuevas (/api/fotos/<id>)
                    // y rutas o URLs antiguas sin romper.
                    <img src={formData.ArchivoImagen} alt="Imagen del catálogo" className={styles.photoPreview} />
                  ) : (
                    <div className={styles.photoPlaceholder}><ImageIcon size={24} /></div>
                  )}
                  <div>
                    <label className={styles.photoBtn}>
                      <Camera size={16} /> {uploading ? 'Subiendo...' : 'Subir imagen'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handlePhotoChange}
                        disabled={uploading}
                        hidden
                      />
                    </label>
                    {formData.ArchivoImagen && (
                      <button
                        type="button"
                        className={styles.removePhotoBtn}
                        onClick={() => setFormData({ ...formData, ArchivoImagen: '' })}
                        disabled={uploading}
                      >
                        <X size={14} /> Quitar
                      </button>
                    )}
                    <div className={styles.photoHint}>PNG, JPG, WEBP o GIF · máx. 5 MB</div>
                  </div>
                </div>
              </div>
            </div>
            <div className={styles.modalFooter}>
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
