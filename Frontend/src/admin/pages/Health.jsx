import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { motion } from 'framer-motion';
import {
  RefreshCw, OctagonAlert, TriangleAlert, Info, ArrowRight, Server, Database, HardDrive, Cpu, Clock, Lock, Mail, Globe2,
  ShieldCheck, CheckCircle2,
} from 'lucide-react';
import { api, errMsg } from '../../lib/api.js';
import { PageHeader, Panel, abtnGhost } from '../components/UI.jsx';
import { PageLoader } from '../../components/ui/Loaders.jsx';

const LEVEL = {
  critical: { icon: OctagonAlert, cls: 'border-red-200 bg-red-50/60', icls: 'bg-red-100 text-red-600', label: 'Critical' },
  warning: { icon: TriangleAlert, cls: 'border-amber-200 bg-amber-50/50', icls: 'bg-amber-100 text-amber-600', label: 'Warning' },
  info: { icon: Info, cls: 'border-slate-200 bg-white', icls: 'bg-blue-50 text-blue-600', label: 'Suggestion' },
};
const size = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);
const uptime = (s) => { const d = Math.floor(s / 86400); const h = Math.floor((s % 86400) / 3600); const m = Math.floor((s % 3600) / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`; };

function Gauge({ score }) {
  const color = score >= 75 ? '#10b981' : score >= 50 ? '#f59e0b' : '#ef4444';
  const r = 54; const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 140 140" className="h-40 w-40 -rotate-90">
      <circle cx="70" cy="70" r={r} fill="none" stroke="#e2e8f0" strokeWidth="12" />
      <motion.circle cx="70" cy="70" r={r} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" strokeDasharray={c}
        initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c - (score / 100) * c }} transition={{ duration: 1.2, ease: 'easeOut' }} />
    </svg>
  );
}

export default function Health() {
  const [d, setD] = useState(null);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('all');
  const load = useCallback(async () => {
    setLoading(true);
    try { const { data } = await api.get('/admin/health'); setD(data); } catch (e) { toast.error(errMsg(e)); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!d) return <PageLoader />;

  const areas = ['all', ...new Set(d.issues.map((i) => i.area))];
  const list = d.issues.filter((i) => filter === 'all' || i.area === filter);
  const sv = d.server;
  const facts = [
    [Server, 'Environment', sv.environment === 'production' ? 'Production' : 'Development',  sv.environment === 'production'],
    [Database, 'Database', `${sv.database.type === 'mysql' ? 'MySQL' : sv.database.type === 'memory' ? 'In-memory (temporary)' : 'Not connected'} · ${sv.database.latencyMs} ms`, sv.database.ok && sv.database.type === 'mysql'],
    [Lock, 'HTTPS', sv.https ? 'Secure' : 'Not secure', sv.https],
    [Mail, 'Email (SMTP)', sv.smtp ? 'Configured' : 'Not configured', sv.smtp],
    [HardDrive, 'Uploads', `${sv.uploads.files} files · ${size(sv.uploads.bytes)}${sv.uploads.backedUpInDb ? ' · backed up in database' : ''}`, sv.uploads.writable && (sv.uploads.external || sv.uploads.backedUpInDb)],
    [Globe2, 'Website build', sv.websiteBuilt ? 'Served by this app' : 'Not built here', sv.websiteBuilt],
    [Cpu, 'Memory', `${sv.memoryMb} MB app · ${Math.round(sv.systemMemory.freeMb / 1024 * 10) / 10} GB free`, true],
    [Clock, 'Uptime', `${uptime(sv.uptimeSec)} · Node ${sv.node}`, true],
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Site Health" subtitle={`Configuration, content, SEO and security checks · checked ${new Date(d.checkedAt).toLocaleTimeString('en-IN')}`}>
        <Link to="/admin/security" className={abtnGhost}><ShieldCheck size={15} /> Security Centre</Link>
        <button onClick={load} disabled={loading} className={abtnGhost}><RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Re-check</button>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel className="lg:col-span-1">
          <div className="flex flex-col items-center text-center">
            <div className="relative">
              <Gauge score={d.score} />
              <div className="absolute inset-0 grid place-items-center"><div><p className="font-heading text-4xl font-extrabold text-slate-900">{d.score}</p><p className="text-xs text-slate-500">out of 100</p></div></div>
            </div>
            <p className="mt-2 font-heading text-lg font-bold text-slate-800">{d.grade}</p>
            <div className="mt-4 grid w-full grid-cols-3 gap-2 text-center">
              {['critical', 'warning', 'info'].map((l) => {
                const L = LEVEL[l];
                return <div key={l} className={`rounded-xl border p-3 ${L.cls}`}><p className="font-heading text-2xl font-extrabold text-slate-900">{d.counts[l]}</p><p className="text-xs text-slate-500">{L.label}{d.counts[l] === 1 ? '' : 's'}</p></div>;
              })}
            </div>
          </div>
        </Panel>
        <Panel title="Server & services" className="lg:col-span-2">
          <div className="grid gap-3 sm:grid-cols-2">
            {facts.map(([Icon, label, value, good]) => (
              <div key={label} className="flex items-center gap-3 rounded-xl border p-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${good ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}><Icon size={18} /></span>
                <div className="min-w-0"><p className="text-xs text-slate-500">{label}</p><p className="truncate text-sm font-semibold text-slate-800">{value}</p></div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel title={`Issues & recommendations (${d.issues.length})`} actions={
        <div className="flex flex-wrap gap-1">
          {areas.map((a) => <button key={a} onClick={() => setFilter(a)} className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${filter === a ? 'bg-primary text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{a}</button>)}
        </div>
      }>
        {list.length ? (
          <ul className="space-y-3">
            {list.map((i, n) => {
              const L = LEVEL[i.level];
              return (
                <motion.li key={i.title} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: n * 0.03 }} className={`flex items-start gap-4 rounded-xl border p-4 ${L.cls}`}>
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${L.icls}`}><L.icon size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-800">{i.title} <span className="ml-1 rounded bg-white/70 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">{i.area}</span></p>
                    <p className="mt-1 text-sm text-slate-600">{i.detail}</p>
                  </div>
                  {i.fix && <Link to={i.fix} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-primary shadow-sm hover:bg-primary hover:text-white">Fix <ArrowRight size={14} /></Link>}
                </motion.li>
              );
            })}
          </ul>
        ) : <p className="flex items-center justify-center gap-2 py-10 text-emerald-600"><CheckCircle2 /> No issues in this area</p>}
      </Panel>
    </div>
  );
}
