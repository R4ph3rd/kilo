import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { VERSION } from './index';

describe('placeholder', () => {
  it('renders with jsdom', () => {
    render(<p>{VERSION}</p>);
    expect(screen.getByText('0.0.0')).toBeInTheDocument();
  });
});
