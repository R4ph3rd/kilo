import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AuditCheckRow } from './AuditCheckRow';
import { AuditList } from './AuditList';

const ui = (
  <AuditList aria-label="Contrôles">
    <AuditCheckRow name="Chaîne" status="ok" />
    <AuditCheckRow name="Clôture Z" status="warning" />
    <AuditCheckRow name="Numérotation" status="fail" />
  </AuditList>
);

describe('AuditList', () => {
  it('is a labelled list holding one listitem per row', () => {
    render(ui);
    const list = screen.getByRole('list', { name: 'Contrôles' });
    expect(list.tagName).toBe('UL');
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    // the failing row carries role alert, which replaces its listitem role
    expect(within(list).getByRole('alert')).toHaveTextContent('Non conforme');
  });
  it('renders without label and merges className', () => {
    render(
      <AuditList className="x" data-testid="l">
        <AuditCheckRow name="Chaîne" status="ok" />
      </AuditList>,
    );
    expect(screen.getByTestId('l')).toHaveClass('kl-audit-list', 'x');
    expect(screen.getByTestId('l')).not.toHaveAttribute('aria-label');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });
});
