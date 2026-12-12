import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';
import { motion } from 'framer-motion';
import { Reveal, SplitText } from './Motion.jsx';
import { useSite } from '../../context/SiteContext.jsx';
import { img } from '../../lib/api.js';
import { breadcrumbLd } from '../../lib/schema.js';

// ---- Is a logo image mostly dark? (decides the white card on dark backgrounds in "automatic" mode)
const toneCache = new Map();
function measureTone(url) {
  if (toneCache.has(url)) return toneCache.get(url);
  const p = new Promise((resolve) => {
    try {
      const saved = sessionStorage.getItem('logo-tone:' + url);
      if (saved) return resolve(saved === 'dark');
    } catch { /* ignore */ }
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => {
      try {
        const c = document.createElement('canvas');
        const w = (c.width = 96); const h = (c.height = Math.max(1, Math.round((96 * im.naturalHeight) / (im.naturalWidth || 1))));
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0, w, h);
        const d = x.getImageData(0, 0, w, h).data;
        let lum = 0; let n = 0; let opaqueLight = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 40) continue;
          const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
          lum += l; n++; if (l > 0.92) opaqueLight++;
        }
        // Transparent artwork that is mostly dark/saturated colour → hard to see on dark blue.
        const dark = n > 0 && lum / n < 0.6 && opaqueLight / n < 0.6;
        try { sessionStorage.setItem('logo-tone:' + url, dark ? 'dark' : 'light'); } catch { /* ignore */ }
        resolve(dark);
      } catch { resolve(false); }
    };
    im.onerror = () => resolve(false);
    im.src = url;
  });
  toneCache.set(url, p);
  return p;
}

/** true when the logo should sit on a white card on a dark background (setting: auto | always | never). */
export function useLogoCard(general = {}, src, onDark) {
  const mode = general.logoCard || 'auto';
  const url = src ? img(src) : '';
  const [dark, setDark] = useState(() => (!general.logoDark || general.logoDark === general.logo ? true : null));
  useEffect(() => {
    if (!url || mode !== 'auto' || !onDark) return undefined;
    if (!general.logoDark || general.logoDark === general.logo) { setDark(true); return undefined; }
    let live = true;
    measureTone(url).then((v) => live && setDark(v));
    return () => { live = false; };
  }, [url, mode, onDark, general.logoDark, general.logo]);
  if (!src || mode === 'never') return false;
  if (mode === 'always') return true;
  return !!onDark && !!dark;
}

/**
 * Site logo with the company name. Sizes and "name next to logo" are set in Admin › Settings › General.
 * `place`: header | footer | admin (sidebar, login and loading screens use a fixed, compact size).
 */
export function Logo({ light = false, className = '', place = 'header' }) {
  const { settings } = useSite();
  const g = settings.general || {};
  const src = light ? g.logoDark || g.logo : g.logo;
  // A normal (dark-coloured) logo on a dark background sits on a white card so it stays clear.
  const chip = useLogoCard(g, src, light);
  const clamp = (v, d, min, max) => Math.min(max, Math.max(min, Number(v) || d));
  const admin = place === 'admin';
  const h = place === 'footer' ? clamp(g.logoHeightFooter, 60, 24, 140) : admin ? 40 : clamp(g.logoHeight, 60, 24, 120);
  const hm = place === 'header' ? clamp(g.logoHeightMobile, 46, 20, 90) : h;
  const textPx = admin ? 15 : clamp(g.logoTextSize, 22, 14, 48);
  const name = g.logoText || g.shortName || g.siteName;
  const showName = !src || g.showNameWithLogo !== false;
  // A wide logo image usually already contains the name, so on phones the text is hidden for it.
  const [wide, setWide] = useState(false);
  const style = { '--logo-h': `${h}px`, '--logo-hm': `${hm}px`, '--logo-fs': `${textPx}px` };
  return (
    <span className={`group/logo flex items-center ${admin ? 'gap-2.5' : 'gap-3'} ${className}`} style={style}>
      {src ? (
        chip ? (
          <span className="shrink-0 rounded-xl bg-white px-2 py-1 shadow-lg shadow-black/20 ring-1 ring-white/60">
          <img src={img(src)} alt={showName ? '' : g.siteName} onLoad={(e) => setWide(e.currentTarget.naturalWidth / (e.currentTarget.naturalHeight || 1) > 1.8)} className={`logo-img w-auto object-contain transition-transform duration-500 group-hover/logo:scale-[1.03] ${admin ? 'max-w-[120px]' : 'max-w-[190px] sm:max-w-[280px]'}`} />
          </span>
        ) : (
          <img src={img(src)} alt={showName ? '' : g.siteName} onLoad={(e) => setWide(e.currentTarget.naturalWidth / (e.currentTarget.naturalHeight || 1) > 1.8)} className={`logo-img w-auto object-contain transition-transform duration-500 group-hover/logo:scale-[1.03] ${admin ? 'max-w-[120px]' : 'max-w-[190px] sm:max-w-[280px]'}`} />
        )
      ) : (
        <span className="logo-img relative grid aspect-square shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-primary to-secondary shadow-lg shadow-primary/30">
          <svg viewBox="0 0 64 64" className="h-[72%] w-[72%]">
            <path d="M32 10l17 6.5v12.5c0 11.5-7.4 19.8-17 23-9.6-3.2-17-11.5-17-23V16.5z" fill="none" stroke="var(--c-accent)" strokeWidth="4.5" strokeLinejoin="round" />
            <path d="M24.5 32l5.5 5.5 10.5-11.5" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      )}
      {showName && name && (
        <span className={`min-w-0 ${admin ? 'leading-tight' : 'leading-none'} ${src && wide && place === 'header' ? 'hidden sm:block' : ''}`}>
          <span className={`block font-heading font-extrabold tracking-tight ${admin ? '' : 'logo-name'} ${light ? 'text-white' : 'text-secondary'}`} style={admin ? { fontSize: textPx } : undefined}>{name}</span>
          {g.logoSubText && (
            <span className={`${admin ? '' : 'logo-sub'} mt-1 flex items-center gap-2 font-semibold uppercase tracking-[0.28em] ${light ? 'text-white/70' : 'text-primary'}`} style={admin ? { fontSize: Math.round(textPx * 0.62) } : undefined}>
              <span className="h-px w-4 bg-accent" aria-hidden="true" />{g.logoSubText}
            </span>
          )}
        </span>
      )}
    </span>
  );
}

export function SectionTitle({ eyebrow, title, subtitle, center = true, light = false, className = '' }) {
  return (
    <Reveal className={`${center ? 'mx-auto text-center' : ''} mb-12 max-w-3xl ${className}`}>
      {eyebrow && <span className={`eyebrow ${center ? 'justify-center' : ''} ${light ? '!text-accent' : ''}`}>{eyebrow}</span>}
      <h2 className={`mt-3 text-3xl font-extrabold leading-tight sm:text-4xl lg:text-[2.75rem] ${light ? 'text-white' : 'text-secondary'}`}>{title}</h2>
      {subtitle && <p className={`mt-4 text-base leading-relaxed sm:text-lg ${light ? 'text-white/70' : 'text-slate-600'}`}>{subtitle}</p>}
    </Reveal>
  );
}

export function PageHero({ title, subtitle, image, crumbs = [] }) {
  const { settings } = useSite();
  const bg = img(image || settings.seo?.ogImage);
  return (
    <section className="relative isolate overflow-hidden bg-secondary pb-20 pt-40 text-white sm:pb-24 sm:pt-48">
      {crumbs.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd(settings, crumbs)).replace(/</g, '\\u003c') }} />}
      {bg && <img src={bg} alt="" className="absolute inset-0 -z-20 h-full w-full animate-kenburns object-cover opacity-40" />}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-secondary via-secondary/85 to-secondary/40" />
      <div className="absolute -bottom-px left-0 right-0 -z-10 h-24 bg-gradient-to-t from-black/30 to-transparent" />
      <div className="pointer-events-none absolute -right-24 top-10 -z-10 h-80 w-80 animate-aurora rounded-full bg-primary/40 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 left-1/3 -z-10 h-72 w-72 animate-aurora rounded-full bg-accent/20 blur-3xl [animation-delay:-8s]" />
      <div className="bg-dots pointer-events-none absolute inset-0 -z-10 opacity-[0.06]" />
      <div className="container-x">
        <motion.nav initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-5 flex flex-wrap items-center gap-1.5 text-sm text-white/70" aria-label="Breadcrumb">
          <Link to="/" className="flex items-center gap-1 hover:text-accent"><Home size={14} /> Home</Link>
          {crumbs.map((c) => (
            <span key={c.label} className="flex items-center gap-1.5">
              <ChevronRight size={14} />
              {c.to ? <Link to={c.to} className="hover:text-accent">{c.label}</Link> : <span className="text-white">{c.label}</span>}
            </span>
          ))}
        </motion.nav>
        <h1 className="max-w-4xl text-4xl font-extrabold leading-tight sm:text-5xl lg:text-6xl">
          <SplitText text={title} delay={0.1} />
        </h1>
        {subtitle && (
          <motion.p initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.7 }} className="mt-5 max-w-2xl text-lg text-white/75">
            {subtitle}
          </motion.p>
        )}
        <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.4, duration: 0.8 }} className="mt-8 h-1 w-24 origin-left rounded bg-accent" />
      </div>
    </section>
  );
}

export function EmptyState({ title = 'Nothing here yet', text }) {
  return (
    <div className="rounded-brand border border-dashed border-slate-300 p-12 text-center">
      <p className="font-heading text-lg font-bold text-secondary">{title}</p>
      {text && <p className="mt-2 text-slate-500">{text}</p>}
    </div>
  );
}

export function Html({ html, className = 'prose-brand' }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: html || '' }} />;
}
