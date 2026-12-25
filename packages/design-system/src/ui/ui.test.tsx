import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import * as publicApi from '../index';
import { Badge } from './badge';
import { Button } from './button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './card';

const css = readFileSync(resolve(import.meta.dirname, '../styles/ui.css'), 'utf8');

describe('ui base layer', () => {
  it('Button defaults to a primary md type=button', () => {
    render(<Button>Ok</Button>);
    const b = screen.getByRole('button', { name: 'Ok' });
    expect(b).toHaveAttribute('type', 'button');
    expect(b).toHaveClass('kl-btn', 'kl-btn--md', 'kl-btn--primary');
  });
  it('Button asChild gives a link the button look, without a button type', () => {
    render(
      <Button asChild variant="secondary">
        <a href="#/x">Voir</a>
      </Button>,
    );
    const a = screen.getByRole('link', { name: 'Voir' });
    expect(a).toHaveClass('kl-btn', 'kl-btn--secondary');
    expect(a).not.toHaveAttribute('type');
  });
  it('the icon size is the icon button look, without kl-btn', () => {
    render(<Button size="icon" variant="ghost" aria-label="Fermer" />);
    const b = screen.getByRole('button', { name: 'Fermer' });
    expect(b).toHaveClass('kl-iconbtn', 'kl-btn--ghost');
    expect(b).not.toHaveClass('kl-btn');
  });
  it('Badge tone and asChild', () => {
    render(
      <Badge asChild tone="amber">
        <strong>Bientôt</strong>
      </Badge>,
    );
    expect(screen.getByText('Bientôt').tagName).toBe('STRONG');
    expect(screen.getByText('Bientôt')).toHaveClass('kl-badge', 'kl-tone-amber');
  });
  it('Card parts, with asChild for semantics', () => {
    render(
      <Card asChild>
        <article aria-label="Carte">
          <CardHeader>
            <CardTitle asChild>
              <h3>Titre</h3>
            </CardTitle>
            <CardDescription>Texte</CardDescription>
          </CardHeader>
          <CardContent>Corps</CardContent>
          <CardFooter>Pied</CardFooter>
        </article>
      </Card>,
    );
    expect(screen.getByRole('article', { name: 'Carte' })).toHaveClass('kl-ui-card');
    expect(screen.getByRole('heading', { name: 'Titre' })).toHaveClass('kl-ui-card__title');
    expect(screen.getByText('Pied')).toHaveClass('kl-ui-card__footer');
  });
  it('is not part of the public API', () => {
    for (const n of ['Card', 'CardHeader', 'Sheet', 'SheetContent', 'DialogContent']) {
      expect(Object.keys(publicApi)).not.toContain(n);
    }
  });
  it('carries the upstream licence and commit', () => {
    const readme = readFileSync(resolve(import.meta.dirname, 'README.md'), 'utf8');
    expect(readme).toContain('MIT License');
    expect(readme).toMatch(/[0-9a-f]{40}/);
  });
  it('has no Tailwind utility class and styles from tokens only', () => {
    for (const f of readdirSync(import.meta.dirname)) {
      if (!/\.tsx?$/.test(f) || f.includes('.test.') || f.includes('.stories.')) continue;
      const src = readFileSync(resolve(import.meta.dirname, f), 'utf8');
      expect(src, f).not.toMatch(/\b(rounded-|bg-|text-sm|px-\d|data-\[state)/);
    }
    const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(body).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(/);
    expect(body).not.toMatch(/(?<![\d.])(?!1px)\d+px/);
  });
});
