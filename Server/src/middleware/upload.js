import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** The old default, inside the app folder. A redeploy can replace this folder. */
export const LEGACY_UPLOAD_DIR = path.resolve(__dirname, '../../uploads');

/**
 * Where uploads are kept on disk:
 * 1. UPLOAD_DIR from the environment, if set.
 * 2. In production, a folder in the hosting account's home directory (~/rita-uploads),
 *    outside the deployed app, so a redeploy (e.g. Hostinger Git deploy) doesn't touch it.
 * 3. Otherwise the app's own uploads folder.
 * Every upload is also copied into the database (see utils/uploadStore.js), so files come back
 * even if the disk folder is ever lost.
 */
function pickUploadDir() {
  const tryDir = (d) => {
    try { fs.mkdirSync(path.join(d, 'resumes'), { recursive: true }); fs.accessSync(d, fs.constants.W_OK); return d; } catch { return null; }
  };
  if (process.env.UPLOAD_DIR) {
    const d = path.resolve(process.env.UPLOAD_DIR);
    if (tryDir(d)) return { dir: d, source: 'env' };
    console.warn(`⚠️  UPLOAD_DIR ${d} is not writable, using a fallback folder`);
  }
  if (process.env.NODE_ENV === 'production') {
    const home = os.homedir();
    const d = home && path.join(home, 'rita-uploads');
    if (d && !LEGACY_UPLOAD_DIR.startsWith(d) && tryDir(d)) return { dir: d, source: 'home' };
  }
  tryDir(LEGACY_UPLOAD_DIR);
  return { dir: LEGACY_UPLOAD_DIR, source: 'app' };
}
const picked = pickUploadDir();
export const UPLOAD_DIR = picked.dir;
/** 'env' | 'home' | 'app' — 'app' means the folder can be replaced by a redeploy. */
export const UPLOAD_DIR_SOURCE = picked.source;

const storage = (sub = '') =>
  multer.diskStorage({
    destination: (req, file, cb) => cb(null, path.join(UPLOAD_DIR, sub)),
    filename: (req, file, cb) => {
      // The extension comes from the checked MIME type, never from the uploaded name,
      // so "evil.html" sent as image/png is stored as .png and served as an image.
      const ext = EXT_BY_MIME[file.mimetype] || '.bin';
      const base = path
        .basename(file.originalname, ext)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 40);
      cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${base}${ext}`);
    },
  });

const EXT_BY_MIME = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/svg+xml': '.svg',
  'image/x-icon': '.ico', 'image/vnd.microsoft.icon': '.ico', 'image/avif': '.avif',
  'application/pdf': '.pdf', 'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
};
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|svg|ico|avif)$/i;
const DOC_EXT = /\.(pdf|docx?)$/i;

const IMAGE_TYPES = /^image\/(jpeg|png|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon|avif)$/;
const DOC_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export const uploadImage = multer({
  storage: storage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 20 },
  fileFilter: (req, file, cb) =>
    IMAGE_TYPES.test(file.mimetype) && IMAGE_EXT.test(file.originalname) ? cb(null, true) : cb(Object.assign(new Error('Only image files are allowed (JPG, PNG, WebP, GIF, SVG, ICO, AVIF)'), { status: 400 })),
});

export const uploadResume = multer({
  storage: storage('resumes'),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 30 },
  fileFilter: (req, file, cb) =>
    DOC_TYPES.includes(file.mimetype) && DOC_EXT.test(file.originalname)
      ? cb(null, true)
      : cb(Object.assign(new Error('Resume must be a PDF or Word document (max 5 MB)'), { status: 400 })),
});
