import { useState, type FormEvent, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Banner } from '../Banner/Banner';
import { Button } from '../Button/Button';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';
import { TextField } from '../TextField/TextField';

export type AuthMode = 'signIn' | 'signUp';

export interface AuthValues {
  email: string;
  password: string;
}

export interface AuthCardLabels {
  modes: string;
  signIn: string;
  signUp: string;
  email: string;
  password: string;
  passwordHint: string;
  submitSignIn: string;
  submitSignUp: string;
  submitting: string;
  guest: string;
  errorSignIn: string;
  errorSignUp: string;
}

const DEFAULT_LABELS: AuthCardLabels = {
  modes: 'Accès au compte',
  signIn: 'Se connecter',
  signUp: 'Créer un compte',
  email: 'E-mail',
  password: 'Mot de passe',
  passwordHint: '8 caractères au minimum.',
  submitSignIn: 'Me connecter',
  submitSignUp: 'Créer mon compte',
  submitting: 'Un instant…',
  guest: 'Commander sans compte',
  errorSignIn: 'Connexion impossible',
  errorSignUp: 'Compte non créé',
};

export interface AuthCardProps extends CommonProps {
  /** Controlled when set. */
  mode?: AuthMode;
  defaultMode?: AuthMode;
  onModeChange?: (mode: AuthMode) => void;
  values: AuthValues;
  onChange: (values: AuthValues) => void;
  errors?: Partial<Record<keyof AuthValues, string>>;
  /** Failure of the last attempt (banner). */
  error?: string;
  loading?: boolean;
  /** Extra fields above the submit button (consent on sign up). */
  children?: ReactNode;
  onSubmit: (mode: AuthMode, values: AuthValues) => void;
  /** Secondary action « Commander sans compte »; absent = no button. */
  onGuest?: () => void;
  labels?: Partial<AuthCardLabels>;
}

/** Sign in or create an account with e-mail and password, or go on as a guest. */
export function AuthCard({
  mode,
  defaultMode = 'signIn',
  onModeChange,
  values,
  onChange,
  errors,
  error,
  loading,
  children,
  onSubmit,
  onGuest,
  labels,
  className,
  id,
  'data-testid': testId,
}: AuthCardProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const [inner, setInner] = useState<AuthMode>(defaultMode);
  const current = mode ?? inner;
  const signUp = current === 'signUp';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!loading) onSubmit(current, values);
  };
  return (
    <div className={cx('kl-auth', className)} id={id} data-testid={testId}>
      <SegmentedControl
        label={l.modes}
        block
        value={current}
        options={[
          { value: 'signIn', label: l.signIn },
          { value: 'signUp', label: l.signUp },
        ]}
        onChange={(v) => {
          setInner(v as AuthMode);
          onModeChange?.(v as AuthMode);
        }}
      />
      <form className="kl-checkout" noValidate onSubmit={submit}>
        {error && (
          <Banner tone="danger" title={signUp ? l.errorSignUp : l.errorSignIn}>
            {error}
          </Banner>
        )}
        <TextField
          label={l.email}
          name="email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={(e) => onChange({ ...values, email: e.target.value })}
          error={errors?.email}
        />
        <TextField
          label={l.password}
          name="password"
          type="password"
          autoComplete={signUp ? 'new-password' : 'current-password'}
          value={values.password}
          onChange={(e) => onChange({ ...values, password: e.target.value })}
          hint={signUp ? l.passwordHint : undefined}
          error={errors?.password}
        />
        {children}
        <Button type="submit" size="lg" block loading={loading}>
          {loading ? l.submitting : signUp ? l.submitSignUp : l.submitSignIn}
        </Button>
      </form>
      {onGuest && (
        <Button variant="secondary" size="lg" block onClick={onGuest}>
          {l.guest}
        </Button>
      )}
    </div>
  );
}
