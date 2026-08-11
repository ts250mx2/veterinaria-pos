'use client';

import { createContext, useContext, useState, useEffect } from 'react';

interface SidebarCtx {
  collapsed: boolean;
  isAdmin: boolean;
  /** IdPuesto del usuario en sesión: 1 Administrador, 2 Recepción, 3 Veterinario (0 = aún no cargado). */
  puesto: number;
  toggle: () => void;
}

const SidebarContext = createContext<SidebarCtx>({ collapsed: false, isAdmin: false, puesto: 0, toggle: () => {} });

export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [puesto, setPuesto] = useState(0);
  const isAdmin = puesto === 1;

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem('vet-user') || '{}');
    const userPuesto = Number(user.IdPuesto) || 0;
    const admin = userPuesto === 1;
    setPuesto(userPuesto);

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024;

    if (!admin || isMobile) {
      setCollapsed(true);
    } else {
      const saved = localStorage.getItem('vet-sidebarCollapsed');
      setCollapsed(saved === 'true');
    }

    const handleResize = () => {
      if (window.innerWidth < 1024) setCollapsed(true);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const toggle = () => {
    setCollapsed(prev => {
      const next = !prev;
      if (isAdmin) localStorage.setItem('vet-sidebarCollapsed', String(next));
      return next;
    });
  };

  return (
    <SidebarContext.Provider value={{ collapsed, isAdmin, puesto, toggle }}>
      {children}
    </SidebarContext.Provider>
  );
}

export const useSidebar = () => useContext(SidebarContext);
