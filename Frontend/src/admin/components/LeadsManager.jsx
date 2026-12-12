import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Download, Search, RefreshCw, Mail, Phone, Building2, Send, Trash2, List, Columns3, AlarmClock, CalendarClock,
  UserRound, Flag, MessageSquarePlus, History, IndianRupee, Star, Sparkles,
} from 'lucide-react';
import { api, errMsg, download } from '../../lib/api.js';
import { useDebounce } from '../../lib/hooks.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { PageHeader, Drawer, Badge, ConfirmButton, abtnGhost, abtnPrimary, abtnDanger } from './UI.jsx';
import { Spinner } from '../../components/ui/Loaders.jsx';

const fmt = (d) => new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const ago = (d) => {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24); return days < 30 ? `${days} d ago` : fmt(d);
};
const toLocalInput = (d) => (d ? new Date(new Date(d).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
const inr = (n) => (Number(n) ? `₹${Number(n).toLocaleString('en-IN')}` : '');
const PRIORITY = { low: 'bg-slate-100 text-slate-500', normal: 'bg-blue-50 text-blue-600', high: 'bg-amber-100 text-amber-700', urgent: 'bg-red-100 text-red-700' };
const dueState = (d) => {
  if (!d) return null;
  const t = new Date(d).getTime();
  const end = new Date(); end.setHours(23, 59, 59, 999);
  return t < Date.now() ? 'overdue' : t <= end.getTime() ? 'today' : 'later';
};
const DUE_CLS = { overdue: 'text-red-600 bg-red-50', today: 'text-amber-700 bg-amber-50', later: 'text-slate-500 bg-slate-100' };
const TIMELINE_ICON = { note: MessageSquarePlus, email: Mail, status: Flag, assign: UserRound };

function DueChip({ date, label }) {
  const st = dueState(date);
  if (!st) return null;
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${DUE_CLS[st]}`}><AlarmClock size={11} />{label} {st === 'overdue' ? 'overdue' : st === 'today' ? 'today' : new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>;
}

function Stars({ value = 0, onChange }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange(n === value ? 0 : n)} aria-label={`${n} stars`}>
          <Star size={20} className={n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} />
        </button>
      ))}
    </div>
  );
}

/**
 * Inbox + pipeline manager for enquiries, job applications and feedback.
 * `workflow` switches on stages board, owner, priority/rating, dates, timeline and email templates.
 */
export default function LeadsManager({
  endpoint, title, subtitle, statuses, exportUrl, renderSummary, renderDetail, canReply, renderActions, renderAvatar,
  replySubject, searchPlaceholder = 'Search name, email, message…', workflow,
}) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [mine, setMine] = useState(false);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [open, setOpen] = useState(null);
  const [reply, setReply] = useState({ subject: '', message: '', status: '' });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState(() => (workflow && localStorage.getItem(`rita_view_${endpoint}`)) || 'list');
  const [staff, setStaff] = useState([]);
  const [summary, setSummary] = useState(null);
  const [dragId, setDragId] = useState(null);
  const term = useDebounce(q, 350);
  const board = workflow && view === 'board';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = board ? { q: term, limit: 500 } : { q: term, status, page, limit: 20 };
      const { data } = await api.get(endpoint, { params });
      setItems(data.items); setTotal(data.total); setPages(data.pages);
      if (workflow) api.get(`${endpoint}/pipeline/summary`).then((r) => setSummary(r.data)).catch(() => {});
    } catch (e) { toast.error(errMsg(e)); } finally { setLoading(false); }
  }, [endpoint, term, status, page, board, workflow]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [term, status]);
  useEffect(() => { if (workflow) api.get('/admin/staff').then(({ data }) => setStaff(data)).catch(() => {}); }, [workflow]);
  useEffect(() => { if (workflow) localStorage.setItem(`rita_view_${endpoint}`, view); }, [view, endpoint, workflow]);

  const shown = useMemo(() => (mine ? items.filter((i) => i.assignedTo === user?._id) : items), [items, mine, user]);
  const replaceItem = (data) => { setItems((list) => list.map((i) => (i._id === data._id ? data : i))); setOpen((o) => (o && o._id === data._id ? data : o)); };

  const save = async (id, patch, current) => {
    // Workflow endpoints take a patch; the generic ones (feedback) take the whole record.
    const body = workflow ? patch : { ...current, ...patch };
    const { data } = await api.put(`${endpoint}/${id}`, body);
    replaceItem(data);
    return data;
  };
  const update = async (patch) => {
    try { await save(open._id, patch, open); toast.success('Updated'); load(); } catch (e) { toast.error(errMsg(e)); }
  };
  const remove = async (id) => {
    try { await api.delete(`${endpoint}/${id}`); toast.success('Deleted'); setOpen(null); load(); } catch (e) { toast.error(errMsg(e)); }
  };
  const sendReply = async () => {
    if (!reply.message.trim()) return toast.error('Write a message first');
    setBusy(true);
    try {
      const { data } = await api.post(`${endpoint}/${open._id}/reply`, reply);
      toast.success(data.message);
      replaceItem(data.item || data.enquiry);
      setReply((r) => ({ ...r, message: '', status: '' }));
      load();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const addNote = async () => {
    if (!note.trim()) return;
    try { const { data } = await api.post(`${endpoint}/${open._id}/note`, { text: note }); replaceItem(data); setNote(''); } catch (e) { toast.error(errMsg(e)); }
  };

  const openItem = (it) => {
    setOpen(it);
    setNote('');
    setReply({ subject: replySubject ? replySubject(it) : `Re: ${it.subject || it.service || 'Your enquiry'}`, message: '', status: '' });
    if (it.status === 'new' && !workflow?.keepNew) {
      save(it._id, { status: statuses[1] }, it).catch(() => {});
    }
  };

  const onDrop = async (st) => {
    const it = items.find((i) => i._id === dragId);
    setDragId(null);
    if (!it || it.status === st) return;
    setItems((list) => list.map((i) => (i._id === it._id ? { ...i, status: st } : i)));
    try { await save(it._id, { status: st }, it); toast.success(`Moved to ${st}`); load(); } catch (e) { toast.error(errMsg(e)); load(); }
  };

  const applyTemplate = (tpl) => {
    const fill = (s) => s.replaceAll('{name}', open.name || '').replaceAll('{job}', open.jobTitle || '').replaceAll('{subject}', open.subject || open.service || 'your enquiry');
    setReply({ subject: fill(tpl.subject), message: fill(tpl.message), status: tpl.status || '' });
  };

  const card = (it) => (
    <div
      key={it._id}
      draggable
      onDragStart={() => setDragId(it._id)}
      onDragEnd={() => setDragId(null)}
      onClick={() => openItem(it)}
      className={`cursor-grab rounded-xl border bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md active:cursor-grabbing ${dragId === it._id ? 'opacity-40' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="truncate font-semibold text-slate-800">{it.name}</p>
        {it.priority && it.priority !== 'normal' && <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${PRIORITY[it.priority]}`}>{it.priority}</span>}
        {workflow?.rating && it.rating > 0 && <span className="flex items-center gap-0.5 text-xs font-semibold text-amber-500"><Star size={12} className="fill-amber-400" />{it.rating}</span>}
      </div>
      <p className="mt-0.5 truncate text-xs text-slate-500">{it.company || it.jobTitle || it.service || it.email}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <DueChip date={it.followUpAt || it.interviewAt} label={it.interviewAt ? 'Interview' : 'Follow-up'} />
        {inr(it.value) && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">{inr(it.value)}</span>}
        {it.assignedName && <span className="ml-auto grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-primary to-secondary text-[10px] font-bold text-white" title={it.assignedName}>{it.assignedName[0]}</span>}
      </div>
    </div>
  );

  return (
    <div>
      <PageHeader title={title} subtitle={subtitle ? `${subtitle} · ${total} total` : `${total} total`}>
        {workflow && (
          <div className="flex rounded-lg border bg-white p-0.5">
            {[['list', List, 'List'], ['board', Columns3, 'Pipeline']].map(([v, Icon, label]) => (
              <button key={v} onClick={() => setView(v)} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition ${view === v ? 'bg-primary text-white' : 'text-slate-600 hover:bg-slate-50'}`}><Icon size={15} />{label}</button>
            ))}
          </div>
        )}
        <button onClick={load} className={abtnGhost} aria-label="Refresh"><RefreshCw size={15} /></button>
        <button onClick={() => download(exportUrl).catch((e) => toast.error(errMsg(e)))} className={abtnGhost}><Download size={15} /> Export CSV</button>
      </PageHeader>

      {workflow && summary && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ['Open', workflow.board.reduce((t, st) => t + (summary.byStatus[st]?.count || 0), 0), Sparkles, 'text-primary bg-primary/10'],
            ['Overdue', summary.overdue, AlarmClock, 'text-red-600 bg-red-50'],
            ['Due today', summary.dueToday, CalendarClock, 'text-amber-600 bg-amber-50'],
            workflow.value
              ? ['Pipeline value', inr(workflow.board.filter((st) => !['lost'].includes(st)).reduce((t, st) => t + (summary.byStatus[st]?.value || 0), 0)) || '₹0', IndianRupee, 'text-emerald-600 bg-emerald-50']
              : ['Upcoming', summary.upcoming, CalendarClock, 'text-emerald-600 bg-emerald-50'],
          ].map(([label, val, Icon, cls]) => (
            <div key={label} className="flex items-center gap-3 rounded-2xl border bg-white p-4 shadow-sm">
              <span className={`grid h-10 w-10 place-items-center rounded-xl ${cls}`}><Icon size={18} /></span>
              <div><p className="text-xs font-medium text-slate-500">{label}</p><p className="font-heading text-xl font-extrabold text-slate-900">{val}</p></div>
            </div>
          ))}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {!board && ['', ...statuses].map((s) => (
          <button key={s || 'all'} onClick={() => setStatus(s)} className={`rounded-full px-4 py-1.5 text-sm font-semibold capitalize transition ${status === s ? 'bg-primary text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>
            {s || 'All'}{workflow && summary && s && summary.byStatus[s]?.count ? <span className="ml-1.5 opacity-70">{summary.byStatus[s].count}</span> : null}
          </button>
        ))}
        {workflow && (
          <label className="ml-auto flex cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-slate-600">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="accent-[var(--c-primary)]" /> Assigned to me
          </label>
        )}
      </div>

      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder} className="input !py-2 !pl-9" /></div>
      </div>

      {board ? (
        loading ? <div className="py-16 text-center text-primary"><Spinner /></div> : (
          <div className="flex gap-4 overflow-x-auto pb-4">
            {workflow.board.map((st) => {
              const col = shown.filter((i) => i.status === st);
              return (
                <div key={st} onDragOver={(e) => e.preventDefault()} onDrop={() => onDrop(st)} className={`flex w-72 shrink-0 flex-col rounded-2xl bg-slate-200/60 p-3 transition ${dragId ? 'ring-2 ring-dashed ring-primary/20' : ''}`}>
                  <div className="mb-3 flex items-center justify-between px-1">
                    <span className="flex items-center gap-2"><Badge value={st} /><span className="text-xs font-semibold text-slate-500">{col.length}</span></span>
                    {workflow.value && <span className="text-xs font-semibold text-emerald-700">{inr(col.reduce((t, i) => t + (Number(i.value) || 0), 0))}</span>}
                  </div>
                  <div className="flex min-h-24 flex-col gap-2">{col.map(card)}{!col.length && <p className="rounded-xl border-2 border-dashed border-slate-300 p-4 text-center text-xs text-slate-400">Drop here</p>}</div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? <div className="py-16 text-center text-primary"><Spinner /></div> : (
            <ul className="divide-y">
              {shown.map((it) => (
                <li key={it._id}>
                  <button onClick={() => openItem(it)} className={`flex w-full items-start gap-4 p-4 text-left transition hover:bg-slate-50 ${it.status === 'new' ? 'bg-primary/[0.03]' : ''}`}>
                    <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${it.status === 'new' ? 'bg-primary' : 'bg-transparent'}`} />
                    {renderAvatar ? renderAvatar(it) : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary to-secondary text-sm font-bold text-white">{it.name?.[0]?.toUpperCase()}</span>}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-3">
                        <span className={`truncate ${it.status === 'new' ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'}`}>{it.name} <span className="font-normal text-slate-400">&lt;{it.email}&gt;</span></span>
                        <span className="shrink-0 text-xs text-slate-400">{fmt(it.createdAt)}</span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-2">{renderSummary(it)}</span>
                      {workflow && (
                        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {it.priority && it.priority !== 'normal' && <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${PRIORITY[it.priority]}`}>{it.priority}</span>}
                          <DueChip date={it.followUpAt || it.interviewAt} label={it.interviewAt ? 'Interview' : 'Follow-up'} />
                          {it.assignedName && <span className="inline-flex items-center gap-1 text-[11px] text-slate-500"><UserRound size={11} />{it.assignedName}</span>}
                          {inr(it.value) && <span className="text-[11px] font-semibold text-emerald-700">{inr(it.value)}</span>}
                        </span>
                      )}
                    </span>
                    <Badge value={it.status} />
                  </button>
                </li>
              ))}
              {!shown.length && <li className="py-16 text-center text-slate-400">Nothing here yet</li>}
            </ul>
          )}
          {pages > 1 && (
            <div className="flex items-center justify-between border-t p-4 text-sm">
              <span className="text-slate-500">Page {page} of {pages}</span>
              <div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={abtnGhost}>Previous</button><button disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className={abtnGhost}>Next</button></div>
            </div>
          )}
        </div>
      )}

      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.name || ''} footer={open && <ConfirmButton onConfirm={() => remove(open._id)} className={abtnDanger}><Trash2 size={15} /> Delete</ConfirmButton>}>
        {open && (
          <div className="space-y-6">
            <div className="flex flex-wrap gap-4 text-sm">
              <a href={`mailto:${open.email}`} className="flex items-center gap-1.5 text-primary hover:underline"><Mail size={15} />{open.email}</a>
              {open.phone && <a href={`tel:${open.phone}`} className="flex items-center gap-1.5 text-primary hover:underline"><Phone size={15} />{open.phone}</a>}
              {open.company && <span className="flex items-center gap-1.5 text-slate-600"><Building2 size={15} />{open.company}</span>}
            </div>
            <p className="text-xs text-slate-400">Received {fmt(open.createdAt)}</p>
            {renderDetail(open)}
            {renderActions?.(open, (next) => replaceItem(next))}

            <div className="grid gap-4 rounded-xl border bg-slate-50/60 p-4 sm:grid-cols-2">
              <div>
                <label className="label">{workflow ? 'Stage' : 'Status'}</label>
                <select className="input" value={open.status} onChange={(e) => update({ status: e.target.value })}>
                  {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              {workflow && (
                <div>
                  <label className="label">Owner</label>
                  <select className="input" value={open.assignedTo || ''} onChange={(e) => update({ assignedTo: e.target.value })}>
                    <option value="">Unassigned</option>
                    {staff.map((s) => <option key={s._id} value={s._id}>{s.name}{s._id === user?._id ? ' (me)' : ''}</option>)}
                  </select>
                </div>
              )}
              {workflow?.priority && (
                <div>
                  <label className="label">Priority</label>
                  <select className="input" value={open.priority || 'normal'} onChange={(e) => update({ priority: e.target.value })}>
                    {['low', 'normal', 'high', 'urgent'].map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
              )}
              {workflow?.value && (
                <div>
                  <label className="label">Estimated value (₹)</label>
                  <input type="number" min="0" className="input" defaultValue={open.value || ''} key={`v${open._id}${open.updatedAt}`} onBlur={(e) => Number(e.target.value || 0) !== Number(open.value || 0) && update({ value: e.target.value })} />
                </div>
              )}
              {workflow?.followUp && (
                <div>
                  <label className="label">Next follow-up</label>
                  <input type="datetime-local" className="input" defaultValue={toLocalInput(open.followUpAt)} key={`f${open._id}${open.updatedAt}`} onBlur={(e) => e.target.value !== toLocalInput(open.followUpAt) && update({ followUpAt: e.target.value ? new Date(e.target.value).toISOString() : '' })} />
                </div>
              )}
              {workflow?.interview && (
                <>
                  <div>
                    <label className="label">Interview date &amp; time</label>
                    <input type="datetime-local" className="input" defaultValue={toLocalInput(open.interviewAt)} key={`i${open._id}${open.updatedAt}`} onBlur={(e) => e.target.value !== toLocalInput(open.interviewAt) && update({ interviewAt: e.target.value ? new Date(e.target.value).toISOString() : '' })} />
                  </div>
                  <div>
                    <label className="label">Interview mode</label>
                    <select className="input" value={open.interviewMode || ''} onChange={(e) => update({ interviewMode: e.target.value })}>
                      {['', 'In person', 'Video call', 'Phone'].map((m) => <option key={m} value={m}>{m || 'Not set'}</option>)}
                    </select>
                  </div>
                </>
              )}
              {workflow?.rating && (
                <div>
                  <label className="label">Candidate rating</label>
                  <Stars value={open.rating || 0} onChange={(n) => update({ rating: n })} />
                </div>
              )}
            </div>

            <div>
              <label className="label">Internal notes</label>
              <textarea className="input" rows={3} defaultValue={open.notes} key={open._id + (open.updatedAt || '')} onBlur={(e) => e.target.value !== (open.notes || '') && update({ notes: e.target.value })} placeholder="Only visible to admins. Saved when you click outside." />
            </div>

            {canReply && (
              <div className="rounded-xl border bg-slate-50 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="font-heading font-bold text-slate-800">Email {workflow?.interview ? 'candidate' : 'reply'}</p>
                  {workflow?.templates?.length > 0 && (
                    <select className="input !w-auto !py-1.5 text-xs" value="" onChange={(e) => e.target.value !== '' && applyTemplate(workflow.templates[e.target.value])}>
                      <option value="">Use a template…</option>
                      {workflow.templates.map((t, i) => <option key={t.label} value={i}>{t.label}</option>)}
                    </select>
                  )}
                </div>
                <input className="input mb-2" value={reply.subject} onChange={(e) => setReply((r) => ({ ...r, subject: e.target.value }))} placeholder="Subject" />
                <textarea className="input" rows={6} value={reply.message} onChange={(e) => setReply((r) => ({ ...r, message: e.target.value }))} placeholder={`Hello ${open.name},\n\n…`} />
                {reply.status && <p className="mt-2 text-xs text-slate-500">Sending also moves this record to <Badge value={reply.status} />.</p>}
                <button onClick={sendReply} disabled={busy} className={`${abtnPrimary} mt-3`}>{busy ? <Spinner className="h-4 w-4" /> : <Send size={15} />} Send email</button>
              </div>
            )}

            {workflow && (
              <div>
                <p className="mb-3 flex items-center gap-2 font-heading font-bold text-slate-800"><History size={16} /> Activity</p>
                <div className="mb-4 flex gap-2">
                  <input className="input !py-2" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addNote()} placeholder="Log a call, meeting or note…" />
                  <button onClick={addNote} className={abtnPrimary}><MessageSquarePlus size={15} /> Add</button>
                </div>
                <ol className="relative space-y-4 border-l-2 border-slate-100 pl-5">
                  {[...(open.timeline || [])].reverse().map((t, i) => {
                    const Icon = TIMELINE_ICON[t.type] || Flag;
                    return (
                      <li key={i} className="relative">
                        <span className="absolute -left-[31px] grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-primary/10 text-primary"><Icon size={12} /></span>
                        <p className="whitespace-pre-wrap text-sm text-slate-700">{t.text}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{t.by} · {ago(t.at)}</p>
                      </li>
                    );
                  })}
                  <li className="relative">
                    <span className="absolute -left-[31px] grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-emerald-100 text-emerald-600"><Sparkles size={12} /></span>
                    <p className="text-sm text-slate-700">Received from the website</p>
                    <p className="mt-0.5 text-xs text-slate-400">{fmt(open.createdAt)}</p>
                  </li>
                </ol>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
