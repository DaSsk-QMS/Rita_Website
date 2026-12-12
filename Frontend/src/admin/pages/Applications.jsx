import toast from 'react-hot-toast';
import { FileDown } from 'lucide-react';
import LeadsManager from '../components/LeadsManager.jsx';
import { download, errMsg } from '../../lib/api.js';
import { abtnPrimary } from '../components/UI.jsx';

export default function Applications() {
  return (
    <LeadsManager
      endpoint="/admin/applications"
      title="Job Applications"
      subtitle="Hiring pipeline"
      statuses={['new', 'reviewing', 'shortlisted', 'interview', 'offered', 'hired', 'rejected', 'withdrawn']}
      canReply
      replySubject={(a) => `Your application – ${a.jobTitle}`}
      searchPlaceholder="Search name, email, position…"
      workflow={{
        board: ['new', 'reviewing', 'shortlisted', 'interview', 'offered', 'hired', 'rejected'],
        rating: true, interview: true,
        templates: [
          { label: 'Application received', subject: 'Your application – {job}', status: 'reviewing', message: 'Hello {name},\n\nThank you for applying for the {job} position at RITA System Assurance. Our team is reviewing your profile and will get back to you soon.\n\nBest regards,\nHR Team' },
          { label: 'Shortlisted', subject: 'Shortlisted – {job}', status: 'shortlisted', message: 'Hello {name},\n\nGood news! Your profile has been shortlisted for the {job} role. We will contact you shortly to schedule an interview.\n\nBest regards,\nHR Team' },
          { label: 'Interview invitation', subject: 'Interview invitation – {job}', status: 'interview', message: 'Hello {name},\n\nWe would like to invite you for an interview for the {job} position.\n\nDate & time: \nMode: \nInterviewer: \n\nPlease confirm your availability by replying to this email.\n\nBest regards,\nHR Team' },
          { label: 'Offer', subject: 'Offer – {job}', status: 'offered', message: 'Hello {name},\n\nWe are pleased to offer you the position of {job} at RITA System Assurance. The offer letter with full details will follow.\n\nCongratulations, and we look forward to working with you.\n\nBest regards,\nHR Team' },
          { label: 'Regret', subject: 'Your application – {job}', status: 'rejected', message: 'Hello {name},\n\nThank you for your interest in the {job} role and for the time you invested. After careful review we will not be moving forward with your application at this time. We will keep your profile on file for future openings.\n\nBest wishes,\nHR Team' },
        ],
      }}
      exportUrl="/admin/applications/export/csv"
      renderSummary={(a) => (
        <>
          <span className="shrink-0 rounded bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-700">{a.jobTitle}</span>
          {a.experience && <span className="truncate text-sm text-slate-500">{a.experience} experience</span>}
        </>
      )}
      renderDetail={(a) => (
        <div className="space-y-4">
          <p className="font-heading text-lg font-bold text-slate-900">{a.jobTitle}</p>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {[['Experience', a.experience], ['Current company', a.currentCompany]].filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">{k}</dt><dd className="font-semibold text-slate-800">{v}</dd></div>
            ))}
            {a.linkedin && <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2"><dt className="text-xs text-slate-500">LinkedIn</dt><dd><a href={a.linkedin} target="_blank" rel="noreferrer" className="break-all font-semibold text-primary hover:underline">{a.linkedin}</a></dd></div>}
          </dl>
          {a.coverLetter && <div className="whitespace-pre-wrap rounded-xl border p-4 text-sm leading-relaxed text-slate-700">{a.coverLetter}</div>}
          {a.resume && (
            <button onClick={() => download(`/admin/applications/${a._id}/resume`).catch((e) => toast.error(errMsg(e)))} className={abtnPrimary}>
              <FileDown size={16} /> Download resume
            </button>
          )}
        </div>
      )}
    />
  );
}
