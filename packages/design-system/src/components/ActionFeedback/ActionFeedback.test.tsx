import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionFeedback } from './ActionFeedback';

describe('ActionFeedback', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('keeps an empty, already mounted live region when there is no message', () => {
    render(<ActionFeedback />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
  it('announces the message in a status region', () => {
    render(<ActionFeedback message="Prix enregistré" />);
    expect(screen.getByRole('status')).toHaveTextContent('Prix enregistré');
    expect(screen.getByRole('status')).toHaveClass('kl-feedback--success');
  });
  it('disappears after the default 2.5 s and calls onDismiss once', () => {
    const onDismiss = vi.fn();
    render(<ActionFeedback message="Prix enregistré" onDismiss={onDismiss} />);
    act(() => void vi.advanceTimersByTime(2499));
    expect(screen.getByRole('status')).toHaveTextContent('Prix enregistré');
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
  it('honours a custom duration', () => {
    render(<ActionFeedback message="Fait" duration={500} />);
    act(() => void vi.advanceTimersByTime(500));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
  it('replays when triggerKey changes with the same message', () => {
    const { rerender } = render(<ActionFeedback message="Fait" triggerKey={1} />);
    act(() => void vi.advanceTimersByTime(2500));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    rerender(<ActionFeedback message="Fait" triggerKey={2} />);
    expect(screen.getByRole('status')).toHaveTextContent('Fait');
  });
  it('error tone is an alert with the danger class', () => {
    render(<ActionFeedback tone="error" message="Prix minimal : 5,70 €/kg" />);
    expect(screen.getByRole('alert')).toHaveClass('kl-feedback--error');
  });
  it('overlay is a modifier class and passes props through', () => {
    render(<ActionFeedback overlay message="Ok" data-testid="fb" />);
    expect(screen.getByTestId('fb')).toHaveClass('kl-feedback--overlay');
  });
});
