'use client';

import { PawPrint, Calendar, Stethoscope, Syringe, Bug, Weight, User } from 'lucide-react';
import { especieConEmoji } from '@/lib/especies';
import { fmtMoneda, fmtFechaHora, fmtFechaIso, fmtCantidad } from '@/lib/formato';
import type { Cita, Venta, Visita, MascotaResumen } from './tipos';
import styles from './detalle.module.css';

/**
 * Secciones de la ficha de detalle: citas, ventas, historial clínico y
 * mascotas. Son componentes de presentación puros — reciben los datos ya
 * cargados por DetalleModal y no consultan nada.
 *
 * `mostrarMascota` se activa en la ficha de cliente, donde las filas pueden
 * venir de varias mascotas; en la ficha de mascota la columna sobra.
 */

// Catálogo fijo tblEstadosCita: 1 Programada, 2 Confirmada, 3 Completada,
// 4 Cancelada, 5 Reprogramada.
const CLASE_ESTADO_CITA: Record<number, string> = {
  1: styles.badgeAzul,
  2: styles.badgeTeal,
  3: styles.badgeVerde,
  4: styles.badgeRojo,
  5: styles.badgeAmbar,
};

// Catálogo fijo tblEstadosPago: 1 Pendiente, 2 Pagado, 3 Parcial, 4 Cancelado.
const CLASE_ESTADO_PAGO: Record<number, string> = {
  1: styles.badgeAmbar,
  2: styles.badgeVerde,
  3: styles.badgeAzul,
  4: styles.badgeRojo,
};

/** Sexo legible con símbolo. */
function sexoLegible(sexo: 'M' | 'H' | null): string {
  if (sexo === 'M') return '♂ Macho';
  if (sexo === 'H') return '♀ Hembra';
  return '—';
}

function Vacia({ columnas, mensaje }: { columnas: number; mensaje: string }) {
  return (
    <tr>
      <td colSpan={columnas} className={styles.sinDatos}>{mensaje}</td>
    </tr>
  );
}

/** Insignia con clase por catálogo; gris cuando el id no está en el mapa. */
function Insignia({ texto, clase }: { texto: string | null; clase: string | undefined }) {
  if (!texto) return <span className={styles.subTexto}>—</span>;
  return <span className={`${styles.badge} ${clase ?? styles.badgeNeutro}`}>{texto}</span>;
}

// ─── Citas ───────────────────────────────────────────────────────────────────
export function TablaCitas({ citas, mostrarMascota }: { citas: Cita[]; mostrarMascota: boolean }) {
  const columnas = mostrarMascota ? 7 : 6;

  return (
    <div className={styles.tablaWrap}>
      <table className={styles.tabla}>
        <thead>
          <tr>
            <th>Fecha</th>
            {mostrarMascota && <th>Mascota</th>}
            <th>Servicio</th>
            <th>Veterinario</th>
            <th>Estado</th>
            <th>Pago</th>
            <th className={styles.derecha}>Costo</th>
          </tr>
        </thead>
        <tbody>
          {citas.length === 0 ? (
            <Vacia columnas={columnas} mensaje="Sin citas registradas" />
          ) : (
            citas.map((cita) => (
              <tr key={cita.IdCita}>
                <td>
                  {fmtFechaHora(cita.FechaCita)}
                  {cita.Duracion ? <span className={styles.subTexto}>{cita.Duracion} min</span> : null}
                </td>
                {mostrarMascota && <td>{cita.NombreMascota || '—'}</td>}
                <td>
                  {cita.Servicio || '—'}
                  {cita.Observaciones ? <span className={styles.subTexto}>{cita.Observaciones}</span> : null}
                </td>
                <td>{cita.NombreVeterinario || '—'}</td>
                <td>
                  <Insignia
                    texto={cita.EstadoCita}
                    clase={CLASE_ESTADO_CITA[Number(cita.IdEstadoCita)]}
                  />
                </td>
                <td>
                  <Insignia
                    texto={cita.EstadoPago}
                    clase={CLASE_ESTADO_PAGO[Number(cita.IdEstadoPago)]}
                  />
                  {cita.IdVenta ? <span className={styles.subTexto}>Ticket #{cita.IdVenta}</span> : null}
                </td>
                <td className={`${styles.derecha} ${styles.negrita}`}>{fmtMoneda(cita.Costo)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

// ─── Ventas ──────────────────────────────────────────────────────────────────
export function TablaVentas({ ventas, mostrarMascota }: { ventas: Venta[]; mostrarMascota: boolean }) {
  const columnas = mostrarMascota ? 5 : 4;

  return (
    <div className={styles.tablaWrap}>
      <table className={styles.tabla}>
        <thead>
          <tr>
            <th>Folio / Fecha</th>
            {mostrarMascota && <th>Mascota</th>}
            <th>Productos y servicios</th>
            <th>Pago</th>
            <th className={styles.derecha}>Total</th>
          </tr>
        </thead>
        <tbody>
          {ventas.length === 0 ? (
            <Vacia columnas={columnas} mensaje="Sin ventas registradas" />
          ) : (
            ventas.map((venta) => {
              const cancelada = Number(venta.Cancelada) === 1;
              const formasPago = [
                { etiqueta: 'Efectivo', monto: Number(venta.Efectivo || 0) },
                { etiqueta: 'Tarjeta', monto: Number(venta.Tarjeta || 0) },
                { etiqueta: 'Transferencia', monto: Number(venta.Transferencia || 0) },
              ].filter((pago) => pago.monto > 0);

              return (
                <tr key={venta.IdVenta}>
                  <td>
                    <span className={styles.negrita}>{venta.Folio || `#${venta.IdVenta}`}</span>
                    <span className={styles.subTexto}>{fmtFechaHora(venta.FechaVenta)}</span>
                    {cancelada && (
                      <span className={`${styles.badge} ${styles.badgeRojo}`} style={{ marginTop: '0.3rem' }}>
                        Cancelada
                      </span>
                    )}
                  </td>
                  {mostrarMascota && <td>{venta.NombreMascota || '—'}</td>}
                  <td>
                    {venta.partidas.length === 0 ? (
                      <span className={styles.subTexto}>Sin partidas registradas</span>
                    ) : (
                      <div className={styles.partidas}>
                        {venta.partidas.map((partida) => (
                          <div
                            key={partida.IdDetalleVenta}
                            className={`${styles.partida} ${Number(partida.EsExtra) === 1 ? styles.partidaExtra : ''}`}
                          >
                            <span>
                              {Number(partida.EsExtra) === 1 ? '↳ ' : ''}
                              {fmtCantidad(partida.Cantidad)} × {partida.Producto || 'Producto eliminado'}
                            </span>
                            <span>{fmtMoneda(Number(partida.Cantidad || 0) * Number(partida.Precio || 0))}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td>
                    {formasPago.length === 0 ? (
                      <span className={styles.subTexto}>—</span>
                    ) : (
                      formasPago.map((pago) => (
                        <span key={pago.etiqueta} className={styles.subTexto}>
                          {pago.etiqueta}: {fmtMoneda(pago.monto)}
                        </span>
                      ))
                    )}
                  </td>
                  <td className={`${styles.derecha} ${styles.negrita}`}>{fmtMoneda(venta.Total)}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

// ─── Historial clínico ───────────────────────────────────────────────────────
/** Campo de la visita; se omite por completo si no tiene valor. */
function CampoVisita({ etiqueta, valor, Icono }: {
  etiqueta: string;
  valor: string | null;
  Icono?: typeof Stethoscope;
}) {
  if (!valor) return null;
  return (
    <div className={styles.campo}>
      <span className={styles.campoLabel}>
        {Icono ? <Icono size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} /> : null}
        {etiqueta}
      </span>
      <span className={styles.campoValor}>{valor}</span>
    </div>
  );
}

export function ListaHistorial({ visitas, mostrarMascota }: { visitas: Visita[]; mostrarMascota: boolean }) {
  if (visitas.length === 0) {
    return <div className={styles.estado}>Sin visitas en el historial clínico</div>;
  }

  return (
    <div className={styles.visitas}>
      {visitas.map((visita) => (
        <article key={visita.IdHistorial} className={styles.visita}>
          <div className={styles.visitaHeader}>
            <span className={styles.visitaFecha}>
              <Calendar size={14} color="var(--gold)" />
              {fmtFechaHora(visita.FechaVisita)}
              {mostrarMascota && visita.NombreMascota ? ` · ${visita.NombreMascota}` : ''}
            </span>
            <span style={{ display: 'inline-flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {visita.NombreVeterinario && (
                <span className={`${styles.badge} ${styles.badgeTeal}`}>
                  <User size={11} /> {visita.NombreVeterinario}
                </span>
              )}
              {visita.Peso !== null && visita.Peso !== undefined && visita.Peso !== '' && (
                <span className={`${styles.badge} ${styles.badgeNeutro}`}>
                  <Weight size={11} /> {Number(visita.Peso).toFixed(1)} kg
                </span>
              )}
              {visita.ProximoRefuerzo && (
                <span className={`${styles.badge} ${styles.badgeAmbar}`}>
                  <Syringe size={11} /> Refuerzo {fmtFechaIso(visita.ProximoRefuerzo)}
                </span>
              )}
            </span>
          </div>

          <div className={styles.visitaCampos}>
            <CampoVisita etiqueta="Diagnóstico" valor={visita.Diagnostico} Icono={Stethoscope} />
            <CampoVisita etiqueta="Tratamiento" valor={visita.Tratamiento} />
            <CampoVisita etiqueta="Vacunas" valor={visita.Vacunas} Icono={Syringe} />
            <CampoVisita etiqueta="Desparasitación" valor={visita.Desparasitacion} Icono={Bug} />
            <CampoVisita etiqueta="Observaciones" valor={visita.Observaciones} />
          </div>
        </article>
      ))}
    </div>
  );
}

// ─── Mascotas del cliente ────────────────────────────────────────────────────
export function RejillaMascotas({ mascotas, onSeleccionar }: {
  mascotas: MascotaResumen[];
  onSeleccionar: (idMascota: number) => void;
}) {
  if (mascotas.length === 0) {
    return <div className={styles.estado}>Este cliente no tiene mascotas registradas</div>;
  }

  return (
    <div className={styles.mascotasGrid}>
      {mascotas.map((mascota) => (
        <button
          key={mascota.IdMascota}
          type="button"
          className={styles.mascotaCard}
          onClick={() => onSeleccionar(mascota.IdMascota)}
          title="Ver la ficha de esta mascota"
        >
          {mascota.ArchivoImagen ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mascota.ArchivoImagen} alt={mascota.NombreMascota} className={styles.mascotaThumb} />
          ) : (
            <span className={styles.mascotaThumbPlaceholder}><PawPrint size={20} /></span>
          )}
          <span>
            <span className={styles.mascotaNombre}>{mascota.NombreMascota}</span>
            <span className={styles.subTexto}>
              {mascota.Especie ? especieConEmoji(mascota.Especie) : 'Sin especie'}
              {mascota.Raza ? ` · ${mascota.Raza}` : ''}
            </span>
            <span className={styles.subTexto}>{sexoLegible(mascota.Sexo)}</span>
            {Number(mascota.Status) !== 1 && (
              <span className={`${styles.badge} ${styles.badgeNeutro}`} style={{ marginTop: '0.3rem' }}>
                Inactiva
              </span>
            )}
          </span>
        </button>
      ))}
    </div>
  );
}
