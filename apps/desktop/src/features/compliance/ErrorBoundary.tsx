import { Banner, Button } from '@kilo/design-system';
import { Component, type ReactNode } from 'react';
import { t } from '../../i18n';

interface Props {
  children: ReactNode;
  /** JET: reports the failure (kind, short detail). Never throws. */
  onError: (kind: string, detail: string) => void;
}

/** A screen that crashes shows a notice and a way back, and the failure goes to the JET. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error): void {
    this.props.onError('ui', error.message.slice(0, 200));
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <Banner
        tone="danger"
        title={t('app.crash.title')}
        action={
          <Button onClick={() => this.setState({ failed: false })}>{t('app.crash.retry')}</Button>
        }
      >
        {t('app.crash.body')}
      </Banner>
    );
  }
}
