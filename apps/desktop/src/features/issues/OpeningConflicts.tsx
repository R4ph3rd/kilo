import { Stack } from '@kilo/design-system';
import { can } from '@kilo/db';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { CaseCard } from './CaseCard';
import { CloseIssueDialog } from './CloseIssueDialog';
import { openingCaseText, readOpeningConflicts } from './model';

/** Opening stock taken on two devices. Manager only. */
export function OpeningConflicts() {
  const { session, identity } = useServices();
  const all = useKiloQuery(readOpeningConflicts);
  const [noting, setNoting] = useState<string | null>(null);
  if (!session.user || !can(session.user.role, 'settings') || !all?.length) return null;
  return (
    <Stack gap={3} data-testid="opening-conflicts">
      {all.map((i) => (
        <CaseCard
          key={i.issueId}
          text={openingCaseText(i, identity?.deviceId)}
          onSettle={() => setNoting(i.issueId)}
        />
      ))}
      {noting && <CloseIssueDialog issueId={noting} onClose={() => setNoting(null)} />}
    </Stack>
  );
}
