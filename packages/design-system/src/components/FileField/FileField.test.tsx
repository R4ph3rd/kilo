import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FileField } from './FileField';

const png = new File(['x'], 'photo.png', { type: 'image/png' });
const pdf = new File(['x'], 'doc.pdf', { type: 'application/pdf' });

describe('FileField', () => {
  it('has an accessible file input named by the label and a default button label', () => {
    render(<FileField label="Photo" accept="image/*" onFiles={() => {}} />);
    const input = screen.getByLabelText('Photo') as HTMLInputElement;
    expect(input.type).toBe('file');
    expect(input).toHaveAttribute('accept', 'image/*');
    expect(screen.getByText('Choisir un fichier')).toBeInTheDocument();
    expect(input).toHaveClass('kl-sr'); // hidden visually, still focusable
  });
  it('the button label is a label of the input (click opens the picker)', () => {
    render(<FileField label="Photo" buttonLabel="Choisir une photo" onFiles={() => {}} />);
    const btn = screen.getByText('Choisir une photo').closest('label') as HTMLLabelElement;
    expect(btn.htmlFor).toBe((screen.getByLabelText('Photo') as HTMLInputElement).id);
  });
  it('calls onFiles with the chosen files', () => {
    const onFiles = vi.fn();
    render(<FileField label="Photo" onFiles={onFiles} />);
    fireEvent.change(screen.getByLabelText('Photo'), { target: { files: [png] } });
    expect(onFiles).toHaveBeenCalledWith([png]);
  });
  it('drop: accepted files only, first file unless multiple', () => {
    const onFiles = vi.fn();
    const { container } = render(<FileField label="Photo" accept="image/*" onFiles={onFiles} />);
    const zone = container.querySelector('.kl-file__zone') as HTMLElement;
    const ev = createEvent.drop(zone);
    Object.defineProperty(ev, 'dataTransfer', { value: { files: [pdf, png] } });
    fireEvent(zone, ev);
    expect(onFiles).toHaveBeenCalledWith([png]);
  });
  it('drop of only rejected files does nothing; extension accept works', () => {
    const onFiles = vi.fn();
    const { container } = render(<FileField label="Doc" accept=".png" onFiles={onFiles} />);
    const zone = container.querySelector('.kl-file__zone') as HTMLElement;
    const ev = createEvent.drop(zone);
    Object.defineProperty(ev, 'dataTransfer', { value: { files: [pdf] } });
    fireEvent(zone, ev);
    expect(onFiles).not.toHaveBeenCalled();
    const ev2 = createEvent.drop(zone);
    Object.defineProperty(ev2, 'dataTransfer', { value: { files: [png] } });
    fireEvent(zone, ev2);
    expect(onFiles).toHaveBeenCalledOnce();
  });
  it('drag over highlights the zone', () => {
    const { container } = render(<FileField label="P" onFiles={() => {}} />);
    const zone = container.querySelector('.kl-file__zone') as HTMLElement;
    fireEvent.dragOver(zone);
    expect(zone).toHaveClass('is-over');
    fireEvent.dragLeave(zone);
    expect(zone).not.toHaveClass('is-over');
  });
  it('busy: locked, shows the busy label, ignores drops', () => {
    const onFiles = vi.fn();
    const { container } = render(<FileField label="P" busy onFiles={onFiles} />);
    expect(screen.getByLabelText('P')).toBeDisabled();
    expect(screen.getByLabelText('P')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Envoi en cours…')).toBeInTheDocument();
    const zone = container.querySelector('.kl-file__zone') as HTMLElement;
    const ev = createEvent.drop(zone);
    Object.defineProperty(ev, 'dataTransfer', { value: { files: [png] } });
    fireEvent(zone, ev);
    expect(onFiles).not.toHaveBeenCalled();
  });
  it('disabled', () => {
    render(<FileField label="P" disabled onFiles={() => {}} />);
    expect(screen.getByLabelText('P')).toBeDisabled();
  });
  it('hint, and error replaces it with aria-invalid', () => {
    const { rerender } = render(
      <FileField label="P" hint="JPEG ou PNG, 2 Mo" onFiles={() => {}} />,
    );
    expect(screen.getByText('JPEG ou PNG, 2 Mo')).toBeInTheDocument();
    rerender(
      <FileField
        label="P"
        hint="JPEG ou PNG, 2 Mo"
        error="Fichier trop lourd"
        onFiles={() => {}}
      />,
    );
    expect(screen.queryByText('JPEG ou PNG, 2 Mo')).toBeNull();
    expect(screen.getByText('Fichier trop lourd')).toBeInTheDocument();
    expect(screen.getByLabelText('P')).toHaveAttribute('aria-invalid', 'true');
  });
  it('passes capture to the native input', () => {
    const { rerender } = render(<FileField label="Photo" onFiles={() => {}} />);
    expect(screen.getByLabelText('Photo')).not.toHaveAttribute('capture');
    rerender(<FileField label="Photo" accept="image/*" capture="environment" onFiles={() => {}} />);
    expect(screen.getByLabelText('Photo')).toHaveAttribute('capture', 'environment');
  });
});
