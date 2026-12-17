import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CameraPreview } from './CameraPreview';

const fakeStream = { id: 's' } as unknown as MediaStream;

describe('CameraPreview', () => {
  it('attaches the stream to a muted inline autoplay video', () => {
    const { container } = render(<CameraPreview stream={fakeStream} label="Caméra" />);
    const v = container.querySelector('video') as HTMLVideoElement;
    expect(v.srcObject).toBe(fakeStream);
    expect(v.muted).toBe(true);
    expect(v).toHaveAttribute('playsinline');
    expect(v.autoplay).toBe(true);
    expect(container.firstElementChild).toHaveAttribute('data-state', 'active');
  });
  it('re-attaches when the stream changes and detaches on null', () => {
    const { container, rerender } = render(<CameraPreview stream={fakeStream} label="Caméra" />);
    const other = { id: 'o' } as unknown as MediaStream;
    rerender(<CameraPreview stream={other} label="Caméra" />);
    expect((container.querySelector('video') as HTMLVideoElement).srcObject).toBe(other);
    rerender(<CameraPreview stream={null} label="Caméra" />);
    expect(container.querySelector('video')).toBeNull();
  });
  it('idle shows the label placeholder, no video', () => {
    const { container } = render(<CameraPreview label="Caméra prête" />);
    expect(container.querySelector('video')).toBeNull();
    expect(screen.getByText('Caméra prête')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute('data-state', 'idle');
  });
  it('error shows errorText in an alert and no video', () => {
    const { container } = render(
      <CameraPreview
        stream={fakeStream}
        state="error"
        label="Caméra"
        errorText="Accès refusé : autorisez la caméra"
      />,
    );
    expect(container.querySelector('video')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('Accès refusé : autorisez la caméra');
  });
  it('has an accessible name and passthrough props', () => {
    render(<CameraPreview label="Aperçu caméra" data-testid="cam" className="x" />);
    const g = screen.getByRole('group', { name: 'Aperçu caméra' });
    expect(g).toHaveAttribute('data-testid', 'cam');
    expect(g).toHaveClass('kl-camera', 'x');
  });
  it('active video is named too', () => {
    render(<CameraPreview stream={fakeStream} label="Aperçu caméra" />);
    expect(screen.getAllByLabelText('Aperçu caméra').length).toBeGreaterThan(0);
  });
});
