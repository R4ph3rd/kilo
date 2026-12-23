import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HeroBanner, type HeroSlide } from './HeroBanner';

const slides: HeroSlide[] = [
  {
    id: 'a',
    title: 'Fruits de saison',
    text: 'Cueillis ici',
    ctaLabel: 'Voir',
    ctaHref: '#/fruits',
    category: 'fruits',
  },
  { id: 'b', title: 'Vrac -20 %', ctaLabel: 'Découvrir', category: 'vrac-sale', tone: 'amber' },
  { id: 'c', title: 'Paniers', category: 'legumes', tone: 'blush' },
];

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('HeroBanner', () => {
  it('is an accessible carousel showing one slide at a time', () => {
    render(<HeroBanner slides={slides} />);
    expect(screen.getByRole('region', { name: 'Offres du moment' })).toHaveAttribute(
      'aria-roledescription',
      'carrousel',
    );
    expect(screen.getByRole('heading', { name: 'Fruits de saison' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Vrac -20 %' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Voir' })).toHaveAttribute('href', '#/fruits');
  });
  it('arrows and dots move between slides and wrap around', () => {
    const onIndex = vi.fn();
    render(<HeroBanner slides={slides} onIndexChange={onIndex} />);
    fireEvent.click(screen.getByRole('button', { name: 'Bannière suivante' }));
    expect(screen.getByRole('heading', { name: 'Vrac -20 %' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Aller à la bannière 3 sur 3' }));
    expect(screen.getByRole('heading', { name: 'Paniers' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Bannière suivante' }));
    expect(screen.getByRole('heading', { name: 'Fruits de saison' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Bannière précédente' }));
    expect(screen.getByRole('heading', { name: 'Paniers' })).toBeVisible();
    expect(onIndex).toHaveBeenLastCalledWith(2);
  });
  it('marks the current dot', () => {
    render(<HeroBanner slides={slides} defaultIndex={1} />);
    expect(screen.getByRole('button', { name: 'Aller à la bannière 2 sur 3' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Aller à la bannière 1 sur 3' })).not.toHaveAttribute(
      'aria-current',
    );
  });
  it('covers by default, contains on request, and the slide fit wins', () => {
    const pics: HeroSlide[] = [
      { id: 'a', title: 'A', imageSrc: '/a.webp', imageAlt: 'A' },
      { id: 'b', title: 'B', imageSrc: '/b.webp', imageAlt: 'B', fit: 'cover' },
      { id: 'c', title: 'C' },
    ];
    const media = (c: HTMLElement) =>
      [...c.querySelectorAll('.kl-hero__media')].map((m) => [
        m.classList.contains('kl-hero__media--contain'),
        !!m.querySelector('.kl-pimg--contain'),
      ]);
    const off = [false, false];
    const on = [true, true];
    expect(media(render(<HeroBanner slides={pics} />).container)).toEqual([off, off, off]);
    expect(media(render(<HeroBanner slides={pics} fit="contain" />).container)).toEqual([
      on,
      off,
      off,
    ]);
    const perSlide = pics.map((s): HeroSlide => ({ ...s, fit: 'contain' }));
    expect(media(render(<HeroBanner slides={perSlide} fit="cover" />).container)).toEqual([
      on,
      on,
      off,
    ]);
  });
  it('a single banner has no controls', () => {
    render(<HeroBanner slides={[slides[0] as HeroSlide]} />);
    expect(screen.queryByRole('button', { name: /Bannière/ })).toBeNull();
    expect(screen.queryByRole('group')).toBeNull();
  });
  it('renders nothing without slides', () => {
    const { container } = render(<HeroBanner slides={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
  it('a button call to action calls onCta', () => {
    const onCta = vi.fn();
    render(<HeroBanner slides={[{ id: 'x', title: 'T', ctaLabel: 'Go', onCta }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(onCta).toHaveBeenCalledOnce();
  });
  it('autoplay advances, and pauses on focus', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    render(<HeroBanner slides={slides} autoplayMs={1000} />);
    act(() => void vi.advanceTimersByTime(1000));
    expect(screen.getByRole('heading', { name: 'Vrac -20 %' })).toBeVisible();
    fireEvent.focus(screen.getByRole('region'));
    act(() => void vi.advanceTimersByTime(5000));
    expect(screen.getByRole('heading', { name: 'Vrac -20 %' })).toBeVisible();
  });
  it('never autoplays with prefers-reduced-motion', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(<HeroBanner slides={slides} autoplayMs={1000} />);
    act(() => void vi.advanceTimersByTime(5000));
    expect(screen.getByRole('heading', { name: 'Fruits de saison' })).toBeVisible();
  });
});
