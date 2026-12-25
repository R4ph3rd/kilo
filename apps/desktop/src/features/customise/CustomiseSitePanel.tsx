import {
  Button,
  FONT_ALLOWLIST,
  GuideSteps,
  Inline,
  Panel,
  PromptBlock,
  Stack,
  Text,
  THEME_PRESETS,
  type FontRole,
} from '@kilo/design-system';
import { useState } from 'react';
// The one source of the prompts and of the section list: the shop template and the storefront.
import library from '../../../../../scripts/boutique-template/prompts.fr.json';
import {
  MAX_SECTIONS,
  MAX_WORD,
  REPEATABLE_TYPES,
  SECTION_FIELDS,
  SECTION_TYPES,
} from '../../../../store/src/site/catalogue';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { Provisional } from '../Provisional';

const EXPORT_COMMAND = 'node scripts/export-boutique.mjs <dossier>';

/** Prompts shown inside a given step, by id. Every other prompt goes to the « change the look » step. */
const STEP_PROMPTS = {
  open: ['install'],
  deploy: ['deploy'],
  check: ['preview', 'check', 'undo'],
};
const PLACED = new Set(Object.values(STEP_PROMPTS).flat());

const copyLabels = () => ({
  copy: t('customise.copy'),
  copied: t('customise.copied'),
  failed: t('customise.copyFailed'),
});

function Prompts({ ids }: { ids?: string[] }) {
  const prompts = library.prompts.filter((p) => (ids ? ids.includes(p.id) : !PLACED.has(p.id)));
  return (
    <>
      {prompts.map((p) => (
        <PromptBlock
          key={p.id}
          data-testid={`prompt-${p.id}`}
          title={p.title}
          description={p.when}
          text={p.text}
          labels={copyLabels()}
        />
      ))}
    </>
  );
}

const fontNames = (role: FontRole) =>
  Object.values(FONT_ALLOWLIST)
    .filter((f) => (f.roles as readonly FontRole[]).includes(role))
    .map((f) => f.label)
    .join(', ');

const sectionName = (type: string) => t(`customise.section.${type}`);

/** What a site may and may not change, read from the storefront catalogue and theme contract. */
function Limits() {
  const { hero, text, offers } = SECTION_FIELDS;
  return (
    <Stack gap={3} data-testid="customise-limits">
      <b className="heading">{t('customise.can.title')}</b>
      <Text>
        {t('customise.can.sections', {
          list: SECTION_TYPES.map(sectionName).join(', '),
          repeat: REPEATABLE_TYPES.map(sectionName).join(', '),
          max: MAX_SECTIONS,
        })}
      </Text>
      <Text>
        {t('customise.can.presets', {
          list: Object.values(THEME_PRESETS)
            .map((p) => p.label)
            .join(', '),
        })}
      </Text>
      <Text>{t('customise.can.headingFonts', { list: fontNames('heading') })}</Text>
      <Text>{t('customise.can.bodyFonts', { list: fontNames('body') })}</Text>
      <Text>{t('customise.can.content')}</Text>
      <b className="heading">{t('customise.rules.title')}</b>
      <Text>{t('customise.rules.folder')}</Text>
      <Text>{t('customise.rules.logo')}</Text>
      <Text>{t('customise.rules.image')}</Text>
      <Text>
        {t('customise.rules.words', {
          heroChars: hero.headline.max,
          heroWord: hero.headline.maxWord,
          headlineWord: text.headline.maxWord,
          titleWord: offers.title.maxWord,
          word: MAX_WORD,
        })}
      </Text>
      <Text>{t('customise.rules.locked')}</Text>
    </Stack>
  );
}

function Guide() {
  return (
    <Stack gap={5} maxWidth="size-form-w">
      <GuideSteps
        level={4}
        label={t('customise.steps.label')}
        steps={[
          {
            id: 'get',
            title: t('customise.step.get.title'),
            children: (
              <Stack gap={3}>
                <Text>{t('customise.step.get.body')}</Text>
                <PromptBlock
                  title={t('customise.step.get.command')}
                  text={EXPORT_COMMAND}
                  labels={copyLabels()}
                />
                <Text muted>{t('customise.step.get.later')}</Text>
              </Stack>
            ),
          },
          {
            id: 'open',
            title: t('customise.step.open.title'),
            children: (
              <Stack gap={3}>
                <Text>{t('customise.step.open.body')}</Text>
                <Prompts ids={STEP_PROMPTS.open} />
              </Stack>
            ),
          },
          {
            id: 'deploy',
            title: t('customise.step.deploy.title'),
            children: (
              <Stack gap={3}>
                <Text>{t('customise.step.deploy.body')}</Text>
                <Prompts ids={STEP_PROMPTS.deploy} />
              </Stack>
            ),
          },
          {
            id: 'connect',
            title: t('customise.step.connect.title'),
            children: (
              <Stack gap={3}>
                <Text>{t('customise.step.connect.body')}</Text>
                <Text>{t('customise.step.connect.https')}</Text>
                <Provisional id="siteHosting" />
              </Stack>
            ),
          },
          {
            id: 'change',
            title: t('customise.step.change.title'),
            children: (
              <Stack gap={3}>
                <Text>{t('customise.step.change.body')}</Text>
                <Limits />
                <Prompts />
              </Stack>
            ),
          },
          {
            id: 'check',
            title: t('customise.step.check.title'),
            children: (
              <Stack gap={3}>
                <Text>{t('customise.step.check.body')}</Text>
                <Prompts ids={STEP_PROMPTS.check} />
              </Stack>
            ),
          },
        ]}
      />
    </Stack>
  );
}

function CustomiseSite() {
  const [open, setOpen] = useState(false);
  return (
    <Panel raised title={t('customise.title')} data-testid="customise-site">
      <Stack gap={4}>
        <Text variant="caption">{t('customise.intro')}</Text>
        <Inline>
          <Button
            variant="secondary"
            icon={open ? 'chevron-up' : 'chevron-down'}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {t(open ? 'customise.close' : 'customise.open')}
          </Button>
        </Inline>
        {open && <Guide />}
      </Stack>
    </Panel>
  );
}

/** Réglages > Boutique > « Personnaliser mon site » (manager only). Static: works offline. */
export function CustomiseSitePanel() {
  const { session } = useServices();
  return session.user?.role === 'manager' ? <CustomiseSite /> : null;
}
