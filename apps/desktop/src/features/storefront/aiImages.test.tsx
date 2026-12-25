import type { AiImageJob, AiImagesStatus } from '@kilo/core';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { MANAGER } from '../../test/helpers';
import { CASHIER, makeRig, type Rig } from '../../test/pos';
import { createAiImagesApi } from './aiImagesApi';
import { imageStatusOf } from './imageStatus';

const URL_OK = 'https://sync.example.test';
const GRANT = { url: URL_OK, storeId: 'store-1', deviceId: 'register-1', token: 'secret-token' };
const ROOT = `${URL_OK}/v1/stores/store-1/ai-images`;
const HASH = 'a'.repeat(64);
const down = (async () => {
  throw new Error('down');
}) as never;

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig();
});
afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

interface Call {
  method: string;
  path: string;
  body: unknown;
}

/** The server routes of K-PLT-140, as far as the screens use them. */
function mockServer(initial: Partial<AiImagesStatus> = {}) {
  const calls: Call[] = [];
  const state: AiImagesStatus = {
    settings: { enabled: true, provider: 'fake', model: 'model-1', dailyCap: 50 },
    providers: ['fake', 'gemini'],
    secretConfigured: true,
    keySaved: true,
    usedToday: 3,
    stale: { productIds: [], offerIds: [] },
    jobs: [],
    ...initial,
  };
  const answers: Record<string, { status: number; body: unknown }> = {};
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    if (!url.startsWith(ROOT)) throw new Error('down');
    const method = init?.method ?? 'GET';
    const path = url.slice(ROOT.length);
    const body = init?.body ? (JSON.parse(init.body as string) as unknown) : undefined;
    calls.push({ method, path, body });
    const forced = answers[`${method} ${path}`];
    const reply = (status: number, out: unknown) => ({ status, json: async () => out });
    if (forced) return reply(forced.status, forced.body);
    if (method === 'GET') return reply(200, structuredClone(state));
    if (path === '/settings') {
      state.settings = body as AiImagesStatus['settings'];
      return reply(200, body);
    }
    if (path === '/key') {
      state.keySaved = method === 'PUT';
      return reply(200, { keySaved: state.keySaved });
    }
    if (path === '/key/test') return reply(200, { ok: true });
    return reply(202, { queued: 1, skippedForCap: 0 });
  });
  vi.stubGlobal('fetch', fn);
  const sent = (method: string, path: string) =>
    calls.filter((c) => c.method === method && c.path === path);
  return { state, answers, calls, sent };
}

const open = (route: string, user = MANAGER) => {
  localStorage.setItem('kilo.sync', JSON.stringify(GRANT));
  window.location.hash = `#/${route}`;
  return render(
    <App store={rig.store} initialUser={user} fetch={down} device={rig.store.deviceId} />,
  );
};
const openProducts = async () => {
  open('management/storefront');
  await userEvent.click(
    await screen.findByRole('button', { name: t('management.section.storefront') }),
  );
  return screen.findByTestId('storefront-products');
};
const panel = () => screen.findByTestId('ai-images');
const row = (name: string) => screen.getByRole('row', { name: new RegExp(name) });

const generated = (productId: string, sourceHash = HASH) =>
  rig.store.appendMany([
    {
      type: 'product.image_generated',
      actor: 'server',
      payload: {
        targetId: productId,
        imageId: 'gen-1',
        provider: 'fake',
        model: 'model-1',
        promptHash: HASH,
        sourceHash,
      },
    },
  ]);

describe('image status', () => {
  const job = (state: AiImageJob['state']): AiImageJob => ({ target: 'product', id: 'p', state });
  const base = { personal: false, generated: false, stale: false, job: undefined };

  it('puts the personal photo first, then the running job, then the generated image', () => {
    expect(imageStatusOf({ ...base, personal: true, job: job('failed') })).toBe('personal');
    expect(imageStatusOf({ ...base, generated: true, job: job('queued') })).toBe('pending');
    expect(imageStatusOf({ ...base, job: job('running') })).toBe('pending');
    expect(imageStatusOf({ ...base, generated: true, job: job('failed') })).toBe('error');
    expect(imageStatusOf({ ...base, generated: true, stale: true })).toBe('stale');
    expect(imageStatusOf({ ...base, generated: true, job: job('done') })).toBe('generated');
    expect(imageStatusOf(base)).toBe('none');
  });
});

describe('AI images client', () => {
  const api = () => createAiImagesApi({ base: URL_OK, token: 'tok', storeId: 'store-1' });

  it('sends the token and reads refusals, never throwing', async () => {
    const server = mockServer();
    server.answers['POST /generate'] = { status: 429, body: { error: 'daily_cap_reached' } };
    server.answers['POST /key/test'] = { status: 200, body: { ok: false, error: 'auth' } };
    server.answers['PUT /key'] = { status: 503, body: { error: 'secret_unset' } };
    server.answers['DELETE /key'] = { status: 403, body: { error: 'forbidden' } };
    expect(await api().generate({ all: 'missing' })).toEqual({
      ok: false,
      error: 'daily_cap_reached',
    });
    expect(await api().testKey()).toEqual({ ok: false, error: 'auth' });
    expect(await api().saveKey('0123456789')).toEqual({ ok: false, error: 'secret_unset' });
    expect(await api().removeKey()).toEqual({ ok: false, error: 'forbidden' });
    const fetchMock = vi.mocked(globalThis.fetch);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ authorization: 'Bearer tok' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('down');
      }),
    );
    expect(await api().status()).toEqual({ ok: false, error: 'unreachable' });
  });
});

describe('Réglages > Images IA', () => {
  it('saves the settings, shows today’s use and the provisional model decision', async () => {
    const server = mockServer();
    open('settings');
    const box = await panel();
    const cap = await within(box).findByLabelText(t('ai.settings.cap'));
    await waitFor(() => expect(cap).toHaveValue('50'));
    expect(within(box).getByText(t('ai.settings.used', { used: 3, cap: 50 }))).toBeInTheDocument();
    expect(within(box).getByTestId('provisional-aiModel')).toHaveTextContent(
      t('provisional.title'),
    );
    await userEvent.clear(cap);
    await userEvent.type(cap, '1001');
    await userEvent.click(within(box).getByRole('button', { name: t('ai.settings.save') }));
    expect(within(box).getByText(t('ai.settings.capError'))).toBeInTheDocument();
    expect(server.sent('PUT', '/settings')).toHaveLength(0);
    await userEvent.clear(cap);
    await userEvent.type(cap, '0');
    await userEvent.click(within(box).getByRole('button', { name: t('ai.settings.save') }));
    expect(await within(box).findByText(t('ai.settings.saved'))).toBeInTheDocument();
    expect(server.sent('PUT', '/settings')[0]?.body).toEqual({
      enabled: true,
      provider: 'fake',
      model: 'model-1',
      dailyCap: 0,
    });
    await userEvent.click(within(box).getByRole('switch', { name: t('ai.settings.enabled') }));
    await waitFor(() =>
      expect(server.sent('PUT', '/settings')[1]?.body).toMatchObject({ enabled: false }),
    );
  });

  it('tests, replaces and removes the key, with a confirmation, and never shows it', async () => {
    const server = mockServer({ keySaved: false });
    open('settings');
    const box = await panel();
    const input = await within(box).findByLabelText(t('ai.key.label'));
    await waitFor(() => expect(input).toBeEnabled());
    await userEvent.type(input, 'sk-secret-123456{Enter}');
    expect(await within(box).findByText(t('ai.key.savedDone'))).toBeInTheDocument();
    expect(server.sent('PUT', '/key')[0]?.body).toEqual({ apiKey: 'sk-secret-123456' });
    expect(document.body.innerHTML).not.toContain('sk-secret-123456');

    await userEvent.click(within(box).getByRole('button', { name: t('ai.key.test') }));
    expect(await within(box).findByText(t('ai.key.ok'))).toBeInTheDocument();
    server.answers['POST /key/test'] = { status: 200, body: { ok: false, error: 'auth' } };
    await userEvent.click(within(box).getByRole('button', { name: t('ai.key.test') }));
    expect(await within(box).findByText(t('ai.error.auth'))).toBeInTheDocument();

    await userEvent.click(within(box).getByRole('button', { name: t('ai.key.remove') }));
    const dialog = await screen.findByRole('dialog');
    expect(server.sent('DELETE', '/key')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: t('ai.key.remove') }));
    expect(await within(box).findByText(t('ai.key.removed'))).toBeInTheDocument();
    expect(server.sent('DELETE', '/key')).toHaveLength(1);
  });

  it('says when the server has no encryption key', async () => {
    mockServer({ secretConfigured: false, keySaved: false });
    open('settings');
    const box = await panel();
    expect(await within(box).findByText(t('ai.error.secret_unset'))).toBeInTheDocument();
    expect(within(box).getByLabelText(t('ai.key.label'))).toBeDisabled();
    expect(t('ai.error.secret_unset')).toBe(
      'Le serveur n’a pas de clé de chiffrement (KILO_SECRET_KEY)',
    );
  });

  it('disables everything when the server is unreachable', async () => {
    const server = mockServer();
    server.answers['GET '] = { status: 502, body: null };
    open('settings');
    const box = await panel();
    expect(await within(box).findByText(t('ai.error.unreachable'))).toBeInTheDocument();
    expect(within(box).getByRole('button', { name: t('ai.settings.save') })).toBeDisabled();
    expect(within(box).getByRole('button', { name: t('ai.missing.action') })).toBeDisabled();
    delete server.answers['GET '];
    await userEvent.click(within(box).getByRole('button', { name: t('ai.retry') }));
    await waitFor(() =>
      expect(within(box).getByRole('button', { name: t('ai.missing.action') })).toBeEnabled(),
    );
  });

  it('is not shown to a cashier', async () => {
    mockServer();
    open('settings', CASHIER);
    await screen.findByRole('heading', { name: t('auth.denied.title') });
    expect(screen.queryByTestId('ai-images')).toBeNull();
  });
});

describe('Gestion > Boutique: image status', () => {
  it('shows each status and asks for one image or all the missing ones', async () => {
    const { lentilles, tomates, riz } = rig.seed;
    await rig.kilo.saveProductOnline({ productId: lentilles, published: true, imageId: 'mine' });
    await rig.kilo.saveProductOnline({ productId: tomates, published: true });
    await rig.kilo.saveProductOnline({ productId: riz, published: true });
    // A source hash that no longer matches the sheet: « À régénérer ».
    await generated(tomates);
    const server = mockServer();
    const products = await openProducts();
    await waitFor(() =>
      expect(within(row('Lentilles')).getByText(t('ai.status.personal'))).toBeInTheDocument(),
    );
    expect(await within(row('Tomates')).findByText(t('ai.status.stale'))).toBeInTheDocument();
    expect(within(row('Riz')).getByText(t('ai.status.none'))).toBeInTheDocument();
    expect(
      within(row('Lentilles')).queryByRole('button', {
        name: t('ai.regenerateOne', { name: 'Lentilles vertes 500 g' }),
      }),
    ).toBeNull();

    const again = within(products).getByRole('button', {
      name: t('ai.regenerateOne', { name: 'Tomates grappe' }),
    });
    await waitFor(() => expect(again).toBeEnabled());
    await userEvent.click(again);
    expect(await within(row('Tomates')).findByText(t('ai.requested'))).toBeInTheDocument();
    expect(server.sent('POST', '/generate')[0]?.body).toEqual({ target: 'product', id: tomates });

    await userEvent.click(within(products).getByRole('button', { name: t('ai.missing.action') }));
    expect(
      await within(products).findByText(t('ai.missing.queued', { queued: 1 })),
    ).toBeInTheDocument();
    expect(server.sent('POST', '/generate')[1]?.body).toEqual({ all: 'missing' });

    // The generated image keeps its AI label in the preview.
    await userEvent.click(
      within(products).getByRole('button', {
        name: t('storefront.products.editOne', { name: 'Tomates grappe' }),
      }),
    );
    const editor = await screen.findByTestId('product-editor');
    expect(editor.querySelector('.kl-aiimg img')).toHaveAttribute(
      'src',
      `${URL_OK}/v1/public/images/gen-1`,
    );
    expect(within(editor).getByText('Image IA')).toBeInTheDocument();
  });

  it('says when the daily cap is reached', async () => {
    await rig.kilo.saveProductOnline({ productId: rig.seed.tomates, published: true });
    const server = mockServer();
    server.answers['POST /generate'] = { status: 429, body: { error: 'daily_cap_reached' } };
    const products = await openProducts();
    const all = within(products).getByRole('button', { name: t('ai.missing.action') });
    await waitFor(() => expect(all).toBeEnabled());
    await userEvent.click(all);
    expect(await within(products).findByText(t('ai.error.daily_cap_reached'))).toBeInTheDocument();
  });

  it('shows waiting and failed jobs with the reason', async () => {
    const { tomates, riz } = rig.seed;
    await rig.kilo.saveProductOnline({ productId: tomates, published: true });
    await rig.kilo.saveProductOnline({ productId: riz, published: true });
    mockServer({
      jobs: [
        { target: 'product', id: tomates, state: 'queued' },
        { target: 'product', id: riz, state: 'failed', error: 'auth' },
      ],
    });
    await openProducts();
    expect(await within(row('Tomates')).findByText(t('ai.status.pending'))).toBeInTheDocument();
    expect(within(row('Riz')).getByText(t('ai.status.error'))).toBeInTheDocument();
    expect(within(row('Riz')).getByText(t('ai.error.auth'))).toBeInTheDocument();
  });

  it('flags a basket whose generated image no longer matches', async () => {
    await rig.kilo.saveProductOnline({ productId: rig.seed.tomates, published: true });
    const offer = await rig.kilo.saveOffer({
      kind: 'basket',
      title: 'Panier test',
      description: '',
      validFrom: '2026-01-01T00:00:00.000Z',
      validTo: '2099-01-01T00:00:00.000Z',
      items: [{ productId: rig.seed.tomates, quantity: 500 }],
      priceTtcMicros: 1_500_000,
    });
    await rig.store.appendMany([
      {
        type: 'offer.image_generated',
        actor: 'server',
        payload: {
          targetId: offer.id,
          imageId: 'gen-2',
          provider: 'fake',
          model: 'model-1',
          promptHash: HASH,
          sourceHash: HASH,
        },
      },
    ]);
    const server = mockServer();
    await openProducts();
    await userEvent.click(screen.getByRole('button', { name: t('storefront.tab.offers') }));
    await screen.findByTestId('storefront-offers');
    await waitFor(() =>
      expect(within(row('Panier test')).getByText(t('ai.status.stale'))).toBeInTheDocument(),
    );
    const again = within(row('Panier test')).getByRole('button', {
      name: t('ai.regenerateOne', { name: 'Panier test' }),
    });
    await waitFor(() => expect(again).toBeEnabled());
    await userEvent.click(again);
    await waitFor(() =>
      expect(server.sent('POST', '/generate')[0]?.body).toEqual({ target: 'offer', id: offer.id }),
    );
  });

  it('works unpaired: statuses come from the till and nothing can be requested', async () => {
    await rig.kilo.saveProductOnline({ productId: rig.seed.tomates, published: true });
    window.location.hash = '#/management/storefront';
    render(<App store={rig.store} initialUser={MANAGER} device={rig.store.deviceId} />);
    await userEvent.click(
      await screen.findByRole('button', { name: t('management.section.storefront') }),
    );
    const products = await screen.findByTestId('storefront-products');
    await waitFor(() =>
      expect(within(row('Tomates')).getByText(t('ai.status.none'))).toBeInTheDocument(),
    );
    expect(within(products).getByRole('button', { name: t('ai.missing.action') })).toBeDisabled();
  });
});
