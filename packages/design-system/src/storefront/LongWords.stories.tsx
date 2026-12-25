import type { Meta, StoryObj } from '@storybook/react';
import { BrandHero } from '../components/BrandHero/BrandHero';
import { Container } from '../components/Container/Container';
import { SectionIntro } from '../components/SectionIntro/SectionIntro';
import { StoreHeader } from '../components/StoreHeader/StoreHeader';

/** 8 words of wide letters, and a 61 character shop name (K-DSY-041). */
const WIDE_WORDS = Array.from({ length: 8 }, () => 'MMMMMMMMMMMM').join(' ');
const LONG_NAME = 'Les Vergers et le Vrac de la Vallée de la Haute-Marne Fermier';

function Page({ name, headline }: { name: string; headline: string }) {
  return (
    <>
      <StoreHeader name={name} cartCount={3} accountLabel="Se connecter" onMenuClick={() => {}} />
      <BrandHero
        headline={[headline]}
        kicker={[headline]}
        ctaLabel={headline}
        note={headline}
        ctaHref="#/"
      />
      <Container>
        <SectionIntro eyebrow={headline} headline={headline} lead={headline} />
      </Container>
    </>
  );
}

const meta = {
  title: 'Storefront/Long words',
  component: Page,
  parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'kiloMobile' } },
} satisfies Meta<typeof Page>;
export default meta;
type Story = StoryObj<typeof meta>;

export const EightWideWords: Story = { args: { name: WIDE_WORDS, headline: WIDE_WORDS } };
export const LongShopName: Story = { args: { name: LONG_NAME, headline: LONG_NAME } };
