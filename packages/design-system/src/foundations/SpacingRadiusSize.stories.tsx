import type { Meta, StoryObj } from '@storybook/react';
import tokens from '../tokens/tokens.json';

const meta = {
  title: 'Foundations/Spacing, radius, size',
  parameters: { layout: 'padded' },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const row = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-4)',
  borderTop: '1px solid var(--line)',
  padding: 'var(--space-2) 0',
} as const;
const label = { width: 'var(--size-ticket-w)', flex: 'none' } as const;

function Spacing() {
  return (
    <div>
      {tokens.spacing.tokens.map((t) => (
        <div key={t.name} style={row}>
          <div style={label}>
            <code>--{t.name}</code> · {t.value}
            <div className="caption">{t.usage}</div>
          </div>
          <span
            style={{
              display: 'block',
              height: 'var(--space-4)',
              width: `var(--${t.name})`,
              background: 'var(--leaf)',
            }}
          />
        </div>
      ))}
    </div>
  );
}

function Radius() {
  return (
    <div>
      {tokens.radius.tokens.map((t) => (
        <div key={t.name} style={row}>
          <div style={label}>
            <code>--{t.name}</code> · {t.value}
            <div className="caption">{t.usage}</div>
          </div>
          <span
            style={{
              display: 'block',
              width: 'var(--size-touch-xl)',
              height: 'var(--size-touch-lg)',
              background: 'var(--blush-soft)',
              border: '2px solid var(--ink)',
              borderRadius: `var(--${t.name})`,
            }}
          />
        </div>
      ))}
    </div>
  );
}

function Shadow() {
  return (
    <div>
      {tokens.shadow.tokens.map((t) => (
        <div key={t.name} style={row}>
          <div style={label}>
            <code>--{t.name}</code>
            <div className="caption">{t.usage}</div>
          </div>
          <span
            style={{
              display: 'block',
              width: 'var(--size-touch-xl)',
              height: 'var(--size-touch-lg)',
              background: 'var(--surface)',
              borderRadius: 'var(--radius-md)',
              boxShadow: `var(--${t.name})`,
            }}
          />
        </div>
      ))}
    </div>
  );
}

function Size() {
  return (
    <div>
      {tokens.size.tokens.map((t) => (
        <div key={t.name} style={row}>
          <div style={label}>
            <code>--{t.name}</code> · {t.value}
            <div className="caption">{t.usage}</div>
          </div>
          <span
            style={{
              display: 'block',
              height: 'var(--size-touch)',
              width: `var(--${t.name})`,
              maxWidth: '100%',
              background: 'var(--lilac-soft)',
              border: '1px solid var(--lilac-ink)',
            }}
          />
        </div>
      ))}
    </div>
  );
}

export const Spaces: Story = { name: 'Spacing', render: () => <Spacing /> };
export const Radii: Story = { name: 'Radius', render: () => <Radius /> };
export const Shadows: Story = { name: 'Shadow', render: () => <Shadow /> };
export const Sizes: Story = { name: 'Size', render: () => <Size /> };
