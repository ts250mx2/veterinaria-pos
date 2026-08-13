'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import type {
  ColumnaDetalle, RespuestaDetalle, TipoColumna, TipoDetalle, ValorCelda,
} from '@/lib/dashboard-detalle';
import styles from './dashboard.module.css';
import { SUBDETALLES } from './subdetalles';
import type { RangoFechas } from './tipos';
import { aFechaHoraLegible, aFechaLegible, etiquetaDeRango, fmt, fmtNumero } from './utiles';

/** Nivel abierto del drill-down: la tarjeta original o un renglón de ella. */
export interface DetalleAbierto {
  tipo: TipoDetalle;
  titulo: string;
  subtitulo: string;
  /** Renglón que se abrió (día, categoría, servicio o estado); vacío en el nivel 1. */
  clave?: string;
}

const TIPOS_NUMERICOS: TipoColumna[] = ['numero', 'moneda', 'porcentaje'];

/** Formatea una celda según el tipo declarado por el endpoint. */
function formatearCelda(valor: ValorCelda, tipo: TipoColumna = 'texto'): string {
  if (valor === null || valor === '') return '—';
  switch (tipo) {
    case 'moneda': return fmt(Number(valor));
    case 'numero': return fmtNumero(Number(valor));
    case 'porcentaje': return `${Number(valor).toFixed(1)}%`;
    case 'fecha': return aFechaLegible(String(valor));
    case 'fechaHora': return aFechaHoraLegible(String(valor));
    default: return String(valor);
  }
}

const esNumerica = (columna: ColumnaDetalle) => TIPOS_NUMERICOS.includes(columna.tipo ?? 'texto');

export default function ModalDetalle({ detalle, rango, onCerrar }: {
  detalle: DetalleAbierto;
  rango: RangoFechas;
  onCerrar: () => void;
}) {
  // Pila de navegación: el último elemento es el nivel visible.
  const [pila, setPila] = useState<DetalleAbierto[]>([detalle]);
  const [datos, setDatos] = useState<RespuestaDetalle | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const botonCerrar = useRef<HTMLButtonElement>(null);
  const cuerpo = useRef<HTMLDivElement>(null);

  const actual = pila[pila.length - 1];
  const { tipo, clave = '' } = actual;
  const { desde, hasta } = rango;

  // Abrir otra tarjeta reinicia la navegación (el prop solo cambia de identidad
  // cuando el dashboard abre un detalle nuevo, no al navegar dentro del modal).
  useEffect(() => {
    setPila([detalle]);
  }, [detalle]);

  useEffect(() => {
    const controller = new AbortController();

    const cargar = async () => {
      setCargando(true);
      setError('');
      setDatos(null);
      try {
        const res = await fetch(
          `/api/dashboard/detalle?tipo=${tipo}&desde=${desde}&hasta=${hasta}&clave=${encodeURIComponent(clave)}`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          const cuerpoError = await res.json().catch(() => null);
          throw new Error(cuerpoError?.message ?? 'Error al cargar el detalle');
        }
        setDatos(await res.json());
      } catch (e: unknown) {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setError(e instanceof Error ? e.message : 'Error inesperado al cargar el detalle');
      } finally {
        if (!controller.signal.aborted) setCargando(false);
      }
    };

    cargar();
    return () => controller.abort();
  }, [tipo, clave, desde, hasta]);

  // Escape cierra el modal (mismo gesto que el clic en el fondo).
  useEffect(() => {
    const alPresionar = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', alPresionar);
    return () => window.removeEventListener('keydown', alPresionar);
  }, [onCerrar]);

  useEffect(() => {
    botonCerrar.current?.focus();
  }, []);

  // Al cambiar de nivel la tabla arranca desde arriba.
  useEffect(() => {
    cuerpo.current?.scrollTo({ top: 0 });
  }, [pila.length]);

  const columnas = datos?.columnas ?? [];
  const filas = datos?.filas ?? [];
  const subdetalle = SUBDETALLES[tipo];
  const periodo = etiquetaDeRango(rango);

  /** Abre el renglón pulsado como un nuevo nivel de la pila. */
  const abrirRenglon = (fila: Record<string, ValorCelda>) => {
    if (!subdetalle) return;
    const valor = fila[subdetalle.claveColumna];
    if (valor === null || valor === undefined || valor === '') return;
    const columna = columnas.find(c => c.clave === subdetalle.claveColumna);
    const etiqueta = formatearCelda(valor, columna?.tipo);
    setPila(previa => [...previa, {
      tipo: subdetalle.tipo,
      clave: String(valor),
      titulo: subdetalle.titulo(etiqueta),
      subtitulo: subdetalle.subtitulo(etiqueta, periodo),
    }]);
  };

  const regresar = () => setPila(previa => (previa.length > 1 ? previa.slice(0, -1) : previa));

  return (
    <div
      className={styles.modalOverlay}
      onClick={e => { if (e.target === e.currentTarget) onCerrar(); }}
    >
      <div
        className={`${styles.modalDetalle} animate-scale`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tituloDetalleDashboard"
      >
        <div className={styles.modalHeader}>
          {pila.length > 1 && (
            <button type="button" className={styles.volverBtn} onClick={regresar} aria-label="Volver al detalle anterior">
              <ArrowLeft size={18} />
            </button>
          )}
          <div className={styles.modalTituloWrap}>
            {pila.length > 1 && (
              <p className={styles.migas}>{pila.slice(0, -1).map(nivel => nivel.titulo).join(' › ')} ›</p>
            )}
            <h3 id="tituloDetalleDashboard" className={styles.modalTitulo}>{actual.titulo}</h3>
            <p className={styles.modalSub}>{actual.subtitulo}</p>
          </div>
          <button ref={botonCerrar} type="button" className={styles.closeBtn} onClick={onCerrar} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className={styles.modalBody} ref={cuerpo}>
          {cargando ? (
            <div className={styles.modalCargando}>Cargando detalle...</div>
          ) : error ? (
            <div className={styles.errorMsg}>{error}</div>
          ) : (
            <>
              {datos && datos.resumen.length > 0 && (
                <div className={styles.resumenChips}>
                  {datos.resumen.map(chip => (
                    <span key={chip.etiqueta} className={styles.resumenChip}>
                      <span className={styles.resumenEtiqueta}>{chip.etiqueta}</span>
                      <span className={styles.resumenValor}>
                        {chip.tipo === 'moneda' ? fmt(chip.valor) : fmtNumero(chip.valor)}
                      </span>
                    </span>
                  ))}
                </div>
              )}

              {filas.length === 0 ? (
                <div className={styles.chartEmpty}>Sin registros para este detalle</div>
              ) : (
                <>
                  {subdetalle && <p className={styles.pistaDetalle}>{subdetalle.pista}</p>}
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          {columnas.map(columna => (
                            <th
                              key={columna.clave}
                              className={esNumerica(columna) ? styles.alineadoDerecha : undefined}
                            >
                              {columna.etiqueta}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {filas.map((fila, indice) => {
                          const clicable = subdetalle !== undefined && fila[subdetalle.claveColumna] != null;
                          return (
                            <tr
                              key={indice}
                              className={clicable ? styles.filaClicable : undefined}
                              tabIndex={clicable ? 0 : undefined}
                              title={clicable ? `Ver detalle de ${fila[subdetalle.claveColumna]}` : undefined}
                              onClick={clicable ? () => abrirRenglon(fila) : undefined}
                              onKeyDown={clicable ? (evento) => {
                                if (evento.key === 'Enter' || evento.key === ' ') {
                                  evento.preventDefault();
                                  abrirRenglon(fila);
                                }
                              } : undefined}
                            >
                              {columnas.map(columna => (
                                <td
                                  key={columna.clave}
                                  className={esNumerica(columna) ? styles.alineadoDerecha : undefined}
                                >
                                  {formatearCelda(fila[columna.clave], columna.tipo)}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {datos?.truncado && (
                <p className={styles.avisoTruncado}>
                  Se muestran los primeros {filas.length} registros. Acota el período para ver el resto.
                </p>
              )}
            </>
          )}
        </div>

        <div className={styles.modalFooter}>
          <span className={styles.conteoFilas}>
            {cargando || error ? '' : `${filas.length} registro${filas.length === 1 ? '' : 's'}`}
          </span>
          <div className={styles.footerBotones}>
            {pila.length > 1 && (
              <button type="button" className={styles.cancelBtn} onClick={regresar}>Volver</button>
            )}
            <button type="button" className={styles.cancelBtn} onClick={onCerrar}>Cerrar</button>
          </div>
        </div>
      </div>
    </div>
  );
}
