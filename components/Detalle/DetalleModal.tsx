'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  X, ArrowLeft, PawPrint, Stethoscope, CalendarDays, ShoppingBag,
  Phone, Mail, MapPin, User,
} from 'lucide-react';
import { especieConEmoji } from '@/lib/especies';
import { fmtMoneda, fmtFechaCorta, fmtFechaIso } from '@/lib/formato';
import { TablaCitas, TablaVentas, ListaHistorial, RejillaMascotas } from './tablas';
import type { DetalleMascota, DetalleCliente, Resumen } from './tipos';
import styles from './detalle.module.css';

/**
 * Ficha de detalle de una mascota o un cliente: historial clínico, citas y
 * ventas en un solo modal.
 *
 * Navega entre fichas sin cerrarse (de un cliente a una de sus mascotas, o de
 * una mascota a su dueño) manteniendo una pila interna, así que el botón de
 * volver regresa a la ficha anterior.
 */

export interface Ambito {
  tipo: 'mascota' | 'cliente';
  id: number;
}

type Pestania = 'mascotas' | 'historial' | 'citas' | 'ventas';

interface PestaniaDef {
  id: Pestania;
  etiqueta: string;
  Icono: typeof PawPrint;
  conteo: number;
}

/** Pestaña inicial de cada tipo de ficha. */
const PESTANIA_INICIAL: Record<Ambito['tipo'], Pestania> = {
  mascota: 'historial',
  cliente: 'mascotas',
};

/** Sexo legible con símbolo. */
function sexoLegible(sexo: 'M' | 'H' | null): string {
  if (sexo === 'M') return '♂ Macho';
  if (sexo === 'H') return '♀ Hembra';
  return '';
}

/** Indicadores del encabezado; `alerta` resalta el pendiente de pago. */
function TiraResumen({ items }: { items: { label: string; valor: string; clase?: string }[] }) {
  return (
    <div className={styles.resumen}>
      {items.map((item) => (
        <div key={item.label} className={styles.resumenItem}>
          <span className={styles.resumenLabel}>{item.label}</span>
          <span className={`${styles.resumenValor} ${item.clase ?? ''}`}>{item.valor}</span>
        </div>
      ))}
    </div>
  );
}

/** Indicadores comunes a las dos fichas. */
function itemsComunes(resumen: Resumen) {
  return [
    { label: 'Citas', valor: String(resumen.totalCitas) },
    { label: 'Visitas clínicas', valor: String(resumen.totalVisitas) },
    { label: 'Ventas', valor: String(resumen.totalVentas) },
    { label: 'Total vendido', valor: fmtMoneda(resumen.montoVentas), clase: styles.resumenAcento },
    {
      label: 'Pendiente de pago',
      valor: fmtMoneda(resumen.montoPendiente),
      clase: resumen.montoPendiente > 0 ? styles.resumenAlerta : undefined,
    },
  ];
}

export default function DetalleModal({ ambitoInicial, onCerrar }: {
  ambitoInicial: Ambito;
  onCerrar: () => void;
}) {
  const [pila, setPila] = useState<Ambito[]>([ambitoInicial]);
  const [pestania, setPestania] = useState<Pestania>(PESTANIA_INICIAL[ambitoInicial.tipo]);
  const [datos, setDatos] = useState<DetalleMascota | DetalleCliente | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const ambito = pila[pila.length - 1];

  const cargar = useCallback(async (actual: Ambito, signal: AbortSignal) => {
    setCargando(true);
    setError('');
    setDatos(null);
    try {
      const recurso = actual.tipo === 'mascota' ? 'mascotas' : 'clientes';
      const res = await fetch(`/api/${recurso}/${actual.id}/detalle`, { signal });
      const cuerpo = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(cuerpo?.message ?? 'No se pudo cargar la ficha');
      }
      setDatos(cuerpo);
    } catch (e: unknown) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      setError(e instanceof Error ? e.message : 'Error de conexión al cargar la ficha');
    } finally {
      if (!signal.aborted) setCargando(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    cargar(ambito, controller.signal);
    return () => controller.abort();
  }, [ambito, cargar]);

  // Cerrar con Escape, como el resto de los modales del sistema.
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [onCerrar]);

  /** Abre otra ficha encima de la actual y deja lista la pestaña por defecto. */
  const abrirFicha = (destino: Ambito) => {
    setPestania(PESTANIA_INICIAL[destino.tipo]);
    setPila((previa) => [...previa, destino]);
  };

  const volver = () => {
    if (pila.length <= 1) return;
    const anterior = pila[pila.length - 2];
    setPestania(PESTANIA_INICIAL[anterior.tipo]);
    setPila((previa) => previa.slice(0, -1));
  };

  const esMascota = ambito.tipo === 'mascota';
  const detalleMascota = esMascota ? (datos as DetalleMascota | null) : null;
  const detalleCliente = esMascota ? null : (datos as DetalleCliente | null);

  const pestanias: PestaniaDef[] = datos
    ? [
        ...(detalleCliente
          ? [{ id: 'mascotas' as const, etiqueta: 'Mascotas', Icono: PawPrint, conteo: detalleCliente.mascotas.length }]
          : []),
        { id: 'historial', etiqueta: 'Historial clínico', Icono: Stethoscope, conteo: datos.historial.length },
        { id: 'citas', etiqueta: 'Citas', Icono: CalendarDays, conteo: datos.citas.length },
        { id: 'ventas', etiqueta: 'Ventas', Icono: ShoppingBag, conteo: datos.ventas.length },
      ]
    : [];

  const mascota = detalleMascota?.mascota;
  const cliente = detalleCliente?.cliente;

  const titulo = mascota?.NombreMascota ?? cliente?.NombreCliente ?? 'Ficha';
  const resumen = datos?.resumen;

  const itemsResumen = resumen
    ? esMascota
      ? [
          ...itemsComunes(resumen),
          { label: 'Próximo refuerzo', valor: fmtFechaIso(resumen.proximoRefuerzo) },
        ]
      : [
          { label: 'Mascotas', valor: String(detalleCliente?.mascotas.length ?? 0) },
          ...itemsComunes(resumen),
        ]
    : [];

  return (
    <div
      className={styles.overlay}
      onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}
    >
      <div className={`${styles.modal} animate-scale`} role="dialog" aria-modal="true" aria-label={`Ficha de ${titulo}`}>
        <header className={styles.header}>
          {pila.length > 1 && (
            <button type="button" className={styles.closeBtn} onClick={volver} title="Volver a la ficha anterior">
              <ArrowLeft size={18} />
            </button>
          )}

          {mascota?.ArchivoImagen ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mascota.ArchivoImagen} alt={titulo} className={styles.avatar} />
          ) : (
            <span className={styles.avatarPlaceholder}>
              {esMascota ? <PawPrint size={26} /> : titulo.charAt(0).toUpperCase()}
            </span>
          )}

          <div className={styles.headerInfo}>
            <h2 className={styles.headerTitle}>
              {titulo}
              {mascota && Number(mascota.Status) !== 1 && (
                <span className={`${styles.badge} ${styles.badgeNeutro}`}>Inactiva</span>
              )}
            </h2>

            <div className={styles.headerSub}>
              {mascota && (
                <>
                  {mascota.Especie && <span>{especieConEmoji(mascota.Especie)}</span>}
                  {mascota.Raza && <span>{mascota.Raza}</span>}
                  {sexoLegible(mascota.Sexo) && <span>{sexoLegible(mascota.Sexo)}</span>}
                  {mascota.Edad && <span>{mascota.Edad}</span>}
                  {mascota.Peso != null && mascota.Peso !== '' && (
                    <span>{Number(mascota.Peso).toFixed(1)} kg</span>
                  )}
                  {mascota.NombreCliente && (
                    <button
                      type="button"
                      className={`${styles.badge} ${styles.badgeTeal}`}
                      onClick={() => abrirFicha({ tipo: 'cliente', id: mascota.IdCliente })}
                      title="Ver la ficha del dueño"
                    >
                      <User size={11} /> {mascota.NombreCliente}
                    </button>
                  )}
                </>
              )}

              {cliente && (
                <>
                  {cliente.Telefono && <span><Phone size={12} /> {cliente.Telefono}</span>}
                  {cliente.CorreoElectronico && <span><Mail size={12} /> {cliente.CorreoElectronico}</span>}
                  {cliente.Direccion && <span><MapPin size={12} /> {cliente.Direccion}</span>}
                  {cliente.FechaRegistro && <span>Alta: {fmtFechaCorta(cliente.FechaRegistro)}</span>}
                </>
              )}
            </div>
          </div>

          <button type="button" className={styles.closeBtn} onClick={onCerrar} aria-label="Cerrar ficha">
            <X size={20} />
          </button>
        </header>

        {error && <div className={styles.error}>{error}</div>}

        {resumen && <TiraResumen items={itemsResumen} />}

        {pestanias.length > 0 && (
          <nav className={styles.tabs} role="tablist" aria-label="Secciones de la ficha">
            {pestanias.map(({ id, etiqueta, Icono, conteo }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={pestania === id}
                className={`${styles.tab} ${pestania === id ? styles.tabActiva : ''}`}
                onClick={() => setPestania(id)}
              >
                <Icono size={15} /> {etiqueta}
                <span className={styles.tabConteo}>{conteo}</span>
              </button>
            ))}
          </nav>
        )}

        <div className={styles.body}>
          {cargando ? (
            <div className={styles.estado}>Cargando ficha...</div>
          ) : !datos ? (
            !error && <div className={styles.estado}>Sin información para mostrar</div>
          ) : (
            <>
              {pestania === 'mascotas' && detalleCliente && (
                <RejillaMascotas
                  mascotas={detalleCliente.mascotas}
                  onSeleccionar={(idMascota) => abrirFicha({ tipo: 'mascota', id: idMascota })}
                />
              )}
              {pestania === 'historial' && (
                <ListaHistorial visitas={datos.historial} mostrarMascota={!esMascota} />
              )}
              {pestania === 'citas' && (
                <TablaCitas citas={datos.citas} mostrarMascota={!esMascota} />
              )}
              {pestania === 'ventas' && (
                <TablaVentas ventas={datos.ventas} mostrarMascota={!esMascota} />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
