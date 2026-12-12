import { Suspense, useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useScroll, useSpring } from 'framer-motion';
import { ArrowUp, Wrench, Cookie } from 'lucide-react';
import Header from './Header.jsx';
import Footer from './Footer.jsx';
import { useSite } from '../../context/SiteContext.jsx';
import { SOCIAL_ICONS } from '../../lib/icons.jsx';
import { trackPageView } from '../../lib/analytics.js';
import { PageLoader } from '../ui/Loaders.jsx';
import { Logo } from '../ui/Common.jsx';
import { SiteSchema } from '../ui/Seo.jsx';
import { img } from '../../lib/api.js';

/** Soft light that follows the mouse (Admin › Theme › Motion). Desktop pointers only. */
function CursorGlow() {
  const { settings } = useSite();
  const t = settings.theme || {};
  const [pos, setPos] = useState(null);
  const on = t.cursorGlow !== false && t.animations !== false;
  useEffect(() => {
    if (!on || !window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let raf = 0;
    const move = (e) => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setPos({ x: e.clientX, y: e.clientY })); };
    window.addEventListener('pointermove', move, { passive: true });
    return () => { window.removeEventListener('pointermove', move); cancelAnimationFrame(raf); };
  }, [on]);
  if (!on || !pos) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[70] mix-blend-soft-light transition-opacity duration-500"
      style={{ background: `radial-gradient(520px circle at ${pos.x}px ${pos.y}px, color-mix(in srgb, var(--c-accent) 35%, transparent), transparent 65%)` }} />
  );
}

const PAGE_VARIANTS = {
  fade: { initial: { opacity: 0 }, animate: { opacity: 1 } },
  slide: { initial: { opacity: 0, y: 28 }, animate: { opacity: 1, y: 0 } },
  zoom: { initial: { opacity: 0, scale: 0.985 }, animate: { opacity: 1, scale: 1 } },
};

function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });
  return <motion.div style={{ scaleX }} className="fixed inset-x-0 top-0 z-[80] h-[3px] origin-left bg-gradient-to-r from-accent to-primary" />;
}

function FloatingSocial() {
  const { settings } = useSite();
  const social = settings.social || {};
  const items = Object.entries(SOCIAL_ICONS).filter(([k]) => social[k] && k !== 'whatsapp');
  if (!settings.general?.showFloatingSocial || !items.length) return null;
  return (
    <div className="fixed left-0 top-1/2 z-40 hidden -translate-y-1/2 flex-col overflow-hidden rounded-r-2xl shadow-xl lg:flex">
      {items.map(([k, Icon]) => (
        <a key={k} href={social[k]} target="_blank" rel="noreferrer" aria-label={k} className="group flex h-11 w-11 items-center justify-center bg-secondary/90 text-white backdrop-blur transition-all hover:w-14 hover:bg-primary">
          <Icon size={17} />
        </a>
      ))}
    </div>
  );
}

function FloatingButtons() {
  const { settings } = useSite();
  const g = settings.general || {};
  const wa = settings.contact?.whatsapp || settings.social?.whatsapp;
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 600);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const WA = SOCIAL_ICONS.whatsapp;
  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      <AnimatePresence>
        {g.showBackToTop && show && (
          <motion.button initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.5 }} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Back to top" className="grid h-12 w-12 place-items-center rounded-full bg-primary text-white shadow-lg shadow-primary/40 transition hover:-translate-y-1">
            <ArrowUp size={20} />
          </motion.button>
        )}
      </AnimatePresence>
      {g.showWhatsappButton && wa && (
        <a href={wa.startsWith('http') ? wa : `https://wa.me/${wa.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp" className="relative grid h-14 w-14 place-items-center rounded-full bg-[#25D366] text-white shadow-lg shadow-green-600/40 transition hover:scale-110">
          <span className="absolute inset-0 animate-ping rounded-full bg-[#25D366] opacity-30" />
          <WA size={28} />
        </a>
      )}
    </div>
  );
}

/** Brand mark for the loading screen: uploaded logo (dark-background version first), else the built-in shield. */
function LoaderMark({ g, size }) {
  const src = g.logoDark || g.logo;
  if (src && g.logoCard !== 'never' && (!g.logoDark || g.logoDark === g.logo || g.logoCard === 'always')) {
    // Normal logo on the dark loading screen: show it on a white card so its colours stay clear.
    return (
      <span className="grid place-items-center rounded-2xl bg-white p-3 shadow-2xl shadow-black/40">
        <img src={img(src)} alt="" className="object-contain" style={{ maxHeight: size, maxWidth: size * 2 }} />
      </span>
    );
  }
  if (src) return <img src={img(src)} alt="" className="max-h-full max-w-full object-contain drop-shadow-[0_8px_24px_rgba(0,0,0,0.35)]" style={{ maxHeight: size, maxWidth: size * 2 }} />;
  return (
    <svg viewBox="0 0 64 64" style={{ width: size * 0.8, height: size * 0.8 }}>
      <motion.path d="M32 10l17 6.5v12.5c0 11.5-7.4 19.8-17 23-9.6-3.2-17-11.5-17-23V16.5z" fill="none" stroke="var(--c-accent)" strokeWidth="4" strokeLinejoin="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: 'easeInOut' }} />
      <motion.path d="M24.5 32l5.5 5.5 10.5-11.5" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.8 }} />
    </svg>
  );
}

const BRAND_KEY = 'rita_brand';
const BRAND_FIELDS = ['logo', 'logoDark', 'logoText', 'logoSubText', 'siteName', 'showNameWithLogo', 'showPreloader', 'preloaderStyle'];
const readBrand = () => { try { return JSON.parse(localStorage.getItem(BRAND_KEY)) || null; } catch { return null; } };

function Preloader() {
  const { settings, loaded } = useSite();
  // Until the live settings arrive, use the brand saved on the last visit, so the right logo shows at once.
  const [cached] = useState(readBrand);
  useEffect(() => {
    if (!loaded) return;
    const gl = settings.general || {};
    try { localStorage.setItem(BRAND_KEY, JSON.stringify(Object.fromEntries(BRAND_FIELDS.map((k) => [k, gl[k]])))); } catch { /* private mode */ }
  }, [loaded, settings.general]);
  const g = loaded || !cached ? settings.general || {} : { ...settings.general, ...cached };
  const [done, setDone] = useState(false);
  const [minTime, setMinTime] = useState(false);
  useEffect(() => {
    const a = setTimeout(() => setMinTime(true), 1300); // long enough to see the animation
    const b = setTimeout(() => setDone(true), 3500); // never block the page for long
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  useEffect(() => { if (loaded && minTime) { const t = setTimeout(() => setDone(true), 150); return () => clearTimeout(t); } }, [loaded, minTime]);
  useEffect(() => { document.documentElement.style.overflow = done ? '' : 'hidden'; return () => { document.documentElement.style.overflow = ''; }; }, [done]);
  if (!g.showPreloader) return null;
  const style = g.preloaderStyle || 'orbit';
  const name = g.siteName || g.logoText;
  const letters = (g.logoText || name || '').split('');

  return (
    <AnimatePresence>
      {!done && (
        <motion.div
          className="fixed inset-0 z-[100] grid place-items-center overflow-hidden bg-secondary"
          exit={{ clipPath: 'circle(0% at 50% 50%)', transition: { duration: 0.7, ease: [0.7, 0, 0.3, 1] } }}
          initial={{ clipPath: 'circle(150% at 50% 50%)' }}
          role="status" aria-label="Loading"
        >
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(var(--c-accent)_1px,transparent_1px),linear-gradient(90deg,var(--c-accent)_1px,transparent_1px)] [background-size:48px_48px]" />
          <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/30 blur-[120px]" />

          <div className="relative flex flex-col items-center px-6 text-center">
            {style === 'orbit' && (
              <div className="relative grid h-44 w-44 place-items-center">
                <motion.div className="absolute inset-0 rounded-full [background:conic-gradient(from_0deg,transparent_0deg,var(--c-accent)_90deg,transparent_180deg)] [mask:radial-gradient(farthest-side,transparent_calc(100%-3px),#000_calc(100%-2px))]"
                  animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.4, ease: 'linear' }} />
                <motion.div className="absolute inset-3 rounded-full border border-dashed border-white/15" animate={{ rotate: -360 }} transition={{ repeat: Infinity, duration: 8, ease: 'linear' }} />
                <motion.div className="absolute inset-0" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 2.2, ease: 'linear' }}>
                  <span className="absolute left-1/2 top-0 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent shadow-[0_0_18px_var(--c-accent)]" />
                </motion.div>
                <motion.div className="grid h-32 w-32 place-items-center rounded-full bg-white/[0.06] p-2 backdrop-blur" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 14, stiffness: 160 }}>
                  <LoaderMark g={g} size={64} />
                </motion.div>
              </div>
            )}
            {style === 'rail' && (
              <div className="flex flex-col items-center">
                <motion.div className="grid h-28 place-items-center" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6 }}>
                  <LoaderMark g={g} size={96} />
                </motion.div>
                <div className="relative mt-6 h-5 w-64">
                  <span className="absolute inset-x-0 top-1 h-0.5 rounded bg-white/25" />
                  <span className="absolute inset-x-0 bottom-1 h-0.5 rounded bg-white/25" />
                  <span className="absolute inset-0 [background:repeating-linear-gradient(90deg,rgba(255,255,255,0.18)_0_3px,transparent_3px_14px)]" />
                  <motion.span className="absolute top-1/2 h-3 w-12 -translate-y-1/2 rounded-full bg-accent shadow-[0_0_20px_var(--c-accent)]"
                    animate={{ left: ['-20%', '100%'] }} transition={{ repeat: Infinity, duration: 1.3, ease: 'easeInOut' }} />
                </div>
              </div>
            )}
            {style === 'minimal' && (
              <motion.div className="grid h-28 place-items-center" animate={{ scale: [1, 1.06, 1] }} transition={{ repeat: Infinity, duration: 1.4, ease: 'easeInOut' }}>
                <LoaderMark g={g} size={96} />
              </motion.div>
            )}

            {g.showNameWithLogo !== false || !(g.logo || g.logoDark) ? (
              <div className="mt-8">
                <p className="font-heading text-2xl font-extrabold tracking-tight text-white sm:text-3xl" aria-label={g.logoText || name}>
                  {letters.map((ch, i) => (
                    <motion.span key={i} className="inline-block whitespace-pre" initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.25 + i * 0.03, duration: 0.4 }}>{ch}</motion.span>
                  ))}
                </p>
                {g.logoSubText && (
                  <motion.p className="mt-2 flex items-center justify-center gap-3 text-xs font-semibold uppercase tracking-[0.35em] text-accent" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 + letters.length * 0.03 }}>
                    <span className="h-px w-8 bg-accent/60" />{g.logoSubText}<span className="h-px w-8 bg-accent/60" />
                  </motion.p>
                )}
              </div>
            ) : null}
            {style !== 'rail' && (
              <div className="mt-8 h-[3px] w-48 overflow-hidden rounded-full bg-white/10">
                <motion.div className="h-full rounded-full bg-gradient-to-r from-accent to-white" initial={{ width: '8%' }} animate={{ width: loaded ? '100%' : '70%' }} transition={{ duration: loaded ? 0.4 : 1.6, ease: 'easeOut' }} />
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Maintenance() {
  const { settings } = useSite();
  return (
    <div className="grid min-h-screen place-items-center bg-secondary p-6 text-center text-white">
      <div>
        <Logo light className="justify-center" />
        <Wrench className="mx-auto mt-10 text-accent" size={48} />
        <h1 className="mt-6 text-4xl font-extrabold">We'll be back soon</h1>
        <p className="mx-auto mt-3 max-w-md text-white/70">{settings.general?.maintenanceMessage || 'Our website is undergoing scheduled maintenance.'}</p>
        {settings.contact?.email && <a href={`mailto:${settings.contact.email}`} className="btn-accent mt-8">{settings.contact.email}</a>}
      </div>
    </div>
  );
}

function CookieBanner() {
  const { settings } = useSite();
  const g = settings.general || {};
  const [show, setShow] = useState(() => { try { return localStorage.getItem('rita_cookie_ok') !== '1'; } catch { return false; } });
  if (!g.showCookieBanner || !show) return null;
  const accept = () => { try { localStorage.setItem('rita_cookie_ok', '1'); } catch { /* ignore */ } setShow(false); };
  return (
    <motion.div initial={{ y: 120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 1.5, type: 'spring', damping: 22 }} className="fixed inset-x-4 bottom-4 z-[45] mx-auto flex max-w-2xl flex-col items-start gap-3 rounded-2xl border border-white/10 bg-secondary/95 p-4 text-sm text-white/80 shadow-2xl backdrop-blur-xl sm:flex-row sm:items-center sm:pr-4">
      <Cookie size={22} className="shrink-0 text-accent" />
      <p className="flex-1">{g.cookieText} <Link to="/privacy-policy" className="font-semibold text-accent hover:underline">Privacy policy</Link></p>
      <button onClick={accept} className="btn-accent !px-5 !py-2">Got it</button>
    </motion.div>
  );
}

export default function PublicLayout() {
  const { pathname } = useLocation();
  const { settings } = useSite();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    trackPageView(pathname);
  }, [pathname]);
  useEffect(() => { document.documentElement.classList.toggle('glass-cards', !!settings.theme?.glassCards); }, [settings.theme?.glassCards]);

  if (settings.general?.maintenanceMode) return <Maintenance />;
  const theme = settings.theme || {};
  const pv = theme.animations === false ? null : PAGE_VARIANTS[theme.pageTransition || 'fade'];

  return (
    <>
      <SiteSchema />
      <Preloader />
      {theme.scrollProgress !== false && <ScrollProgress />}
      <CursorGlow />
      <Header />
      <main className="min-h-screen">
        <Suspense fallback={<div className="pt-40"><PageLoader /></div>}>
          {pv ? (
            <motion.div key={pathname} initial={pv.initial} animate={pv.animate} transition={{ duration: 0.55 * (Number(theme.animationSpeed) || 1), ease: [0.22, 1, 0.36, 1] }}>
              <Outlet />
            </motion.div>
          ) : <Outlet />}
        </Suspense>
      </main>
      <Footer />
      <FloatingSocial />
      <FloatingButtons />
      <CookieBanner />
    </>
  );
}
