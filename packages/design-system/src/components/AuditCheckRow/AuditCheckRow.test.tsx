import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AuditCheckRow } from './AuditCheckRow';

const wrap = (ui: React.ReactElement) => render(<ul>{ui}</ul>);

describe('AuditCheckRow', () => {
  it('ok shows the word and the leaf tone', () => {
    wrap(<AuditCheckRow name="Chaîne" status="ok" detail="12 tickets" />);
    expect(screen.getByText('Conforme')).toHaveClass('kl-tone-leaf');
    expect(screen.getByText('12 tickets')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('warning is amber with a word, not an alert', () => {
    wrap(<AuditCheckRow name="Chaîne" status="warning" />);
    expect(screen.getByText('À vérifier')).toHaveClass('kl-tone-amber');
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('fail is an alert in danger tone and renders the action', () => {
    wrap(
      <AuditCheckRow name="Chaîne" status="fail" action={<button type="button">Voir</button>} />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Non conforme');
    expect(screen.getByText('Non conforme')).toHaveClass('kl-tone-danger');
    expect(screen.getByRole('button', { name: 'Voir' })).toBeInTheDocument();
  });
  it('overrides the status words', () => {
    wrap(<AuditCheckRow name="N" status="ok" labels={{ ok: 'OK' }} />);
    expect(screen.getByText('OK')).toBeInTheDocument();
  });
});
