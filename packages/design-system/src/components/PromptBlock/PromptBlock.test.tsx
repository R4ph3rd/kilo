import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PromptBlock } from './PromptBlock';

const text = 'Ligne une\n  ligne deux';
const setClipboard = (value: unknown) =>
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
const setExec = (value: unknown) =>
  Object.defineProperty(document, 'execCommand', { configurable: true, value });
const copyButton = () => screen.getByRole('button', { name: 'Copier' });

afterEach(() => {
  setClipboard(undefined);
  setExec(undefined);
});

describe('PromptBlock', () => {
  it('shows the text untouched, in a block named by its title', () => {
    const { container } = render(<PromptBlock title="Installer" description="Aide" text={text} />);
    expect(screen.getByRole('region', { name: 'Installer' })).toBeInTheDocument();
    expect(container.querySelector('pre')?.textContent).toBe(text);
    expect(screen.getByText('Aide')).toBeInTheDocument();
    expect(copyButton()).toHaveAccessibleDescription('Installer');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
  it('copies with the clipboard API and announces « Copié »', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    const onCopy = vi.fn();
    render(<PromptBlock title="T" text={text} onCopy={onCopy} />);
    fireEvent.click(copyButton());
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Copié'));
    expect(writeText).toHaveBeenCalledWith(text);
    expect(onCopy).toHaveBeenCalledOnce();
  });
  it('falls back to execCommand when the clipboard API is missing or refuses', async () => {
    for (const clipboard of [undefined, { writeText: () => Promise.reject(new Error('no')) }]) {
      setClipboard(clipboard);
      let copied = '';
      setExec(
        vi.fn(() => ((copied = (document.activeElement as HTMLTextAreaElement).value), true)),
      );
      const { container, unmount } = render(<PromptBlock title="T" text={text} />);
      fireEvent.click(copyButton());
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Copié'));
      expect(copied).toBe(text);
      expect(container.querySelector('textarea')).toBeNull();
      unmount();
    }
  });
  it('when nothing can copy, says so and selects the text', async () => {
    setExec(() => false);
    const onCopy = vi.fn();
    render(<PromptBlock title="T" text={text} onCopy={onCopy} />);
    fireEvent.click(copyButton());
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Copie impossible'));
    expect(window.getSelection()?.toString()).toContain('Ligne une');
    expect(onCopy).not.toHaveBeenCalled();
  });
});
