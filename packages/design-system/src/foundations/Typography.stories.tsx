import type { Meta, StoryObj } from '@storybook/react';
import tokens from '../tokens/tokens.json';

const meta = { title: 'Foundations/Typography', parameters: { layout: 'padded' } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function Scale() {
  return (
    <div className="kl-stack">
      {tokens.type.groups.map((g) => (
        <section key={g.name} className="kl-stack">
          <h3 className="heading">
            {g.name} · {g.family === 'display' ? 'Bricolage Grotesque' : 'Figtree'}
          </h3>
          {g.styles.map((s) => (
            <div
              key={s.name}
              style={{ borderTop: '1px solid var(--line)', paddingTop: 'var(--space-2)' }}
            >
              <div
                style={{
                  font: `var(--text-${s.name})`,
                  textTransform: s.name === 'overline' ? 'uppercase' : undefined,
                }}
              >
                Lentilles vertes 0,742 kg · 6,30 €/kg
              </div>
              <div className="caption">
                <code>{s.name}</code> · {s.fontSize}/{s.lineHeight} · weight {s.fontWeight} ·{' '}
                {s.usage}
              </div>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

export const TypeScale: Story = { render: () => <Scale /> };
