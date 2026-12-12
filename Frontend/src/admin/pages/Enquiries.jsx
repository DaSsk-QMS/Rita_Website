import LeadsManager from '../components/LeadsManager.jsx';

export default function Enquiries() {
  return (
    <LeadsManager
      endpoint="/admin/enquiries"
      title="Enquiries"
      subtitle="Sales pipeline"
      statuses={['new', 'contacted', 'qualified', 'proposal', 'won', 'lost', 'in-progress', 'closed', 'spam']}
      workflow={{
        board: ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost'],
        priority: true, value: true, followUp: true, keepNew: true,
        templates: [
          { label: 'Thank you – first response', subject: 'Re: {subject}', status: 'contacted', message: 'Hello {name},\n\nThank you for contacting RITA System Assurance about {subject}. One of our assessors will review your requirement and call you shortly.\n\nTo help us prepare, could you share the project scope, applicable standards (e.g. EN 50126/50128/50129) and the expected timeline?\n\nKind regards,' },
          { label: 'Request a call', subject: 'Re: {subject} – a quick call', status: 'contacted', message: 'Hello {name},\n\nThank you for your enquiry. Could you suggest two or three convenient times for a 20-minute call this week so we can understand the system boundary and assessment scope?\n\nKind regards,' },
          { label: 'Proposal sent', subject: 'Proposal – {subject}', status: 'proposal', message: 'Hello {name},\n\nPlease find our proposal for {subject} attached / below. It covers scope, deliverables, schedule and commercials.\n\nWe would be glad to walk you through it. Please let us know a suitable time.\n\nKind regards,' },
          { label: 'Follow-up on proposal', subject: 'Following up – {subject}', message: 'Hello {name},\n\nI wanted to follow up on the proposal we shared for {subject}. Do you have any questions, or would you like us to adjust the scope?\n\nKind regards,' },
        ],
      }}
      exportUrl="/admin/enquiries/export/csv"
      canReply
      renderSummary={(e) => (
        <>
          {(e.service || e.subject) && <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{e.service || e.subject}</span>}
          <span className="truncate text-sm text-slate-500">{e.message}</span>
        </>
      )}
      renderDetail={(e) => (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2 text-xs">
            {e.service && <span className="rounded-full bg-primary/10 px-3 py-1 font-semibold text-primary">{e.service}</span>}
            {e.source && <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">Source: {e.source}</span>}
          </div>
          {e.subject && <p className="font-heading text-lg font-bold text-slate-900">{e.subject}</p>}
          <div className="whitespace-pre-wrap rounded-xl border bg-white p-4 text-sm leading-relaxed text-slate-700">{e.message}</div>
        </div>
      )}
    />
  );
}
