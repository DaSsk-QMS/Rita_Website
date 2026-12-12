/**
 * Keeps uploaded files safe across redeploys.
 *
 * Every file saved to the uploads folder is also copied into the database (file_store table).
 * When a file is requested but is missing on disk (e.g. after a redeploy wiped the folder),
 * it is written back from the database and served as normal, so image URLs never change.
 */
import fs from 'fs';
import path from 'path';
import { fileStore, dbInfo } from '../db/odm.js';
import { UPLOAD_DIR, LEGACY_UPLOAD_DIR } from '../middleware/upload.js';

const SAFE = /^(resumes\/)?[\w][\w.\-]{0,180}$/;
const MIME = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.avif': 'image/avif', '.pdf': 'application/pdf',
  '.doc': 'application/msword', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
const mimeOf = (name) => MIME[path.extname(name).toLowerCase()] || 'application/octet-stream';

export const status = { lastError: '', backedUp: 0, restored: 0 };

/** "resumes/x.pdf" → absolute path inside UPLOAD_DIR, or null if the name isn't a plain upload name. */
export function localPath(rel) {
  rel = String(rel || '').replace(/\\/g, '/').replace(/^\/?uploads\//, '').replace(/^\//, '');
  return SAFE.test(rel) ? { rel, file: path.join(UPLOAD_DIR, rel) } : null;
}

/** Copies one stored upload into the database. Never throws: the upload itself already succeeded. */
export async function backupFile(rel, mime) {
  const p = localPath(rel);
  if (!p) return false;
  try {
    const buf = await fs.promises.readFile(p.file);
    await fileStore.put(p.rel, mime || mimeOf(p.rel), buf);
    status.backedUp++;
    return true;
  } catch (e) {
    status.lastError = `${p.rel}: ${e.code || ''} ${e.message}`.trim();
    console.error('⚠️  Could not back up upload to the database:', status.lastError);
    return false;
  }
}

/** Middleware to run after multer: copies req.file into the database. */
export const backupUpload = (sub = '') => async (req, res, next) => {
  if (req.file) await backupFile(sub ? `${sub}/${req.file.filename}` : req.file.filename, req.file.mimetype);
  next();
};

/** Writes a file back from the database if it is missing on disk. Returns true if the file exists afterwards. */
export async function restoreFile(rel) {
  const p = localPath(rel);
  if (!p) return false;
  if (fs.existsSync(p.file)) return true;
  try {
    const f = await fileStore.get(p.rel);
    if (!f) return false;
    await fs.promises.mkdir(path.dirname(p.file), { recursive: true });
    await fs.promises.writeFile(p.file, f.data);
    status.restored++;
    return true;
  } catch (e) {
    console.error('⚠️  Could not restore upload:', p.rel, e.message);
    return false;
  }
}

export async function deleteFile(rel) {
  const p = localPath(rel);
  if (!p) return;
  await fs.promises.unlink(p.file).catch(() => {});
  await fileStore.delete(p.rel).catch(() => {});
}

/** For GET /uploads/*: restores a missing file from the database before express.static serves it. */
export async function restoreOnRequest(req, res, next) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  let rel;
  try { rel = decodeURIComponent(req.path); } catch { return next(); }
  await restoreFile(rel);
  next();
}

const listDir = (dir) => {
  const out = [];
  for (const sub of ['', 'resumes']) {
    let names = [];
    try { names = fs.readdirSync(path.join(dir, sub), { withFileTypes: true }).filter((d) => d.isFile()).map((d) => d.name); } catch { /* none */ }
    for (const n of names) { const rel = sub ? `${sub}/${n}` : n; if (SAFE.test(rel)) out.push(rel); }
  }
  return out;
};

/**
 * Run once at start-up:
 *  - moves files from the old in-app uploads folder into UPLOAD_DIR (when they differ),
 *  - copies any file not yet in the database into it,
 *  - writes back any database file missing on disk.
 */
export async function syncUploads() {
  if (dbInfo().type === 'none') return;
  try {
    if (path.resolve(LEGACY_UPLOAD_DIR) !== path.resolve(UPLOAD_DIR)) {
      for (const rel of listDir(LEGACY_UPLOAD_DIR)) {
        const dest = path.join(UPLOAD_DIR, rel);
        if (!fs.existsSync(dest)) { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(path.join(LEGACY_UPLOAD_DIR, rel), dest); }
      }
    }
    const stored = new Set(await fileStore.names());
    const onDisk = listDir(UPLOAD_DIR);
    let up = 0, down = 0;
    for (const rel of onDisk) if (!stored.has(rel) && (await backupFile(rel))) up++;
    const disk = new Set(onDisk);
    for (const rel of stored) if (!disk.has(rel) && (await restoreFile(rel))) down++;
    if (up || down) console.log(`🗂️  Uploads synced: ${up} copied to the database, ${down} restored to ${UPLOAD_DIR}`);
  } catch (e) {
    status.lastError = e.message;
    console.error('⚠️  Upload sync failed:', e.message);
  }
}

/** Names of all files that have a copy in the database. */
export const storedNames = async () => new Set(await fileStore.names().catch(() => []));
