import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TextField } from '@kilo/design-system';
import { useScanner } from './useScanner';

function Probe({ onScan }: { onScan: (c: string) => void }) {
  useScanner(onScan);
  return <TextField label="Nom" />;
}

function type(target: Element, text: string, gapMs = 0) {
  for (const ch of text) {
    fireEvent.keyDown(target, { key: ch });
    if (gapMs) act(() => void vi.advanceTimersByTime(gapMs));
  }
}

describe('useScanner', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('emits a burst ended by Enter', () => {
    const onScan = vi.fn();
    render(<Probe onScan={onScan} />);
    type(document.body, '3017620422003');
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(onScan).toHaveBeenCalledWith('3017620422003');
  });

  it('passes GS sent as Ctrl+] through raw', () => {
    const onScan = vi.fn();
    render(<Probe onScan={onScan} />);
    type(document.body, '0103017620422003');
    fireEvent.keyDown(document.body, { key: ']', ctrlKey: true });
    type(document.body, '10AB');
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(onScan).toHaveBeenCalledWith('0103017620422003\x1d10AB');
  });

  it('keeps a literal <GS> marker untouched', () => {
    const onScan = vi.fn();
    render(<Probe onScan={onScan} />);
    type(document.body, '10AB<GS>2101');
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(onScan).toHaveBeenCalledWith('10AB<GS>2101');
  });

  it('ignores short input and slow typing', () => {
    const onScan = vi.fn();
    render(<Probe onScan={onScan} />);
    type(document.body, 'abc');
    fireEvent.keyDown(document.body, { key: 'Enter' });
    type(document.body, '12345678', 80);
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(onScan).not.toHaveBeenCalled();
  });

  it('ignores bursts typed in a text field', () => {
    const onScan = vi.fn();
    render(<Probe onScan={onScan} />);
    const input = screen.getByLabelText('Nom');
    type(input, '3017620422003');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onScan).not.toHaveBeenCalled();
  });
});
