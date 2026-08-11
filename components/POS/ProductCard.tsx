'use client';

import styles from './ProductCard.module.css';

interface Product {
  IdProducto: number;
  Producto: string;
  Precio1: number;
  Precio2: number;
  Precio3: number;
  Multiple: number;
  IdCategoria: number;
  Categoria?: string;
  EsExtra?: number;
  EsServicio?: number;
  ArchivoImagen?: string | null;
}

interface Props {
  product: Product;
  onSelect: (p: Product) => void;
  disabled?: boolean;
  /** Bloquea los servicios mientras no haya cliente y mascota seleccionados. */
  serviceLocked?: boolean;
}

export default function ProductCard({ product, onSelect, disabled, serviceLocked }: Props) {
  const hasImage = !!product.ArchivoImagen;
  const isService = product.EsServicio === 1;
  const isDisabled = !!disabled || (isService && !!serviceLocked);
  const lockHint = !disabled && isService && serviceLocked
    ? 'Selecciona cliente y mascota para agregar servicios'
    : undefined;

  return (
    <button
      className={`${styles.card} ${isDisabled ? styles.disabled : ''}`}
      onClick={() => !isDisabled && onSelect(product)}
      disabled={isDisabled}
      title={lockHint}
    >
      <div className={styles.imageWrap}>
        {hasImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.ArchivoImagen!} alt={product.Producto} className={styles.image} />
        ) : (
          <div className={styles.initial}>{product.Producto.charAt(0)}</div>
        )}
        {isService && <span className={styles.serviceBadge}>Servicio</span>}
        {product.EsExtra === 1 && <span className={styles.extraBadge}>Extra</span>}
      </div>
      <div className={styles.info}>
        <p className={styles.name}>{product.Producto}</p>
        <p className={styles.price}>${Number(product.Precio1).toFixed(2)}</p>
      </div>
    </button>
  );
}
