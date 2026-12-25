// Rules on the content of a shop's `site/` folder, shared by `pnpm site:check` and by the checker
// bundled into the exported template (K-PLT-144). Node built-ins only, Node 20+. The configuration
// validator is passed in: it lives in apps/store/src/site/validate.ts.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

export const CONFIG_FILE = 'site.config.json';
export const SCHEMA_FILE = 'site.config.schema.json';
export const MAX_IMAGE_BYTES = 1024 * 1024;
export const MAX_IMAGE_SIDE = 2400;
export const MAX_TOTAL_BYTES = 15 * 1024 * 1024;

/** Files the system or git adds on its own: neither checked nor published. */
const IGNORED = new Set(['.DS_Store', 'Thumbs.db', '.gitkeep']);

const FORMATS = {
  '.png': 'png',
  '.jpg': 'jpeg',
  '.jpeg': 'jpeg',
  '.webp': 'webp',
  '.avif': 'avif',
};

function pngSize(b) {
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47 || b.toString('latin1', 12, 16) !== 'IHDR')
    return null;
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

function jpegSize(b) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) {
      i += 1; // fill byte
    } else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      i += 2; // marker without a length
    } else if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
    } else {
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}

function webpSize(b) {
  if (b.length < 30 || b.toString('latin1', 0, 4) !== 'RIFF') return null;
  if (b.toString('latin1', 8, 12) !== 'WEBP') return null;
  const chunk = b.toString('latin1', 12, 16);
  if (chunk === 'VP8X') return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  if (chunk === 'VP8 ')
    return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  if (chunk === 'VP8L' && b[20] === 0x2f) {
    const bits = b.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return null;
}

/** The largest `ispe` box: a file may also hold thumbnails or grid tiles. */
function avifSize(b) {
  if (b.length < 16 || b.toString('latin1', 4, 8) !== 'ftyp') return null;
  if (!/avif|avis/.test(b.toString('latin1', 8, Math.min(b.readUInt32BE(0), b.length))))
    return null;
  let size = null;
  for (let i = b.indexOf('ispe'); i !== -1 && i + 16 <= b.length; i = b.indexOf('ispe', i + 4)) {
    const width = b.readUInt32BE(i + 8);
    const height = b.readUInt32BE(i + 12);
    if (!size || Math.max(width, height) > Math.max(size.width, size.height))
      size = { width, height };
  }
  return size;
}

const READERS = { png: pngSize, jpeg: jpegSize, webp: webpSize, avif: avifSize };

/** Pixel size read from the header, or null when the bytes are not of that format. */
export function imageSize(buffer, format) {
  return READERS[format](buffer);
}

/** Every entry under `dir` as `a/b.ext`, symbolic links listed and never followed. */
function listFiles(dir, prefix = '') {
  return readdirSync(join(dir, prefix), { withFileTypes: true }).flatMap((entry) => {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return listFiles(dir, path);
    return [{ path, name: entry.name, link: !entry.isFile() }];
  });
}

/** JSON paths of the configuration values equal to `file`. */
function jsonPaths(value, file, path = '$') {
  if (value === file) return [path];
  if (Array.isArray(value)) return value.flatMap((v, i) => jsonPaths(v, file, `${path}[${i}]`));
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([k, v]) => jsonPaths(v, file, `${path}.${k}`));
  return [];
}

const mega = (bytes) => `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;

/**
 * Returns the French error messages for the `site/` folder at `dir` (empty: all good). Each names the
 * file, and the JSON path when the configuration is concerned.
 */
export function checkSite(dir, { checkSiteConfigText, formatSiteError }) {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return [`Dossier introuvable : ${dir}.`];
  const errors = [];
  const files = listFiles(dir);
  const present = new Set(files.filter((f) => !f.link).map((f) => f.path));

  let config = null;
  if (present.has(CONFIG_FILE)) {
    const text = readFileSync(join(dir, CONFIG_FILE), 'utf8');
    try {
      config = JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch {
      // The validator below reports the syntax error.
    }
    const result = checkSiteConfigText(text, { imageExists: (path) => present.has(path) });
    for (const e of result.errors) errors.push(`site/${CONFIG_FILE} ${formatSiteError(e)}`);
  } else {
    errors.push(`site/${CONFIG_FILE} : fichier obligatoire introuvable.`);
  }

  let total = 0;
  for (const { path, name, link } of files) {
    const used = jsonPaths(config, path);
    const where = `site/${path}${used.length ? ` (utilisé par ${used.join(', ')})` : ''}`;
    if (link) {
      errors.push(`${where} : lien symbolique interdit, copiez le fichier lui-même.`);
      continue;
    }
    const size = statSync(join(dir, path)).size;
    total += size;
    if (IGNORED.has(name) || path === CONFIG_FILE || path === SCHEMA_FILE) continue;
    if (!path.startsWith('images/') || name.startsWith('.') || path.includes('/.')) {
      errors.push(
        `${where} : fichier non autorisé. Seuls ${CONFIG_FILE}, ${SCHEMA_FILE} et les photos du dossier images/ sont permis.`,
      );
      continue;
    }
    const extension = extname(name);
    if (extension.toLowerCase() === '.svg') {
      errors.push(`${where} : les images SVG sont interdites (elles peuvent contenir du code).`);
      continue;
    }
    const format = FORMATS[extension.toLowerCase()];
    if (!format) {
      errors.push(`${where} : format non autorisé, utilisez png, jpg, webp ou avif.`);
      continue;
    }
    if (size > MAX_IMAGE_BYTES)
      errors.push(`${where} : image trop lourde (${mega(size)}), 1 Mo au maximum.`);
    const pixels = imageSize(readFileSync(join(dir, path)), format);
    if (!pixels) {
      errors.push(`${where} : le contenu n’est pas une image ${format} lisible.`);
    } else if (Math.max(pixels.width, pixels.height) > MAX_IMAGE_SIDE) {
      errors.push(
        `${where} : image trop grande (${pixels.width} x ${pixels.height} pixels), ${MAX_IMAGE_SIDE} au maximum sur le grand côté.`,
      );
    }
  }
  if (total > MAX_TOTAL_BYTES)
    errors.push(`site/ : dossier trop lourd (${mega(total)}), 15 Mo au maximum.`);
  return errors;
}

/** Prints the outcome; returns the exit code. */
export function report(errors) {
  if (!errors.length) {
    console.log('Vérification réussie : le dossier site/ est valide.');
    return 0;
  }
  console.error(`Vérification échouée, ${errors.length} erreur(s) :`);
  for (const error of errors) console.error(`- ${error}`);
  return 1;
}
