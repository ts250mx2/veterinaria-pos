'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ShoppingCart, Package, DollarSign,
  LogOut, ChevronRight, TrendingUp,
  Tags, Settings, UserCircle,
  ChevronsLeft, ChevronsRight, BarChart2,
  CalendarDays, UserCheck, PawPrint,
  Stethoscope, FileText, Layers,
} from 'lucide-react';
import { useSidebar } from './SidebarContext';
import styles from './Sidebar.module.css';

// Roles: 1 Administrador (todo), 2 Recepción (POS, agenda, clientes,
// mascotas), 3 Veterinario (agenda, mascotas, historial clínico).
const menuItems = [
  { name: 'POS / Venta',       icon: ShoppingCart, path: '/',              roles: [1, 2] },
  { name: 'Dashboard',         icon: BarChart2,    path: '/dashboard',     roles: [1] },
  { name: 'Agenda',            icon: CalendarDays, path: '/agenda',        roles: [1, 2, 3] },
  { name: 'Clientes',          icon: UserCheck,    path: '/clientes',      roles: [1, 2] },
  { name: 'Mascotas',          icon: PawPrint,     path: '/mascotas',      roles: [1, 2, 3] },
  { name: 'Historial Clínico', icon: Stethoscope,  path: '/historial',     roles: [1, 3] },
  { name: 'Reportes',          icon: FileText,     path: '/reportes',      roles: [1] },
  { name: 'Caja / Cortes',     icon: TrendingUp,   path: '/cash',          roles: [1] },
  { name: 'Movimientos y Gastos', icon: DollarSign, path: '/movimientos',  roles: [1] },
  { name: 'Catálogos',         icon: Layers,       path: '/catalogos',     roles: [1] },
  { name: 'Productos POS',     icon: Package,      path: '/servicios',     roles: [1] },
  { name: 'Categorías',        icon: Tags,         path: '/categorias',    roles: [1] },
  { name: 'Usuarios',          icon: UserCircle,   path: '/usuarios',      roles: [1] },
  { name: 'Configuración',     icon: Settings,     path: '/configuracion', roles: [1] },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router   = useRouter();
  const { collapsed, puesto, toggle: toggleSidebar } = useSidebar();

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    localStorage.removeItem('vet-user');
    router.push('/login');
  };

  return (
    <>
      {/* ── Sidebar panel ── */}
      <aside className={`${styles.sidebar} ${collapsed ? styles.hidden : ''} glass`}>
        {/* Decorative gold bar */}
        <div className={styles.goldBar} />

        {/* Nav */}
        <nav className={styles.nav}>
          {menuItems.map((item) => {
            if (!item.roles.includes(puesto)) return null;
            const isActive = pathname === item.path;
            return (
              <Link
                key={item.path}
                href={item.path}
                className={`${styles.navLink} ${isActive ? styles.active : ''}`}
              >
                <item.icon size={19} />
                <span>{item.name}</span>
                {isActive && <ChevronRight size={14} style={{ marginLeft: 'auto' }} />}
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div className={styles.footer}>
          <button className={styles.collapseBtn} onClick={handleLogout} title="Cerrar sesión">
            <LogOut size={18} />
            <span>Cerrar sesión</span>
          </button>
          <button className={styles.collapseBtn} onClick={toggleSidebar} title="Ocultar menú">
            <ChevronsLeft size={18} />
            <span>Ocultar menú</span>
          </button>
        </div>
      </aside>

      {/* ── Floating open button ── */}
      {collapsed && (
        <button
          className={styles.openBtn}
          onClick={toggleSidebar}
          title="Mostrar menú"
          aria-label="Abrir menú"
        >
          <ChevronsRight size={22} />
        </button>
      )}
    </>
  );
}
