import { useEffect, useMemo, useRef, useState } from 'react';
import type { PublicOrderingResponse, PublicOrderRequest } from '@kilo/core';
import {
  Banner,
  Button,
  CheckoutContact,
  CheckoutForm,
  ConsentField,
  Container,
  EmptyState,
  OrderSummary,
  ProgressBar,
  SlotPicker,
  Stack,
  Text,
  type CheckoutContactValues,
} from '@kilo/design-system';
import { AccountForm, ConsentHint, PrivacyLink } from '../components/AccountForm';
import { BasketNotice } from '../components/CartView';
import { PageTitle } from '../components/PageTitle';
import { useStore } from '../components/context';
import { t } from '../i18n';
import { checkoutFormLabels, contactLabels, slotLabels, summaryLabels } from '../i18n/labels';
import {
  apiMessage,
  formatSlot,
  NAME_PATTERN,
  newIdempotencyKey,
  orderableLines,
  PHONE_PATTERN,
  requestFingerprint,
  slotDays,
  summaryLines,
  toRequestLines,
} from '../lib/checkout';
import { ApiError, loadOrderLinks, saveOrderLink, type OrderApi } from '../lib/orders';
import type { Account } from '../lib/account';
import { href, navigate } from '../lib/route';

type Errors = { name?: string; phone?: string; consent?: string; slot?: string };

export interface CheckoutProps {
  api: OrderApi | null;
  ordering: PublicOrderingResponse | null;
  account: Account;
  refreshOrdering: () => Promise<void>;
  refreshAccount: () => Promise<void>;
  onPlaced: (number: string, token: string) => void;
}

export function Checkout({
  api,
  ordering,
  account,
  refreshOrdering,
  refreshAccount,
  onPlaced,
}: CheckoutProps) {
  const { storefront, cart, imageSrc, categoryOf, orderingOpen } = useStore();
  const [slot, setSlot] = useState<string | null>(null);
  const [guest, setGuest] = useState(false);
  const [contact, setContact] = useState<CheckoutContactValues>({
    name: '',
    phone: '',
    email: '',
  });
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string>();
  const [expired, setExpired] = useState<string>();
  const [sending, setSending] = useState(false);
  const attempt = useRef<{ print: string; key: string }>();

  // Slots move with the clock: read them again when the page opens.
  useEffect(() => {
    void refreshOrdering();
  }, [refreshOrdering]);

  const slots = useMemo(() => ordering?.slots ?? [], [ordering]);
  const days = useMemo(() => slotDays(slots), [slots]);
  const chosen = slots.find((s) => s.start === slot);
  const lines = orderableLines(cart.lines);

  const title = <PageTitle title={t('page.checkout')} storeName={storefront.store.name} />;

  if (!api || !orderingOpen) {
    return (
      <Container gap={6}>
        {title}
        <Banner tone="info" title={t('checkout.closedTitle')}>
          {t('checkout.closedText')}
        </Banner>
      </Container>
    );
  }

  if (lines.length === 0) {
    const last = loadOrderLinks()[0];
    return (
      <Container gap={6}>
        {title}
        <BasketNotice />
        <EmptyState
          icon="cart"
          title={t('checkout.empty')}
          action={
            last ? (
              <Button
                variant="secondary"
                onClick={() => navigate(href.order(last.number, last.token))}
              >
                {t('checkout.lastOrder', { number: last.number })}
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => navigate(href.category('all'))}>
                {t('cart.browse')}
              </Button>
            )
          }
        >
          {t('checkout.emptyText')}
        </EmptyState>
      </Container>
    );
  }

  const signedIn = account.state === 'signedIn';
  const total = lines.reduce((sum, l) => sum + l.lineTotal, 0);

  const submit = async () => {
    const found: Errors = {};
    if (!chosen) found.slot = t('checkout.errorSlot');
    if (!signedIn) {
      if (!NAME_PATTERN.test(contact.name.trim())) found.name = t('checkout.errorName');
      if (!PHONE_PATTERN.test(contact.phone.trim())) found.phone = t('checkout.errorPhone');
      if (!consent) found.consent = t('checkout.errorConsent');
    }
    setErrors(found);
    setError(undefined);
    if (Object.keys(found).length > 0 || !chosen) return;

    const body: PublicOrderRequest = {
      lines: toRequestLines(cart.lines),
      slot: chosen,
      ...(signedIn ? {} : { name: contact.name.trim(), phone: contact.phone.trim(), consent }),
    };
    const print = requestFingerprint(body);
    if (attempt.current?.print !== print) attempt.current = { print, key: newIdempotencyKey() };
    setSending(true);
    try {
      const placed = await api.place(body, attempt.current.key);
      saveOrderLink({ number: placed.orderNumber, token: placed.statusToken });
      onPlaced(placed.orderNumber, placed.statusToken);
    } catch (e) {
      setSending(false);
      if (e instanceof ApiError && e.status === 401) {
        setExpired(t('auth.expired'));
        await refreshAccount();
        return;
      }
      setError(
        apiMessage(
          e,
          lines.map((l) => l.product!.name),
        ),
      );
      if (e instanceof ApiError && e.code === 'idempotency_conflict') attempt.current = undefined;
      const codes = e instanceof ApiError ? (e.details.errors ?? []).map((x) => x.code) : [];
      if (codes.includes('slot_unavailable')) setSlot(null);
      if (codes.length > 0) await refreshOrdering();
    }
  };

  const form = (
    <CheckoutForm
      data-testid="checkout-form"
      submitLabel={t('checkout.submit')}
      onSubmit={() => void submit()}
      loading={sending}
      error={error}
      labels={checkoutFormLabels}
    >
      {signedIn ? (
        <Text>{t('checkout.signedAs', { name: account.profile.displayName })}</Text>
      ) : (
        <>
          <CheckoutContact
            showEmail={false}
            values={contact}
            onChange={setContact}
            errors={errors}
            labels={contactLabels}
          />
          <ConsentField
            label={t('checkout.consent')}
            checked={consent}
            onChange={setConsent}
            link={<PrivacyLink />}
            hint={<ConsentHint />}
            error={errors.consent}
          />
        </>
      )}
    </CheckoutForm>
  );

  return (
    <Container gap={6}>
      {title}
      <Stack gap={6}>
        <BasketNotice />
        <OrderSummary
          data-testid="order-summary"
          labels={summaryLabels}
          lines={summaryLines(cart.lines, (l) => ({
            imageSrc: imageSrc(l.product!.imageId),
            category: categoryOf(l.product!.categoryId),
          }))}
          total={total}
          slot={chosen ? formatSlot(chosen) : undefined}
        />
        <Button variant="ghost" onClick={() => navigate(href.cart())}>
          {t('checkout.back')}
        </Button>
        <SlotPicker
          data-testid="slot-picker"
          days={days}
          value={chosen ? chosen.start : null}
          onChange={(id) => {
            setSlot(id);
            setErrors((e) => ({ ...e, slot: undefined }));
          }}
          error={errors.slot}
          labels={slotLabels}
        />
        {account.state === 'loading' ? (
          <ProgressBar label={t('account.loading')} />
        ) : signedIn || guest ? (
          form
        ) : (
          <AccountForm
            api={api}
            onSignedIn={refreshAccount}
            onGuest={() => setGuest(true)}
            notice={expired}
          />
        )}
      </Stack>
    </Container>
  );
}
