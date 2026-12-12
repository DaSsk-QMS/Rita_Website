import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOAD_DIR = process.env.UPLOAD_DIR ? path.resolve(process.env.UPLOAD_DIR) : path.resolve(__dirname, '../../uploads');
fs.mkdirSync(path.join(UPLOAD_DIR, 'resumes'), { recursive: true });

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
