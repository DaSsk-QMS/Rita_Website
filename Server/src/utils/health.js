import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import {
  User, Service, Post, Job, Slide, PageSeo, Enquiry, Application, Activity, GalleryItem, Client, TeamMember,
  Testimonial, Location, Media,
} from '../models/index.js';
import { dbInfo } from '../db/odm.js';
import { getSettings } from './settings.js';
import { UPLOAD_DIR, UPLOAD_DIR_SOURCE } from '../middleware/upload.js';
import { storedNames, status as uploadStatus } from './uploadStore.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../../../Frontend/dist');
const ROOT_PKG = path.resolve(__dirname, '../../package.json');
const DAY = 864e5;

function folderStats(dir) {
  let files = 0; let bytes = 0;
  const walk = (d) => {
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else { files += 1; try { bytes += fs.statSync(p).size; } catch { /* ignore */ } }
    }
  };
  walk(dir);
  return { files, bytes };
}

const isPlaceholder = (v) => /yourdomain\.com|example\.com|00000\s?00000|^\+?91\s?0+$|^9?10{9,}$/i.test(String(v || ''));
const bareSocial = (v) => /^https?:\/\/(www\.)?(linkedin|facebook|x|twitter|instagram|youtube)\.com\/?$/i.test(String(v || '').trim());

/** Collects every "/uploads/…" path mentioned in content so missing files can be reported. */
function collectUploads(value, out, depth = 0) {
  if (depth > 6 || value == null) return;
  if (typeof value === 'string') {
    for (const m of value.matchAll(/\/uploads\/([\w.\-/]+)/g)) if (!m[1].startsWith('resumes/')) out.add(m[1]);
    return;
  }
  if (Array.isArray(value)) { value.forEach((v) => collectUploads(v, out, depth + 1)); return; }
  if (typeof value === 'object' && !(value instanceof Date)) Object.values(value).forEach((v) => collectUploads(v, out, depth + 1));
}

export async function siteHealth(req) {
  const issues = [];
  const add = (level, area, title, detail, fix) => issues.push({ level, area, title, detail, fix });
  const s = await getSettings();
  const now = Date.now();

  // ---------- Server & database ----------
  const t0 = Date.now();
  let dbOk = true;
  try { await User.countDocuments(); } catch { dbOk = false; }
  const dbLatency = Date.now() - t0;
  const db = dbInfo();
  if (!dbOk) add('critical', 'Server', 'Database is not responding', 'The website cannot load or save content.', null);
  if (db.type === 'memory') add(process.env.NODE_ENV === 'production' ? 'critical' : 'info', 'Server', 'Temporary in-memory database', 'All data is lost when the server restarts. Configure MySQL (DB_HOST, DB_NAME, DB_USER, DB_PASSWORD).', null);
  const prod = process.env.NODE_ENV === 'production';
  if (!prod) add('warning', 'Server', 'Not running in production mode', 'Set NODE_ENV=production on the live server for security headers, HSTS and faster responses.', null);
  if (!fs.existsSync(DIST_DIR)) add('info', 'Server', 'Website build not found on this server', 'Run "npm run build" so the API also serves the website (single-app hosting).', null);
  const backedUp = db.type === 'mysql';
  if (!backedUp && UPLOAD_DIR_SOURCE === 'app') add('warning', 'Server', 'Uploads are stored inside the app folder', 'A redeploy can delete uploaded images. Connect MySQL (uploads are then copied into the database) or set UPLOAD_DIR to a folder outside the app.', null);
  if (uploadStatus.lastError) add('warning', 'Server', 'An upload could not be copied to the database', `${uploadStatus.lastError}. The file is on disk but may be lost on the next redeploy. Ask the host to raise MySQL max_allowed_packet, or upload a smaller file.`, '/admin/media');
  let uploadsWritable = true;
  try { fs.accessSync(UPLOAD_DIR, fs.constants.W_OK); } catch { uploadsWritable = false; add('critical', 'Server', 'Upload folder is not writable', 'Image and resume uploads will fail.', null); }
  const uploads = folderStats(UPLOAD_DIR);

  // ---------- Security ----------
  const secret = process.env.JWT_SECRET || '';
  if (secret.length < 32 || /change|dev-only/i.test(secret)) add('critical', 'Security', 'Weak login signing key', 'JWT_SECRET is short or a placeholder. Remove it (a strong key is generated automatically) or set 32+ random characters.', null);
  const https = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (prod && !https) add('critical', 'Security', 'Website is not served over HTTPS', 'Enable SSL for the domain so logins and forms are encrypted.', null);
  if (prod && !process.env.CLIENT_URL) add('info', 'Security', 'CLIENT_URL is not set', 'Cross-site API access is blocked (safe). Set CLIENT_URL=https://yourdomain only if the site is hosted separately; it is also used in password-reset links.', null);
  if (process.env.CSP === 'off') add('warning', 'Security', 'Content-Security-Policy is switched off', 'Remove CSP=off from the environment to restore script protection.', null);
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@rita.local').toLowerCase();
  const defaultAdmin = await User.findOne({ email: adminEmail }).select('+password');
  if (defaultAdmin) {
    const weak = ['Admin@12345', 'Admin@12345678', process.env.ADMIN_PASSWORD].filter(Boolean);
    for (const pw of weak) {
      // eslint-disable-next-line no-await-in-loop
      if (await defaultAdmin.matchPassword(pw)) { add('critical', 'Security', 'Default admin password is still in use', `Change the password of ${adminEmail} in My Profile.`, '/admin/profile'); break; }
    }
  }
  if (adminEmail.endsWith('.local')) add('warning', 'Security', 'Admin account uses a placeholder email', 'Password-reset emails cannot reach admin@rita.local. Change the email in My Profile.', '/admin/profile');
  const [failed24h, locked, admins, staleUsers] = await Promise.all([
    Activity.countDocuments({ action: 'login.failed', createdAt: { $gte: new Date(now - DAY) } }),
    User.countDocuments({ lockUntil: { $gt: new Date() } }),
    User.countDocuments({ role: 'admin', active: true }),
    User.find({ active: true }).select('name lastLogin createdAt').lean(),
  ]);
  if (failed24h >= 10) add('warning', 'Security', `${failed24h} failed logins in the last 24 hours`, 'Someone may be guessing passwords. Review the Security Centre.', '/admin/security');
  if (locked) add('warning', 'Security', `${locked} account(s) locked`, 'Accounts lock for 15 minutes after 5 wrong passwords.', '/admin/security');
  if (admins > 3) add('info', 'Security', `${admins} admin accounts`, 'Give the admin role only to people who manage users and email settings; use editor for content.', '/admin/users');
  const idle = staleUsers.filter((u) => new Date(u.lastLogin || u.createdAt).getTime() < now - 90 * DAY);
  if (idle.length) add('info', 'Security', `${idle.length} active user(s) have not logged in for 90+ days`, idle.map((u) => u.name).join(', ') + '. Deactivate accounts that are no longer used.', '/admin/users');

  // ---------- Business details & email ----------
  const c = s.contact || {};
  const placeholders = ['email', 'email2', 'phone', 'whatsapp'].filter((k) => isPlaceholder(c[k]));
  if (placeholders.length) add('critical', 'Content', 'Contact details are still placeholders', `Update ${placeholders.join(', ')} so visitors can reach you.`, '/admin/settings/contact');
  const socials = Object.entries(s.social || {}).filter(([, v]) => bareSocial(v)).map(([k]) => k);
  if (socials.length) add('warning', 'Content', 'Social links point to home pages, not your profiles', `${socials.join(', ')} link to the network home page. Add your profile URLs or clear them to hide the icons.`, '/admin/settings/social');
  const smtpOn = !!((s.smtp?.host && s.smtp?.user) || process.env.SMTP_HOST);
  if (!smtpOn) add('warning', 'Email', 'Email (SMTP) is not configured', 'Enquiry notifications, auto-replies, applicant emails and password resets are not sent.', '/admin/settings/smtp');
  if (!s.general?.logo) add('info', 'Branding', 'No logo image uploaded', 'The text logo is shown. Upload a logo in General settings.', '/admin/settings/general');
  if (!s.general?.favicon) add('info', 'Branding', 'No favicon uploaded', 'Upload a small square icon for browser tabs.', '/admin/settings/general');
  if (s.general?.maintenanceMode) add('warning', 'Content', 'Maintenance mode is ON', 'Visitors only see the maintenance page.', '/admin/settings/general');

  // ---------- SEO ----------
  const seo = s.seo || {};
  if (!seo.siteUrl || /localhost/.test(seo.siteUrl)) add('warning', 'SEO', 'Site URL is not set to the live domain', 'Canonical links, sitemap and social previews use it. Set it in SEO settings, e.g. https://www.yourcompany.com', '/admin/settings/seo');
  if (!seo.allowIndexing) add('critical', 'SEO', 'Search engines are blocked', 'robots.txt tells Google not to index the site.', '/admin/settings/seo');
  if (!seo.googleSiteVerification) add('info', 'SEO', 'Google Search Console not verified', 'Add the verification code to track rankings and indexing.', '/admin/settings/seo');
  if (!seo.googleAnalyticsId) add('info', 'SEO', 'Google Analytics not connected', 'Built-in visitor analytics work without it; add a G- ID for Google reports.', '/admin/settings/seo');
  if ((seo.metaDescription || '').length > 165) add('info', 'SEO', 'Home meta description is long', `${seo.metaDescription.length} characters; Google shows about 155.`, '/admin/settings/seo');
  if (!seo.streetAddress || !seo.postalCode) add('info', 'SEO', 'Local SEO address is incomplete', 'Street address and PIN code help Google Maps / local results.', '/admin/settings/seo');

  const [pageSeo, posts, services, slides, jobs] = await Promise.all([
    PageSeo.find().lean(), Post.find().lean(), Service.find().lean(), Slide.find().lean(), Job.find().lean(),
  ]);
  const noDesc = pageSeo.filter((p) => !p.description);
  if (noDesc.length) add('warning', 'SEO', `${noDesc.length} page(s) have no meta description`, noDesc.map((p) => p.path).join(', '), '/admin/page-seo');
  const published = posts.filter((p) => p.status === 'published');
  const thinPosts = published.filter((p) => !p.excerpt || !p.coverImage);
  if (thinPosts.length) add('info', 'SEO', `${thinPosts.length} published article(s) missing excerpt or cover image`, thinPosts.map((p) => p.title).slice(0, 5).join(' · '), '/admin/posts');
  const lastPost = published.reduce((m, p) => Math.max(m, new Date(p.publishedAt || p.createdAt).getTime()), 0);
  if (!lastPost || lastPost < now - 60 * DAY) add('info', 'Content', 'No new article for 60+ days', 'Regular insights help search ranking and show expertise.', '/admin/posts');

  // ---------- Content ----------
  if (!slides.some((sl) => sl.active)) add('warning', 'Content', 'Home slideshow has no active slides', 'The hero area falls back to defaults.', '/admin/slides');
  const noImg = services.filter((sv) => sv.active && !sv.image);
  if (noImg.length) add('info', 'Content', `${noImg.length} service(s) without an image`, noImg.map((x) => x.title).join(', '), '/admin/services');
  const expired = jobs.filter((j) => j.active && j.deadline && new Date(j.deadline).getTime() < now);
  if (expired.length) add('warning', 'Content', `${expired.length} job posting(s) are past their deadline but still live`, expired.map((j) => j.title).join(', '), '/admin/jobs');
  const unsplash = [...slides.map((x) => x.image), ...services.map((x) => x.image)].filter((u) => /images\.unsplash\.com/.test(u || '')).length;
  if (unsplash) add('info', 'Content', `${unsplash} slide/service image(s) are stock photos`, 'Replace them with your own project photos for a more authentic site.', '/admin/slides');

  // Missing uploaded files referenced by content
  const refs = new Set();
  const [gallery, clients, team, testimonials, locations, media] = await Promise.all([
    GalleryItem.find().lean(), Client.find().lean(), TeamMember.find().lean(), Testimonial.find().lean(), Location.find().lean(), Media.countDocuments(),
  ]);
  collectUploads([s, posts, services, slides, gallery, clients, team, testimonials, locations], refs);
  const stored = await storedNames();
  const missing = [...refs].filter((f) => !stored.has(f) && !fs.existsSync(path.join(UPLOAD_DIR, path.normalize(f).replace(/^(\.\.[/\\])+/, ''))));
  if (missing.length) add('critical', 'Content', `${missing.length} image(s) used on the site are missing on the server`, `These were lost before uploads were backed up in the database: ${missing.slice(0, 6).join(', ')}${missing.length > 6 ? '…' : ''}. Re-upload them once; new uploads are kept safe.`, '/admin/media');

  // ---------- Leads ----------
  const [staleEnq, overdue, newApps] = await Promise.all([
    Enquiry.countDocuments({ status: 'new', createdAt: { $lt: new Date(now - 2 * DAY) } }),
    Enquiry.countDocuments({ followUpAt: { $lt: new Date() }, status: { $nin: ['won', 'lost', 'closed', 'spam'] } }),
    Application.countDocuments({ status: 'new', createdAt: { $lt: new Date(now - 7 * DAY) } }),
  ]);
  if (staleEnq) add('warning', 'Leads', `${staleEnq} enquiry(ies) unanswered for 2+ days`, 'Fast replies win more work.', '/admin/enquiries');
  if (overdue) add('warning', 'Leads', `${overdue} enquiry follow-up(s) overdue`, 'Open the pipeline to follow up.', '/admin/enquiries');
  if (newApps) add('info', 'Leads', `${newApps} job application(s) waiting 7+ days`, 'Review or reply to applicants.', '/admin/applications');

  const weights = { critical: 15, warning: 5, info: 1 };
  const score = Math.max(0, 100 - issues.reduce((t, i) => t + weights[i.level], 0));
  const order = { critical: 0, warning: 1, info: 2 };
  issues.sort((a, b) => order[a.level] - order[b.level]);
  let version = '';
  try { version = JSON.parse(fs.readFileSync(ROOT_PKG, 'utf8')).version; } catch { /* ignore */ }

  return {
    score,
    grade: score >= 90 ? 'Excellent' : score >= 75 ? 'Good' : score >= 50 ? 'Needs attention' : 'Poor',
    checkedAt: new Date().toISOString(),
    counts: { critical: issues.filter((i) => i.level === 'critical').length, warning: issues.filter((i) => i.level === 'warning').length, info: issues.filter((i) => i.level === 'info').length },
    issues,
    server: {
      node: process.version,
      app: version,
      environment: process.env.NODE_ENV || 'development',
      uptimeSec: Math.round(process.uptime()),
      memoryMb: Math.round(process.memoryUsage().rss / 1048576),
      systemMemory: { totalMb: Math.round(os.totalmem() / 1048576), freeMb: Math.round(os.freemem() / 1048576) },
      load: os.loadavg().map((n) => +n.toFixed(2)),
      platform: `${os.type()} ${os.arch()}`,
      database: { ok: dbOk, type: db.type, latencyMs: dbLatency },
      uploads: { ...uploads, writable: uploadsWritable, external: UPLOAD_DIR_SOURCE !== 'app', location: UPLOAD_DIR_SOURCE, backedUpInDb: backedUp, mediaItems: media },
      websiteBuilt: fs.existsSync(DIST_DIR),
      https,
      smtp: smtpOn,
    },
  };
}
