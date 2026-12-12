import 'dotenv/config';
import crypto from 'crypto';
import { pathToFileURL } from 'url';
import { passwordProblem } from '../middleware/security.js';
import {
  User, Settings, Slide, Service, Post, Category, Job, GalleryItem,
  Client, Testimonial, TeamMember, PageSeo, Location,
} from '../models/index.js';
import {
  defaultSettings, defaultSlides, defaultServices, defaultPosts, defaultCategories, defaultJobs,
  defaultGallery, defaultClients, defaultTestimonials, defaultTeam, defaultPageSeo, defaultLocations,
} from './defaults.js';

const collections = [
  [Slide, defaultSlides],
  [Service, defaultServices],
  [Category, defaultCategories],
  [Post, defaultPosts],
  [Job, defaultJobs],
  [GalleryItem, defaultGallery],
  [Client, defaultClients],
  [Testimonial, defaultTestimonials],
  [TeamMember, defaultTeam],
  [PageSeo, defaultPageSeo],
  [Location, defaultLocations],
];

/** Seeds anything that is missing. Safe to run on every start. */
export async function ensureSeed({ reset = false } = {}) {
  if (reset) {
    await Promise.all([Settings.deleteMany({}), ...collections.map(([M]) => M.deleteMany({}))]);
    console.log('🧹 Content collections cleared');
  }

  if (!(await User.exists({}))) {
    const email = process.env.ADMIN_EMAIL || 'admin@rita.local';
    let password = process.env.ADMIN_PASSWORD || '';
    let generated = false;
    // Never create the first admin with a missing, weak or well-known password in production.
    if (process.env.NODE_ENV === 'production' && passwordProblem(password)) {
      password = `Rita-${crypto.randomBytes(9).toString('base64url')}9a`;
      generated = true;
    } else if (!password) password = 'Admin@12345678'; // local development only
    await User.create({ name: process.env.ADMIN_NAME || 'Site Administrator', email, password, role: 'admin' });
    console.log(`👤 Admin user created: ${email}  (change the password after first login)`);
    if (generated) console.log(`🔑 ADMIN_PASSWORD was missing or weak, so a one-time password was generated: ${password}`);
  }

  if (!(await Settings.exists({ key: 'site' }))) {
    await Settings.create({ key: 'site', ...defaultSettings });
    console.log('⚙️  Default settings created');
  }

  // Existing installs: move brand texts that were never edited from the old defaults to the new ones
  {
    const doc = await Settings.findOne({ key: 'site' }).lean();
    const set = {};
    if (doc?.general?.logoText === 'RITA' && doc.general.logoSubText === 'System Assurance') {
      set.general = { ...doc.general, logoText: defaultSettings.general.logoText, logoSubText: defaultSettings.general.logoSubText };
    }
    if (doc?.general && Number(doc.general.logoHeight) === 52 && Number(doc.general.logoHeightMobile) === 42) {
      set.general = { ...(set.general || doc.general), logoHeight: defaultSettings.general.logoHeight, logoHeightMobile: defaultSettings.general.logoHeightMobile };
    }
    if (doc?.seo && (doc.seo.titleSuffix === ' | RITA System Assurance' || doc.seo.metaTitle === 'Railway ISA & RAMS Consultants in Hyderabad, Telangana | RITA')) {
      set.seo = { ...doc.seo };
      if (doc.seo.titleSuffix === ' | RITA System Assurance') set.seo.titleSuffix = defaultSettings.seo.titleSuffix;
      if (doc.seo.metaTitle === 'Railway ISA & RAMS Consultants in Hyderabad, Telangana | RITA') set.seo.metaTitle = defaultSettings.seo.metaTitle;
    }
    if (Object.keys(set).length) { await Settings.updateOne({ key: 'site' }, { $set: set }); console.log('⚙️  Brand name updated to the full company name'); }
  }

  // Existing installs: add page-SEO entries for newly introduced pages without touching edited ones
  for (const ps of defaultPageSeo) {
    if (!(await PageSeo.exists({ path: ps.path }))) await PageSeo.create(ps);
  }

  for (const [Model, data] of collections) {
    if (!(await Model.exists({}))) {
      // Use create() so pre-save hooks (reading time etc.) run
      for (const doc of data) await Model.create(doc);
      console.log(`🌱 Seeded ${Model.modelName} (${data.length})`);
    }
  }
}

// Run directly: npm run seed  /  npm run seed:reset
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  (async () => {
    const { connectDB, disconnectDB } = await import('../config/db.js');
    await connectDB();
    await ensureSeed({ reset: process.argv.includes('--reset') });
    await disconnectDB();
    console.log('Done.');
  })().catch((e) => { console.error(e); process.exit(1); });
}
