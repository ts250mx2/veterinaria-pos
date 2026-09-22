'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
import styles from './login.module.css';

const SLIDES = [
  {
    image: '/landing/venta-veterinaria.svg',
    eyebrow: 'Ventas sin complicaciones',
    title: 'Cobra rápido. Atiende mejor.',
    description: 'Productos, servicios y formas de pago en una sola pantalla, pensada para el ritmo de tu veterinaria.',
    alt: 'Vista ilustrada del punto de venta de Veterinaria POS',
  },
  {
    image: '/landing/mascotas-veterinaria.svg',
    eyebrow: 'Todo paciente importa',
    title: 'Cada mascota, siempre a la mano.',
    description: 'Consulta clientes, mascotas, citas e historial clínico sin perder tiempo buscando información.',
    alt: 'Vista ilustrada del expediente de una mascota en Veterinaria POS',
  },
  {
    image: '/landing/control-veterinaria.svg',
    eyebrow: 'Control que sí se entiende',
    title: 'Conoce el pulso de tu negocio.',
    description: 'Revisa caja, inventario y reportes claros para tomar mejores decisiones todos los días.',
    alt: 'Vista ilustrada del tablero de resultados de Veterinaria POS',
  },
];

export default function LoginPage() {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (carouselPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % SLIDES.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [carouselPaused]);

  const changeSlide = (direction: number) => {
    setActiveSlide((current) => (current + direction + SLIDES.length) % SLIDES.length);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, password }),
      });

      const data = await res.json();

      if (res.ok) {
        localStorage.setItem('vet-user', JSON.stringify(data.user));
        if (data.project) localStorage.setItem('vet-project', JSON.stringify(data.project));
        router.push('/');
      } else {
        setError(data.message || 'No pudimos iniciar sesión. Revisa tus datos.');
      }
    } catch {
      setError('No hay conexión con el sistema. Intenta nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  const slide = SLIDES[activeSlide];

  return (
    <main className={styles.page}>
      <header className={styles.topbar}>
        <Link href="/login" className={styles.brand} aria-label="MascotaLoca.com, Veterinaria POS">
          <span className={styles.brandMark}>
            <Image src="/brand/mascotaloca-icon.png" width={46} height={46} alt="" priority />
          </span>
          <span className={styles.wordmark}>
            <span>mascota</span><b>loca</b><strong>.com</strong>
            <small>Veterinaria POS</small>
          </span>
        </Link>

        <div className={styles.topActions}>
          <span>¿Es tu primera vez?</span>
          <Link href="/registro" className={styles.topRegister}>Crear cuenta gratis</Link>
        </div>
      </header>

      <div className={styles.layout}>
        <section
          className={styles.showcase}
          aria-roledescription="carrusel"
          aria-label="Funciones de Veterinaria POS"
          onMouseEnter={() => setCarouselPaused(true)}
          onMouseLeave={() => setCarouselPaused(false)}
          onFocus={() => setCarouselPaused(true)}
          onBlur={() => setCarouselPaused(false)}
        >
          <div className={styles.copy} aria-live="polite">
            <p className={styles.eyebrow}>{slide.eyebrow}</p>
            <h1>{slide.title}</h1>
            <p className={styles.description}>{slide.description}</p>
          </div>

          <div className={styles.visualFrame}>
            <div className={styles.frameTop} aria-hidden="true">
              <span />
              <span />
              <span />
              <small>Veterinaria POS</small>
            </div>
            {SLIDES.map((item, index) => (
              <Image
                key={item.image}
                src={item.image}
                alt={item.alt}
                width={920}
                height={570}
                priority={index === 0}
                className={`${styles.slideImage} ${index === activeSlide ? styles.activeImage : ''}`}
              />
            ))}
          </div>

          <div className={styles.carouselFooter}>
            <div className={styles.dots} aria-label="Elegir imagen del carrusel">
              {SLIDES.map((item, index) => (
                <button
                  key={item.image}
                  type="button"
                  className={index === activeSlide ? styles.activeDot : ''}
                  onClick={() => setActiveSlide(index)}
                  aria-label={`Mostrar imagen ${index + 1}: ${item.eyebrow}`}
                  aria-current={index === activeSlide ? 'true' : undefined}
                />
              ))}
            </div>
            <div className={styles.arrows}>
              <button type="button" onClick={() => changeSlide(-1)} aria-label="Imagen anterior">
                <ChevronLeft size={20} />
              </button>
              <button type="button" onClick={() => changeSlide(1)} aria-label="Imagen siguiente">
                <ChevronRight size={20} />
              </button>
            </div>
          </div>
        </section>

        <section className={styles.accessPanel} aria-labelledby="access-title">
          <div className={styles.formWrap}>
            <div className={styles.formHeading}>
              <span className={styles.secureLabel}><ShieldCheck size={16} /> Acceso seguro</span>
              <h2 id="access-title">Bienvenido de vuelta</h2>
              <p>Ingresa con el usuario que creaste para tu veterinaria.</p>
            </div>

            <form onSubmit={handleLogin} className={styles.form}>
              <label className={styles.field}>
                <span>Usuario o correo electrónico</span>
                <div className={styles.inputWrap}>
                  <User size={19} aria-hidden="true" />
                  <input
                    type="text"
                    placeholder="ej. admin@miveterinaria.vet"
                    value={login}
                    onChange={(e) => setLogin(e.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>
              </label>

              <label className={styles.field}>
                <span>Contraseña</span>
                <div className={styles.inputWrap}>
                  <Lock size={19} aria-hidden="true" />
                  <input
                    type="password"
                    placeholder="Escribe tu contraseña"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                </div>
              </label>

              {error && <div className={styles.error} role="alert">{error}</div>}

              <button type="submit" className={styles.loginBtn} disabled={loading}>
                <span>{loading ? 'Ingresando…' : 'Entrar a Veterinaria POS'}</span>
                {!loading && <ArrowRight size={19} />}
              </button>
            </form>

            <div className={styles.registerCard}>
              <div className={styles.registerIcon}>
                <Image src="/brand/mascotaloca-icon.png" width={38} height={38} alt="" />
              </div>
              <div>
                <h3>¿Aún no usas Mascota Local - Veterinaria POS?</h3>
                <p>Crea el espacio de tu veterinaria y configura a tu equipo en pocos pasos.</p>
                <ul>
                  <li><Check size={14} /> Un espacio exclusivo para tu negocio</li>
                  <li><Check size={14} /> Tu usuario administrador incluido</li>
                </ul>
                <Link href="/registro" className={styles.registerBtn}>
                  Registrarme y crear mi veterinaria <ArrowRight size={17} />
                </Link>
              </div>
            </div>

            <p className={styles.help}>¿Necesitas ayuda para entrar? Contacta al administrador de tu veterinaria.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
