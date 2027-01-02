import type { Meta, StoryObj } from '@storybook/react';
import { ProvisionalNotice } from './ProvisionalNotice';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Feedback/ProvisionalNotice',
  component: ProvisionalNotice,
  tags: ['autodocs'],
  args: {
    title: 'Décision provisoire',
    children: 'Les tickets sont émis sans certification fiscale en attendant la décision.',
  },
} satisfies Meta<typeof ProvisionalNotice>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithTag: Story = { args: { tag: 'en cours de validation' } };
export const Compact: Story = {
  args: { compact: true, children: 'Code de remise provisoire.', tag: 'en cours de validation' },
};
export const CompactNoTag: Story = { args: { compact: true } };

const retention = {
  compact: true,
  children:
    'Vos informations sont conservées 12 mois. Le texte légal et cette durée ne sont pas encore validés par le magasin.',
};
export const RetentionPhone: Story = { parameters: phone(), args: retention };
export const RetentionDesktop: Story = { parameters: desk(), args: retention };
export const RetentionInFormPhone: Story = { parameters: phone(324), args: retention };
export const RetentionInFormDesktop: Story = { parameters: desk(1166), args: retention };
export const ServerWindow: Story = {
  parameters: desk(878),
  args: { ...retention, tag: 'en cours de validation' },
};

/** Notices of the till settings and of the installer, on one line or wrapping. */
const short = {
  compact: true,
  children: 'Le code est à usage unique et expire.',
  tag: 'en cours de validation',
};
const long = {
  ...short,
  children:
    'Builds non signés : Windows peut afficher un avertissement à l’installation. La signature du code attend la décision du magasin pilote.',
};
export const TillOneLine: Story = { parameters: desk(1094), args: short };
export const TillWrapped: Story = { parameters: desk(1094), args: long };
export const TillBannerOneLine: Story = { parameters: desk(712), args: short };
export const TillBannerWrapped: Story = { parameters: desk(712), args: long };
export const TillNarrowOneLine: Story = { parameters: desk(644), args: short };
export const TillNarrowWrapped: Story = { parameters: desk(644), args: long };
export const InstallerOneLine: Story = { parameters: desk(1198), args: short };
export const InstallerWrapped: Story = { parameters: desk(1198), args: long };

export const SettingsSetup: Story = {
  parameters: desk(1094),
  args: {
    compact: true,
    children:
      'Seul le nom du magasin bloque les ventes ; SIRET, adresse et numéro de TVA sont conseillés.',
    tag: 'en cours de validation',
  },
};
export const SettingsPairing: Story = {
  parameters: desk(1094),
  args: {
    compact: true,
    children:
      'Le code est à usage unique et valable 5 minutes. La revue de sécurité de ce mode d’association reste à faire.',
    tag: 'en cours de validation',
  },
};
export const SettingsBuilds: Story = {
  parameters: desk(1094),
  args: {
    compact: true,
    children:
      'Builds non signés : Windows peut afficher un avertissement, l’Android est un APK de débogage, l’iOS ne tourne que dans le simulateur. Les mises à jour sont manuelles, depuis la page de publication.',
    tag: 'en cours de validation',
  },
};
export const SettingsClosings: Story = {
  parameters: desk(1094),
  args: {
    compact: true,
    children:
      'Clôtures : année civile ; un mois se clôt une fois écoulé et exige un Z par jour de vente ; une année exige 12 mois clos, même vides ; un Z tardif après la clôture du mois est refusé.',
    tag: 'en cours de validation',
  },
};
export const SettingsArchives: Story = {
  parameters: desk(1094),
  args: {
    compact: true,
    children:
      'Archives : une archive par caisse et par mois ; la clé du serveur n’est pas chiffrée ; la durée de conservation reste à définir ; rien n’est jamais supprimé.',
    tag: 'en cours de validation',
  },
};
export const SettingsBags: Story = {
  parameters: desk(1094),
  args: {
    compact: true,
    children:
      'Valeurs par défaut : sac kraft 8 g, sac plastique 3 g. Pesez vos sacs et ajustez (décision provisoire M8-16).',
    tag: 'en cours de validation',
  },
};
