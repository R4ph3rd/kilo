import { cx, type CommonProps } from '../../internal/cx';
import { Badge, type Tone } from '../Badge/Badge';
import { Button } from '../Button/Button';
import { QuantityStepper } from '../QuantityStepper/QuantityStepper';
import { TextField } from '../TextField/TextField';

export type ReceptionMatch = 'alias' | 'gtin' | 'off' | 'new';

export interface ReceptionLineProps extends CommonProps {
  product: string;
  packaging: string;
  match?: ReceptionMatch;
  packs?: number;
  lot?: string;
  dlc?: string;
  origin?: string;
  price?: string;
  prefilled?: ('lot' | 'dlc')[];
  errors?: { lot?: string; dlc?: string };
  onConfirm?: () => void;
}

const MATCH: Record<ReceptionMatch, [Tone, string]> = {
  alias: ['leaf', 'Code connu'],
  gtin: ['info', 'Nouveau fournisseur'],
  off: ['lilac', 'Open Food Facts'],
  new: ['amber', 'À créer'],
};

export function ReceptionLine({
  product,
  packaging,
  match = 'alias',
  packs = 1,
  lot,
  dlc,
  origin,
  price,
  prefilled = [],
  errors = {},
  onConfirm,
  className,
  id,
  'data-testid': testId,
}: ReceptionLineProps) {
  const tag = (k: 'lot' | 'dlc') => (prefilled.includes(k) ? 'Lu dans le code' : undefined);
  const [tone, text] = MATCH[match];
  return (
    <article className={cx('kl-card kl-recline', className)} id={id} data-testid={testId}>
      <header>
        <div>
          <b className="heading">{product}</b>
          <small className="caption">{packaging}</small>
        </div>
        <Badge tone={tone}>{text}</Badge>
      </header>
      <div className="kl-recline__grid">
        <div className="kl-field">
          <span className="kl-field__label">Colis</span>
          <QuantityStepper defaultValue={packs} min={1} label="Nombre de colis" />
        </div>
        <TextField label="N° de lot" defaultValue={lot} hint={tag('lot')} error={errors.lot} />
        <TextField
          label="DLC / DDM"
          defaultValue={dlc}
          placeholder="JJ/MM/AAAA"
          hint={tag('dlc')}
          error={errors.dlc}
        />
        <TextField label="Origine" defaultValue={origin} />
        <TextField label="Prix du colis HT" suffix="€" inputMode="decimal" defaultValue={price} />
      </div>
      <footer>
        <Button variant="pay" icon="check" onClick={onConfirm}>
          Confirmer la ligne
        </Button>
      </footer>
    </article>
  );
}
