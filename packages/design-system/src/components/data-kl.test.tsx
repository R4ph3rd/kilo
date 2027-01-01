// The Figma generator identifies these components by their `data-kl` root attribute: their classes
// are shared with other components.
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import {
  Banner,
  CheckoutContact,
  DateTimeField,
  DayClose,
  LotTrace,
  PriceBreakdown,
  Select,
  TextArea,
  TextField,
} from '../index';

const noop = () => {};
const cases: [string, ReactElement][] = [
  ['Banner', <Banner key="b" title="Titre" />],
  [
    'CheckoutContact',
    <CheckoutContact key="c" values={{ name: '', phone: '', email: '' }} onChange={noop} />,
  ],
  ['TextField', <TextField key="t" label="Nom" />],
  ['TextField', <DateTimeField key="d" label="Date" value="" onChange={noop} />],
  ['TextArea', <TextArea key="a" label="Note" />],
  ['Select', <Select key="s" label="TVA" options={['5,5 %']} />],
  [
    'DayClose',
    <DayClose key="y" date="15/06/2026" sales={0} lines={[]} expected={0} counted={0} />,
  ],
  [
    'LotTrace',
    <LotTrace key="l" lot="L1" product="Noix" supplier="Sud" received="15/06" events={[]} />,
  ],
  [
    'PriceBreakdown',
    <PriceBreakdown key="p" rows={[]} rounded={2_000_000} realMargin="30 %" targetMargin="30 %" />,
  ],
];

describe('data-kl', () => {
  it.each(cases)('marks the root of %s', (name, element) => {
    const { container } = render(element);
    expect(container.firstElementChild).toHaveAttribute('data-kl', name);
  });
});
