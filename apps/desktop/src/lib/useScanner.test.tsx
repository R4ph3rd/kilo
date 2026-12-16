import { act, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutEffect } from 'react';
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
  it('uses the callback of the latest commit for a scan landing before passive effects flush', () => {
    vi.useRealTimers();
    const stale = vi.fn();
    const fresh = vi.fn();
    function Scanning({ onScan, fire }: { onScan: (c: string) => void; fire: boolean }) {
      useScanner(onScan);
      // Runs after useScanner's layout effect and before any passive effect of this commit.
      useLayoutEffect(() => {
        if (!fire) return;
        for (const ch of '1234') fireEvent.keyDown(document.body, { key: ch });
        fireEvent.keyDown(document.body, { key: 'Enter' });
      });
      return null;
    }
    const { rerender } = render(<Scanning onScan={stale} fire={false} />);
    rerender(<Scanning onScan={fresh} fire />);
    expect(stale).not.toHaveBeenCalled();
    expect(fresh).toHaveBeenCalledWith('1234');
  });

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

describe('useScanner, focus moving mid-burst', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('delivers head and tail as one scan when focus lands in a field mid-burst', () => {
    const onScan = vi.fn();
    render(<Probe onScan={onScan} />);
    const input = screen.getByLabelText('Nom') as HTMLInputElement;
    type(document.body, '376385');
    // Focus lands now: the rest is typed into the field.
    input.focus();
    for (const ch of '9260595') {
      fireEvent.keyDown(input, { key: ch });
      input.value += ch;
    }
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onScan).toHaveBeenCalledTimes(1);
    expect(onScan).toHaveBeenCalledWith('3763859260595');
    expect(input.value).toBe('');
  });

  it('leaves a field alone when nothing was typed outside it', () => {
    const onScan = vi.fn();
    render(<Probe onScan={onScan} />);
    const input = screen.getByLabelText('Nom') as HTMLInputElement;
    input.focus();
    for (const ch of 'abcdef') {
      fireEvent.keyDown(input, { key: ch });
      input.value += ch;
    }
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onScan).not.toHaveBeenCalled();
    expect(input.value).toBe('abcdef');
  });
});
