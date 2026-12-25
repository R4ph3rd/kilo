import { useState } from 'react';
import {
  AuthCard,
  ConsentField,
  ProvisionalNotice,
  TextField,
  type AuthMode,
  type AuthValues,
} from '@kilo/design-system';
import { t } from '../i18n';
import { useStore } from './context';
import { authLabels } from '../i18n/labels';
import {
  apiMessage,
  EMAIL_PATTERN,
  NAME_PATTERN,
  PASSWORD_MAX,
  PASSWORD_MIN,
  PHONE_PATTERN,
} from '../lib/checkout';
import { ApiError, type OrderApi } from '../lib/orders';
import { href } from '../lib/route';

type Errors = Partial<Record<'email' | 'password' | 'name' | 'phone' | 'consent', string>>;

/** The privacy notice opens in a new tab so that the form keeps what was typed. */
export function PrivacyLink() {
  return (
    <a href={href.privacy()} target="_blank" rel="noopener">
      {t('checkout.privacyLink')}
    </a>
  );
}

export function ConsentHint() {
  const { retentionMonths: months } = useStore();
  return (
    <ProvisionalNotice title={t('provisional.title')} compact>
      {months ? t('checkout.consentHintMonths', { months }) : t('checkout.consentHint')}
    </ProvisionalNotice>
  );
}

/** Sign in or create an account; `onGuest` adds « Commander sans compte ». */
export function AccountForm({
  api,
  onSignedIn,
  onGuest,
  notice,
}: {
  api: OrderApi;
  onSignedIn: () => Promise<void>;
  onGuest?: () => void;
  /** Message of an ended session, shown until the next attempt. */
  notice?: string;
}) {
  const [mode, setMode] = useState<AuthMode>('signIn');
  const [values, setValues] = useState<AuthValues>({ email: '', password: '' });
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  const submit = async (current: AuthMode) => {
    const email = values.email.trim();
    const found: Errors = {};
    if (!EMAIL_PATTERN.test(email)) found.email = t('auth.errorEmail');
    if (current === 'signUp') {
      const { length } = values.password;
      if (length < PASSWORD_MIN || length > PASSWORD_MAX) found.password = t('auth.errorPassword');
      if (!NAME_PATTERN.test(name.trim())) found.name = t('checkout.errorName');
      if (phone.trim() && !PHONE_PATTERN.test(phone.trim())) found.phone = t('auth.errorPhone');
      if (!consent) found.consent = t('checkout.errorConsent');
    } else if (!values.password) found.password = t('auth.errorPasswordEmpty');
    setErrors(found);
    setError(undefined);
    if (Object.keys(found).length > 0) return;
    setLoading(true);
    try {
      if (current === 'signUp')
        await api.signUp({
          email,
          password: values.password,
          displayName: name.trim(),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          consent,
        });
      else await api.signIn({ email, password: values.password });
      await onSignedIn();
    } catch (e) {
      // A 401 here is a wrong password, not an ended session.
      setError(
        e instanceof ApiError && e.status === 401 ? t('auth.badCredentials') : apiMessage(e),
      );
      setLoading(false);
    }
  };

  return (
    <AuthCard
      data-testid="auth-card"
      mode={mode}
      onModeChange={(m) => {
        setMode(m);
        setErrors({});
        setError(undefined);
      }}
      values={values}
      onChange={setValues}
      errors={errors}
      error={error ?? notice}
      loading={loading}
      labels={authLabels}
      onGuest={onGuest}
      onSubmit={(m) => void submit(m)}
    >
      {mode === 'signUp' && (
        <>
          <TextField
            label={t('auth.name')}
            name="name"
            autoComplete="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={errors.name}
          />
          <TextField
            label={t('auth.phone')}
            name="tel"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={errors.phone}
          />
          <ConsentField
            label={t('auth.consent')}
            checked={consent}
            onChange={setConsent}
            link={<PrivacyLink />}
            hint={<ConsentHint />}
            error={errors.consent}
          />
        </>
      )}
    </AuthCard>
  );
}
