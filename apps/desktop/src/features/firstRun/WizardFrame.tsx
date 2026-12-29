import { PageLayout, Stack } from '@kilo/design-system';
import type { ReactNode } from 'react';
import { StorageError } from '../auth/StorageError';

/** One question per screen, at form width. */
export function WizardFrame({ children }: { children: ReactNode }) {
  return (
    <PageLayout>
      <Stack gap={6} maxWidth="size-form-w">
        <StorageError />
        {children}
      </Stack>
    </PageLayout>
  );
}
