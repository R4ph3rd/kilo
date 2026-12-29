import { Banner, Button, Inline, Panel, Stack, Text } from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';
import { CatalogueWizard } from './CatalogueWizard';
import { ToComplete } from './ToComplete';

type View = 'home' | 'catalogue' | 'todo';

/** « Importer depuis GeskoPro ou un autre logiciel » (manager, inside Gestion). */
export default function ImportHub() {
  const [view, setView] = useState<View>('home');
  const home = () => setView('home');
  if (view === 'catalogue') return <CatalogueWizard onClose={home} onSales={home} />;
  if (view === 'todo')
    return (
      <Stack gap={4}>
        <Inline>
          <Button variant="secondary" icon="return" onClick={home}>
            {t('import.back')}
          </Button>
        </Inline>
        <ToComplete />
      </Stack>
    );
  return (
    <Stack gap={4}>
      <Panel title={t('import.title')}>
        <Text>{t('import.intro')}</Text>
        <Banner tone="info" title={t('import.order.title')}>
          {t('import.order.body')}
        </Banner>
        <Inline gap={3}>
          <Button variant="primary" size="lg" icon="upload" onClick={() => setView('catalogue')}>
            {t('import.catalogue.open')}
          </Button>
          <Button variant="secondary" size="lg" icon="list" onClick={() => setView('todo')}>
            {t('import.todo.open')}
          </Button>
        </Inline>
      </Panel>
    </Stack>
  );
}
