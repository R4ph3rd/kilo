import { Banner, Button, Inline, Panel, Stack, Text } from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';
import { OpeningConflicts } from '../issues/OpeningConflicts';
import { Provisional } from '../Provisional';
import { CatalogueWizard } from './CatalogueWizard';
import { SalesHistory } from './SalesHistory';
import { SalesWizard } from './SalesWizard';
import { ToComplete } from './ToComplete';

type View = 'home' | 'catalogue' | 'sales' | 'todo' | 'history';

/** « Importer depuis GeskoPro ou un autre logiciel » (manager, inside Gestion). */
export default function ImportHub() {
  const [view, setView] = useState<View>('home');
  const home = () => setView('home');
  const catalogue = () => setView('catalogue');
  const sales = () => setView('sales');
  const history = () => setView('history');
  if (view === 'catalogue') return <CatalogueWizard onClose={home} onSales={sales} />;
  if (view === 'sales')
    return <SalesWizard onClose={home} onCatalogue={catalogue} onHistory={history} />;
  if (view === 'todo' || view === 'history')
    return (
      <Stack gap={4}>
        <Inline>
          <Button variant="secondary" icon="return" onClick={home}>
            {t('import.back')}
          </Button>
        </Inline>
        {view === 'todo' ? <ToComplete /> : <SalesHistory />}
      </Stack>
    );
  return (
    <Stack gap={4}>
      <OpeningConflicts />
      <Panel title={t('import.title')}>
        <Text>{t('import.intro')}</Text>
        <Banner tone="info" title={t('import.order.title')}>
          {t('import.order.body')}
        </Banner>
        <Provisional id="m102" compact />
        <Provisional id="m1010" compact />
        <Inline gap={3}>
          <Button variant="primary" size="lg" icon="upload" onClick={catalogue}>
            {t('import.catalogue.open')}
          </Button>
          <Button variant="secondary" size="lg" icon="upload" onClick={sales}>
            {t('import.sales.open')}
          </Button>
          <Button variant="secondary" size="lg" icon="list" onClick={() => setView('todo')}>
            {t('import.todo.open')}
          </Button>
          <Button variant="secondary" size="lg" icon="chart" onClick={history}>
            {t('import.history.open')}
          </Button>
        </Inline>
      </Panel>
    </Stack>
  );
}
