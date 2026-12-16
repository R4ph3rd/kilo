import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { KeyValueList } from './KeyValueList';

const items = [
  { key: 'cost', label: 'Coût d’achat', value: '4,20 €' },
  { key: 'vat', label: 'TVA', value: <b>5,5 %</b> },
  { key: 'total', label: 'Prix TTC', value: '6,95 €', emphasis: true },
];

describe('KeyValueList', () => {
  it('renders every pair as dt/dd inside a dl', () => {
    const { container } = render(<KeyValueList items={items} />);
    const dl = container.querySelector('dl');
    expect(dl).toHaveClass('kl-kv');
    expect(dl?.querySelectorAll('dt')).toHaveLength(3);
    expect(dl?.querySelectorAll('dd')).toHaveLength(3);
    const first = dl?.children[0] as HTMLElement;
    expect(within(first).getByText('Coût d’achat').tagName).toBe('DT');
    expect(within(first).getByText('4,20 €').tagName).toBe('DD');
  });
  it('accepts a node as value', () => {
    render(<KeyValueList items={items} />);
    expect(screen.getByText('5,5 %').tagName).toBe('B');
  });
  it('exposes term and definition roles', () => {
    render(<KeyValueList items={items} />);
    expect(screen.getAllByRole('term')).toHaveLength(3);
    expect(screen.getAllByRole('definition')).toHaveLength(3);
  });
  it('is default density unless compact, and marks emphasis', () => {
    const { container, rerender } = render(<KeyValueList items={items} />);
    expect(container.firstChild).not.toHaveClass('kl-kv--compact');
    expect(container.querySelectorAll('.is-total')).toHaveLength(1);
    rerender(<KeyValueList items={items} density="compact" />);
    expect(container.firstChild).toHaveClass('kl-kv--compact');
  });
  it('renders an empty list without rows', () => {
    const { container } = render(<KeyValueList items={[]} />);
    expect(container.querySelectorAll('dt')).toHaveLength(0);
  });
});
