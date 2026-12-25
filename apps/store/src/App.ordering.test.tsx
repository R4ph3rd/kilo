// Ordering and account flows of the store against the real server app (in-memory repository).
import { buildApp } from '@kilo/server';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InProcessTransport } from '../../../packages/db/src/sync/transport';
import { SEED_DEVICE, SEED_STORE, seedStore } from '../e2e/seed';
import { App } from './App';
import { resetFirstPage } from './components/PageTitle';
import { ORDER_LINKS_KEY, SESSION_STORAGE_KEY } from './lib/orders';

const TOKEN = 'store-test-token';
const BASE = 'http://kilo.test';
const NAME = 'Invité Fictif';
const PHONE = '00 00 00 00 01';
const EMAIL = 'essai@example.test';
const PASSWORD = 'motdepasse-test';

type Server = ReturnType<typeof buildApp>;
let app: Server;
let calls: { method: string; url: string; headers: Record<string, string> }[];
let previousTokens: string | undefined;

const appFetch = (async (input: string, init?: RequestInit) => {
  if (input === 'config.json') {
    return new Response(JSON.stringify({ apiBaseUrl: BASE }));
  }
  const u = new URL(input);
  const method = (init?.method ?? 'GET') as 'GET' | 'POST' | 'DELETE';
  const headers = (init?.headers ?? {}) as Record<string, string>;
  calls.push({ method, url: u.pathname, headers });
  const res = await app.inject({
    method,
    url: u.pathname + u.search,
    headers,
    ...(init?.body ? { payload: init.body as string } : {}),
  });
  return new Response(res.statusCode === 204 || res.statusCode === 304 ? null : res.body, {
    status: res.statusCode,
    headers: res.headers as Record<string, string>,
  });
}) as unknown as typeof fetch;

async function boot(opts: { orders?: boolean; retentionMonths?: number } = {}) {
  app = buildApp({
    storeDir: null,
    ...(opts.retentionMonths ? { retentionMonths: opts.retentionMonths } : {}),
  });
  await seedStore(new InProcessTransport(app, TOKEN), opts);
}

beforeEach(() => {
  previousTokens = process.env.KILO_DEVICE_TOKENS;
  process.env.KILO_DEVICE_TOKENS = JSON.stringify({
    [TOKEN]: { storeId: SEED_STORE, deviceId: SEED_DEVICE },
  });
  calls = [];
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = '';
  resetFirstPage();
});
afterEach(async () => {
  cleanup();
  await app.close();
  if (previousTokens === undefined) delete process.env.KILO_DEVICE_TOKENS;
  else process.env.KILO_DEVICE_TOKENS = previousTokens;
});

const go = (hash: string) => {
  window.location.hash = hash;
};

/** Puts the honey and the vrac lentils in the cart, then opens the checkout. */
async function fillCart(user: ReturnType<typeof userEvent.setup>) {
  go('#/produit/miel');
  await user.click(await screen.findByRole('button', { name: 'Ajouter au panier' }));
  go('#/produit/len');
  await screen.findByRole('heading', { level: 1, name: 'Lentilles vertes en vrac' });
  await user.click(screen.getByRole('button', { name: 'Ajouter au panier' }));
  go('#/commande');
  await screen.findByTestId('order-summary');
}

async function pickSlot(user: ReturnType<typeof userEvent.setup>) {
  const picker = await screen.findByTestId('slot-picker');
  const hours = await within(picker).findByRole('radiogroup', { name: 'Heure de retrait' });
  await user.click(within(hours).getAllByRole('radio')[0]!);
}

const stored = () => JSON.stringify([{ ...window.localStorage }, { ...window.sessionStorage }]);

describe('store ordering', () => {
  it('orders as a guest, clears the cart, keeps the link and cancels', async () => {
    await boot();
    const user = userEvent.setup();
    render(<App fetchImpl={appFetch} />);
    await fillCart(user);
    expect(screen.getByTestId('order-summary')).toHaveTextContent('Total estimé TTC');

    // Nothing is sent until the form is complete.
    await user.click(await screen.findByRole('button', { name: 'Commander sans compte' }));
    await user.click(screen.getByRole('button', { name: 'Commander' }));
    expect(screen.getByText('Choisissez un créneau de retrait.')).toBeInTheDocument();
    expect(screen.getByText(/Indiquez votre nom/)).toBeInTheDocument();
    expect(screen.getByText('Cochez la case pour envoyer la commande.')).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST')).toEqual([]);

    expect(screen.queryByLabelText(/E-mail/)).not.toBeInTheDocument();
    await pickSlot(user);
    await user.type(screen.getByLabelText('Nom'), NAME);
    await user.type(screen.getByLabelText('Téléphone'), PHONE);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Commander' }));

    expect(await screen.findByTestId('order-timeline')).toHaveTextContent(/K-\d{4}/);
    expect(screen.getByText('Commande envoyée')).toBeInTheDocument();
    const post = calls.find((c) => c.url === '/v1/public/orders')!;
    expect(post.headers['idempotency-key']).toMatch(/^[0-9a-f]{32}$/);
    await waitFor(() =>
      expect(window.localStorage.getItem('kilo.store.cart.v1')).toBe('{"v":1,"lines":[]}'),
    );
    const link = screen.getByLabelText('Gardez ce lien pour suivre votre commande :');
    expect((link as HTMLInputElement).value).toMatch(/#\/commande\/K-\d{4}\?token=/);
    expect(window.localStorage.getItem(ORDER_LINKS_KEY)).toContain('token');
    // No personal value stays on the device.
    expect(stored()).not.toContain(NAME);
    expect(stored()).not.toContain(PHONE);

    await user.click(screen.getByRole('button', { name: 'Annuler la commande' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler la commande' }),
    );
    expect(await screen.findByText('Vous avez annulé cette commande.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Annuler la commande' })).not.toBeInTheDocument();

    // Both steps of the cancelled order carry their time.
    const steps = within(screen.getByTestId('order-timeline')).getAllByRole('listitem');
    expect(steps).toHaveLength(2);
    for (const step of steps) expect(step).toHaveTextContent(/\d{2}:\d{2}/);

    // The finished guest order: the contact can be erased, after a confirmation.
    await user.click(screen.getByRole('button', { name: 'Effacer mes coordonnées' }));
    const confirm = screen.getByRole('dialog');
    expect(confirm).toHaveTextContent('sans votre nom');
    await user.click(within(confirm).getByRole('button', { name: 'Effacer' }));
    expect(await screen.findByText('Vos coordonnées ont été effacées.')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Effacer mes coordonnées' }),
    ).not.toBeInTheDocument();
    expect(calls.some((c) => /\/v1\/public\/orders\/K-\d{4}\/erase/.test(c.url))).toBe(true);
  });

  it('reads « Bientôt » and keeps the M8 wording when online orders are off', async () => {
    await boot({ orders: false });
    const user = userEvent.setup();
    render(<App fetchImpl={appFetch} />);
    expect(await screen.findByText('Nouveau : composez votre liste ici')).toBeInTheDocument();
    expect(screen.queryByText(/commandez en ligne/i)).not.toBeInTheDocument();
    go('#/produit/miel');
    await user.click(await screen.findByRole('button', { name: 'Ajouter au panier' }));
    go('#/panier');
    await user.click(await screen.findByRole('button', { name: 'Commander' }));
    expect(
      await screen.findByText(/Bientôt disponible : la commande en ligne/),
    ).toBeInTheDocument();
    go('#/commande');
    expect(await screen.findByText('La commande en ligne n’est pas ouverte')).toBeInTheDocument();
  });

  it('says so in the wording when orders are on, and leaves baskets out of the order', async () => {
    await boot();
    const user = userEvent.setup();
    render(<App fetchImpl={appFetch} />);
    expect(await screen.findByText('Nouveau : commandez en ligne')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Commandez en ligne, retirez en magasin' }),
    ).toBeInTheDocument();
    go('#/offre/' + (await basketId()));
    await user.click(await screen.findByRole('button', { name: 'Ajouter le panier' }));
    go('#/panier');
    expect(await screen.findByTestId('cart-baskets')).toHaveTextContent('Panier du jour');
    // Only a basket: nothing can be ordered.
    expect(screen.getByRole('button', { name: 'Commander' })).toBeDisabled();
  });

  it('signs up, orders, lists the order, signs out, signs in and erases the data', async () => {
    await boot();
    const user = userEvent.setup();
    render(<App fetchImpl={appFetch} />);
    await fillCart(user);
    await pickSlot(user);
    await user.click(await screen.findByRole('button', { name: 'Créer un compte' }));
    await user.click(screen.getByRole('button', { name: 'Créer mon compte' }));
    expect(screen.getByText('Indiquez une adresse e-mail valide.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('E-mail'), EMAIL);
    await user.type(screen.getByLabelText(/^Mot de passe/), PASSWORD);
    await user.type(screen.getByLabelText(/^Nom/), NAME);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Créer mon compte' }));

    expect(await screen.findByText(`Commande au nom de ${NAME}.`)).toBeInTheDocument();
    // Another origin: a bearer token, kept for this tab only.
    expect(window.sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Commander' }));
    const number = (await screen.findByTestId('order-timeline')).textContent!.match(/K-\d{4}/)![0];

    // A finished account order offers no guest erasure.
    await user.click(screen.getByRole('button', { name: 'Annuler la commande' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler la commande' }),
    );
    expect(await screen.findByText('Vous avez annulé cette commande.')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Effacer mes coordonnées' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Mon compte' })[0]!);
    const list = await screen.findByTestId('account-orders');
    expect(list).toHaveTextContent(number);
    expect(screen.getByText(`E-mail : ${EMAIL}`)).toBeInTheDocument();

    // Password change: a wrong current password keeps the session.
    const form = screen.getByTestId('password-form');
    const change = () =>
      user.click(within(form).getByRole('button', { name: 'Changer le mot de passe' }));
    await change();
    expect(within(form).getByText('Saisissez votre mot de passe actuel.')).toBeInTheDocument();
    const current = within(form).getByLabelText('Mot de passe actuel');
    await user.type(current, 'mauvais-mot-de-passe');
    await user.type(within(form).getByLabelText(/^Nouveau mot de passe/), `${PASSWORD}-2`);
    await change();
    expect(await within(form).findByText('Mot de passe actuel incorrect.')).toBeInTheDocument();
    expect(window.sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeTruthy();
    await user.clear(current);
    await user.type(current, PASSWORD);
    await change();
    expect(await within(form).findByText('Mot de passe modifié')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Se déconnecter' }));
    expect(await screen.findByTestId('auth-card')).toBeInTheDocument();
    expect(window.sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();

    await user.type(screen.getByLabelText('E-mail'), EMAIL);
    await user.type(screen.getByLabelText('Mot de passe'), 'mauvais-mot-de-passe');
    await user.click(screen.getByRole('button', { name: 'Me connecter' }));
    expect(await screen.findByText('E-mail ou mot de passe incorrect.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Mot de passe'));
    await user.type(screen.getByLabelText('Mot de passe'), `${PASSWORD}-2`);
    await user.click(screen.getByRole('button', { name: 'Me connecter' }));
    expect(await screen.findByTestId('account-orders')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Supprimer mes données' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('sans votre nom');
    await user.click(within(dialog).getByRole('button', { name: 'Supprimer' }));
    expect(await screen.findByText('Vos données ont été supprimées.')).toBeInTheDocument();
    expect(await screen.findByTestId('auth-card')).toBeInTheDocument();
    expect(window.localStorage.getItem(ORDER_LINKS_KEY)).toBeNull();
    expect(stored()).not.toContain(EMAIL);
  });

  it('states the retention period of the server in the privacy text', async () => {
    await boot({ retentionMonths: 36 });
    go('#/confidentialite');
    render(<App fetchImpl={appFetch} />);
    expect(
      await screen.findByText(/effacées 36 mois après votre dernière commande/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/24 mois/)).not.toBeInTheDocument();
  });

  it('explains an order refused by the server in French', async () => {
    await boot();
    const user = userEvent.setup();
    let refuse = false;
    const flaky = (async (input: string, init?: RequestInit) => {
      if (refuse && input.endsWith('/v1/public/orders'))
        return new Response(
          JSON.stringify({
            error: 'invalid_order',
            errors: [{ code: 'out_of_stock', lineIndex: 0 }, { code: 'slot_unavailable' }],
          }),
          { status: 400 },
        );
      return appFetch(input, init);
    }) as typeof fetch;
    render(<App fetchImpl={flaky} />);
    await fillCart(user);
    await pickSlot(user);
    refuse = true;
    await user.click(await screen.findByRole('button', { name: 'Commander sans compte' }));
    await user.type(screen.getByLabelText('Nom'), NAME);
    await user.type(screen.getByLabelText('Téléphone'), PHONE);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Commander' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Miel de printemps 500 g : Ce produit est épuisé.');
    expect(alert).toHaveTextContent('Ce créneau n’est plus disponible.');
  });
});

async function basketId(): Promise<string> {
  const res = await app.inject({ method: 'GET', url: '/v1/public/storefront' });
  return (res.json() as { offers: { id: string }[] }).offers[0]!.id;
}
