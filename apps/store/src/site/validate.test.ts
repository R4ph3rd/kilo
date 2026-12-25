import { THEME_PRESETS } from '@kilo/design-system/theme';
import { describe, expect, it } from 'vitest';
import shipped from '../../site/site.config.json?raw';
import schemaFile from './site.config.schema.json';
import { DEFAULT_SITE, section } from './defaults';
import { buildSchema } from './schema';
import { checkSiteConfig, checkSiteConfigText, formatSiteError } from './validate';

const file = (extra: Record<string, unknown> = {}) => ({ version: 1, sections: [], ...extra });
const errorsOf = (input: unknown) => checkSiteConfig(input).errors.map(formatSiteError);
const one = (s: Record<string, unknown>) => file({ sections: [s] });
const base = { id: 'a', visible: true };

describe('shipped files', () => {
  it('site.config.json is valid and equals the built-in default', () => {
    const { config, errors } = checkSiteConfigText(shipped);
    expect(errors).toEqual([]);
    expect(config).toEqual(DEFAULT_SITE);
  });

  it('the committed JSON Schema matches the catalogue', () => {
    expect(schemaFile).toEqual(buildSchema());
  });
});

describe('checkSiteConfig', () => {
  it('reports unreadable JSON and a non-object in French', () => {
    expect(checkSiteConfigText('{ "version": 1, }').errors[0]?.message).toContain('JSON illisible');
    expect(errorsOf([])).toEqual(['$ : Le fichier doit contenir un objet entre accolades.']);
  });

  it('rejects unknown keys, types, versions and a missing section list', () => {
    expect(errorsOf({ version: 2, colors: {} })).toEqual([
      '$.colors : Réglage inconnu.',
      '$.version : La version du fichier doit valoir 1.',
      '$.sections : La liste des sections est obligatoire.',
    ]);
    expect(errorsOf(one({ ...base, type: 'video' }))[0]).toContain('$.sections[0].type : Type');
    expect(errorsOf(one({ ...base, type: 'offers', html: 'x' }))[0]).toContain(
      '$.sections[0].html',
    );
    // Prototype names are not options.
    expect(errorsOf(one({ ...base, type: 'offers', toString: 1 }))).toHaveLength(1);
  });

  it('checks ids, visibility, repeats and the footer position', () => {
    const errors = errorsOf(
      file({
        sections: [
          { id: 'f', type: 'footer', visible: true },
          { id: 'f', type: 'offers' },
          { id: 'g', type: 'offers', visible: true },
          { id: 'Bad Id', type: 'text', visible: true },
          { id: 't2', type: 'text', visible: true },
        ],
      }),
    ).join('\n');
    expect(errors).toContain('$.sections[0] : Le pied de page doit être la dernière section.');
    expect(errors).toContain('$.sections[1].id : Identifiant déjà utilisé');
    expect(errors).toContain('$.sections[1].visible');
    expect(errors).toContain('$.sections[2].type : Une seule section « offers »');
    expect(errors).toContain('$.sections[3].id');
    expect(errors).not.toContain('sections[4]');
  });

  it('limits texts: length, long words, HTML, line breaks, counts', () => {
    const bad = (extra: Record<string, unknown>, type = 'text') =>
      errorsOf(one({ ...base, type, ...extra }));
    expect(bad({ headline: 'a '.repeat(50) })[0]).toContain('100 caractères, 80 au maximum');
    expect(bad({ headline: 'a'.repeat(13) })[0]).toContain('dépasse 12 caractères');
    expect(bad({ headline: ['Producteur', 'et', 'bon'] }, 'hero')[0]).toContain(
      'dépasse 8 caractères',
    );
    expect(bad({ title: 'a'.repeat(17) }, 'offers')[0]).toContain('dépasse 16 caractères');
    expect(bad({ headline: '<b>Gras</b>' })[0]).toContain('pas de HTML');
    expect(bad({ headline: 'Un\ndeux' })[0]).toContain('une seule ligne');
    expect(bad({ headline: ' ' })[0]).toContain('ne doit pas être vide');
    expect(bad({ headline: 'Moins de 5 < 6' })).toEqual([]);
    expect(bad({ headline: ['Un'] }, 'hero')[0]).toContain('3 éléments');
    expect(bad({ limit: 0 }, 'featured')[0]).toContain('de 1 à 24');
    expect(bad({ autoplaySeconds: 2 }, 'banners')[0]).toContain('(ou 0)');
    expect(bad({ autoplaySeconds: 0 }, 'banners')).toEqual([]);
    expect(bad({ showPickup: 'oui' }, 'footer')[0]).toContain('true ou false');
  });

  it.each([
    '../secret.png',
    'images/../../x.png',
    '/etc/x.png',
    'https://example.com/x.png',
    'data:image/png;base64,AA',
    '//host/x.png',
    'images/.hidden.png',
    'images/x.exe',
    'images/logo.svg',
    'images/logo.SVG',
    'x.png',
    'images\\x.png',
  ])('refuses the image path %s', (logo) => {
    expect(checkSiteConfig(file({ logo })).errors[0]?.path).toBe('$.logo');
  });

  it.each(['png', 'jpg', 'jpeg', 'webp', 'avif'])('accepts a %s image', (ext) => {
    expect(checkSiteConfig(file({ logo: `images/logo.${ext}` })).errors).toEqual([]);
  });

  it('names the allowed formats when it refuses an svg', () => {
    expect(checkSiteConfig(file({ logo: 'images/logo.svg' })).errors[0]?.message).toContain(
      'png, jpg, webp ou avif ; pas de svg',
    );
  });

  it('accepts an image under images/ and checks it exists when asked', () => {
    expect(checkSiteConfig(file({ logo: 'images/a/logo.png' })).errors).toEqual([]);
    expect(
      checkSiteConfig(file({ logo: 'images/logo.png' }), { imageExists: () => false }).errors[0]
        ?.message,
    ).toBe('Fichier introuvable : site/images/logo.png.');
  });

  it('merges a preset with its overrides and validates the result', () => {
    const { config } = checkSiteConfig(file({ theme: { preset: 'primeur', radius: 'square' } }));
    expect(config?.theme).toEqual({ ...THEME_PRESETS.primeur.theme, radius: 'square' });
    expect(errorsOf(file({ theme: { preset: 'fluo' } }))[0]).toContain('$.theme.preset');
    expect(errorsOf(file({ theme: { preset: 'primeur', brand: '#ffffee' } }))[0]).toMatch(
      /^\$\.theme\.brand : .*contraste/,
    );
    expect(errorsOf(file({ theme: { ink: '#000000' } }))[0]).toContain('$.theme.ink');
    expect(errorsOf(file({ theme: 'primeur' }))[0]).toContain('$.theme');
  });

  it('fills omitted options with the default texts', () => {
    const { config } = checkSiteConfig(one({ id: 'o', type: 'offers', visible: true }));
    expect(config?.sections[0]).toEqual(section('offers', 'o'));
  });
});
