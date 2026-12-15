import type { Meta, StoryObj } from '@storybook/react';
import tokens from '../tokens/tokens.json';

const meta = { title: 'Foundations/Colours', parameters: { layout: 'padded' } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const colours = tokens.color.tokens;

function Swatches() {
  return (
    <table className="kl-foundation-table" style={{ borderCollapse: 'collapse', width: '100%' }}>
      <thead>
        <tr>
          <th align="left">Swatch</th>
          <th align="left">Token</th>
          <th align="left">Light</th>
          <th align="left">Dark</th>
          <th align="left">Usage</th>
        </tr>
      </thead>
      <tbody>
        {colours.map((c) => (
          <tr key={c.name} style={{ borderTop: '1px solid var(--line)' }}>
            <td>
              <span
                aria-hidden="true"
                style={{
                  display: 'block',
                  width: 'var(--size-touch-lg)',
                  height: 'var(--size-touch)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--line-strong)',
                  background: `var(--${c.name})`,
                }}
              />
            </td>
            <td>
              <code>--{c.name}</code>
            </td>
            <td>
              <code>{c.value.light}</code>
            </td>
            <td>
              <code>{c.value.dark}</code>
            </td>
            <td className="caption">{c.usage}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export const AllColours: Story = { render: () => <Swatches /> };
