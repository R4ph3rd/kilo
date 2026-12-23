import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Tabs, type TabItem } from './Tabs';

const tabs: TabItem[] = [
  { value: 'dyn', label: 'Zone dynamique', content: <p>Dynamique</p> },
  { value: 'pin', label: 'Épinglés', count: 4, content: <p>Épinglés ici</p> },
  { value: 'cat', label: 'Catalogue', icon: 'search', content: <p>Catalogue ici</p> },
];

describe('Tabs', () => {
  it('has tablist, tabs and one labelled panel linked by aria-controls', () => {
    render(<Tabs label="Produits" tabs={tabs} />);
    expect(screen.getByRole('tablist', { name: 'Produits' })).toBeInTheDocument();
    const first = screen.getByRole('tab', { name: 'Zone dynamique' });
    expect(first).toHaveAttribute('aria-selected', 'true');
    const panel = screen.getByRole('tabpanel', { name: 'Zone dynamique' });
    expect(first.getAttribute('aria-controls')).toBe(panel.id);
    expect(screen.getByRole('tab', { name: /Épinglés/ })).toHaveAttribute('aria-selected', 'false');
    expect(screen.queryByText('Épinglés ici')).not.toBeInTheDocument();
  });
  it('shows the count of a tab', () => {
    render(<Tabs label="Produits" tabs={tabs} />);
    expect(screen.getByRole('tab', { name: /^Épinglés\s?4$/ })).toBeInTheDocument();
  });
  it('click selects and reports; roving tabindex follows', async () => {
    const onChange = vi.fn();
    render(<Tabs label="Produits" tabs={tabs} onChange={onChange} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Catalogue' }));
    expect(onChange).toHaveBeenCalledWith('cat');
    expect(screen.getByText('Catalogue ici')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Catalogue' })).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tab', { name: 'Zone dynamique' })).toHaveAttribute('tabindex', '-1');
  });
  it('arrow keys, Home and End move focus and selection, wrapping around', async () => {
    render(<Tabs label="Produits" tabs={tabs} />);
    screen.getByRole('tab', { name: 'Zone dynamique' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: /Épinglés/ })).toHaveFocus();
    expect(screen.getByRole('tab', { name: /Épinglés/ })).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Catalogue' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Zone dynamique' })).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Catalogue' })).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Zone dynamique' })).toHaveFocus();
  });
  it('skips disabled tabs', async () => {
    render(<Tabs label="P" tabs={[tabs[0]!, { ...tabs[1]!, disabled: true }, tabs[2]!]} />);
    screen.getByRole('tab', { name: 'Zone dynamique' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Catalogue' })).toHaveFocus();
  });
  it('is controlled when value is set', async () => {
    const onChange = vi.fn();
    render(<Tabs label="P" tabs={tabs} value="pin" onChange={onChange} />);
    expect(screen.getByRole('tabpanel', { name: /Épinglés/ })).toBeVisible();
    await userEvent.click(screen.getByRole('tab', { name: 'Catalogue' }));
    expect(onChange).toHaveBeenCalledWith('cat');
    expect(screen.getByRole('tab', { name: /Épinglés/ })).toHaveAttribute('aria-selected', 'true');
  });
  it('keepMounted keeps hidden panels in the DOM so local state survives', async () => {
    render(
      <Tabs
        label="P"
        keepMounted
        tabs={[
          { value: 'a', label: 'A', content: <input aria-label="Recherche" /> },
          { value: 'b', label: 'B', content: <p>B</p> },
        ]}
      />,
    );
    await userEvent.type(screen.getByLabelText('Recherche'), 'noix');
    await userEvent.click(screen.getByRole('tab', { name: 'B' }));
    expect(
      screen.getByLabelText('Recherche', { selector: 'input' }).closest('[role=tabpanel]'),
    ).toHaveAttribute('hidden');
    await userEvent.click(screen.getByRole('tab', { name: 'A' }));
    expect(screen.getByLabelText('Recherche')).toHaveValue('noix');
  });
});
