import { Banner, Button, Inline, Panel, Stack, Text, TextField } from '@kilo/design-system';
import type { DuplicateCode, Kilo } from '@kilo/db';
import { useState } from 'react';
import { useKiloQuery } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage, UiError } from '../../lib/errors';
import { useWriteLock } from '../../lib/useWriteLock';
import { correctCode } from './correction';
import { packLabel } from './model';

interface Owner {
  productId: string;
  supplierProductId: string | null;
  name: string;
}

interface Entry {
  key: string;
  duplicate: DuplicateCode;
  supplierName: string;
  owners: Owner[];
}

async function readDuplicates(kilo: Kilo): Promise<Entry[]> {
  const s = await kilo.state();
  const list = await kilo.queries.duplicateCodes();
  return list.map((d) => ({
    key: `${d.kind} ${d.supplierId ?? ''} ${d.code}`,
    duplicate: d,
    supplierName: d.supplierId ? (s.suppliers.get(d.supplierId)?.name ?? '') : '',
    owners: [d.winner, ...d.others].map((o) => {
      const product = s.products.get(o.productId);
      const sp = o.supplierProductId ? s.supplierProducts.get(o.supplierProductId) : undefined;
      const name = product?.name ?? '';
      return { ...o, name: sp && product ? `${name} · ${packLabel(sp, product)}` : name };
    }),
  }));
}

/** Manager list of codes held twice (normally two devices offline), with the way to settle each. */
export function DuplicateCodes({ kilo }: { kilo: Kilo }) {
  const entries = useKiloQuery(readDuplicates);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const lock = useWriteLock();
  const busy = lock.locked.size > 0;
  if (!entries || entries.length === 0) return null;

  const run = (work: () => Promise<unknown>) =>
    lock.run('codes', async () => {
      try {
        setError(null);
        await work();
      } catch (e) {
        setError(errorMessage(e));
      }
    });

  return (
    <Panel title={t('receiving.duplicates.title', { count: entries.length })}>
      <Stack gap={4} data-testid="duplicate-codes">
        {error && <Banner tone="danger" title={error} />}
        {entries.map(({ key, duplicate: d, supplierName, owners }) => (
          <Stack gap={2} key={key}>
            <Text as="p">
              {d.kind === 'code'
                ? t('receiving.duplicates.code', { code: d.code, supplier: supplierName })
                : t('receiving.duplicates.itemCode', { code: d.code })}
            </Text>
            <small className="caption">
              {t('receiving.duplicates.current', { product: owners[0]!.name })}
            </small>
            {owners.map((o) =>
              d.kind === 'code' ? (
                <Button
                  disabled={busy}
                  key={o.supplierProductId}
                  variant="secondary"
                  block
                  onClick={() =>
                    run(() =>
                      correctCode(kilo, {
                        raw: d.code,
                        supplierId: d.supplierId!,
                        productId: o.productId,
                        supplierProductId: o.supplierProductId!,
                      }),
                    )
                  }
                >
                  {t('receiving.duplicates.assign', { product: o.name })}
                </Button>
              ) : (
                <Inline key={o.productId} gap={3} align="end">
                  <TextField
                    disabled={busy}
                    label={t('receiving.duplicates.newCode', { product: o.name })}
                    inputMode="numeric"
                    value={codes[`${key} ${o.productId}`] ?? ''}
                    onChange={(e) =>
                      setCodes((c) => ({ ...c, [`${key} ${o.productId}`]: e.target.value }))
                    }
                  />
                  <Button
                    disabled={busy}
                    variant="secondary"
                    aria-label={t('receiving.duplicates.saveFor', { product: o.name })}
                    onClick={() =>
                      run(async () => {
                        const code = (codes[`${key} ${o.productId}`] ?? '').trim();
                        if (!/^\d{1,13}$/.test(code) || code === d.code)
                          throw new UiError(t('receiving.duplicates.badCode'));
                        await kilo.assignItemCode(o.productId, code);
                      })
                    }
                  >
                    {t('receiving.duplicates.save')}
                  </Button>
                </Inline>
              ),
            )}
          </Stack>
        ))}
      </Stack>
    </Panel>
  );
}
