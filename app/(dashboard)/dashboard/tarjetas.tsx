'use client';

import type { ReactNode } from 'react';
import { ChevronRight, List, type LucideIcon } from 'lucide-react';
import styles from './dashboard.module.css';

/**
 * Tarjetas del dashboard. Las de KPI y alerta son botones: al pulsarlas abren
 * el modal con los renglones que explican su número; las de gráfica exponen el
 * mismo drill-down con el botón «Ver detalle» de su encabezado.
 */

interface PropsTarjetaKpi {
  Icono: LucideIcon;
  color: string;
  fondo: string;
  etiqueta: string;
  valor: string;
  sub: string;
  /** Clase de variante (alerta, gasto, balance...) aplicada a la tarjeta. */
  variante?: string;
  onDetalle: () => void;
}

export function TarjetaKpi({ Icono, color, fondo, etiqueta, valor, sub, variante = '', onDetalle }: PropsTarjetaKpi) {
  return (
    <button
      type="button"
      className={`${styles.kpiCard} ${styles.tarjetaClicable} glass ${variante}`}
      onClick={onDetalle}
      title={`Ver detalle de ${etiqueta}`}
      aria-label={`Ver detalle de ${etiqueta}`}
    >
      <span className={styles.kpiIcon} style={{ background: fondo, color }}>
        <Icono size={22} />
      </span>
      <span className={styles.kpiInfo}>
        <span className={styles.kpiLabel}>{etiqueta}</span>
        <span className={styles.kpiValue}>{valor}</span>
        <span className={styles.kpiSub}>{sub}</span>
      </span>
      <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
    </button>
  );
}

interface PropsTarjetaAlerta {
  Icono: LucideIcon;
  color: string;
  etiqueta: string;
  valor: string;
  activa: boolean;
  onDetalle: () => void;
}

export function TarjetaAlerta({ Icono, color, etiqueta, valor, activa, onDetalle }: PropsTarjetaAlerta) {
  return (
    <button
      type="button"
      className={`${styles.alertCard} ${styles.tarjetaClicable} glass ${activa ? styles.alertActiva : ''}`}
      onClick={onDetalle}
      title={`Ver detalle de ${etiqueta}`}
      aria-label={`Ver detalle de ${etiqueta}`}
    >
      <Icono size={18} color={color} />
      <span className={styles.alertLabel}>{etiqueta}</span>
      <span className={styles.alertValue}>{valor}</span>
      <ChevronRight size={16} className={styles.chevron} aria-hidden="true" />
    </button>
  );
}

interface PropsTarjetaGrafica {
  titulo: string;
  sub: string;
  /** Sin callback la tarjeta no ofrece drill-down. */
  onDetalle?: () => void;
  children: ReactNode;
}

export function TarjetaGrafica({ titulo, sub, onDetalle, children }: PropsTarjetaGrafica) {
  return (
    <div className={`${styles.chartCard} glass`}>
      <div className={styles.chartHeader}>
        <div>
          <h3 className={styles.chartTitle}>{titulo}</h3>
          <p className={styles.chartSub}>{sub}</p>
        </div>
        {onDetalle && (
          <button
            type="button"
            className={styles.detalleBtn}
            onClick={onDetalle}
            aria-label={`Ver detalle de ${titulo}`}
          >
            <List size={14} /> Ver detalle
          </button>
        )}
      </div>
      <div className={styles.chartBody}>{children}</div>
    </div>
  );
}
