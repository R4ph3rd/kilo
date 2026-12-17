import {
  ActionFeedback,
  Banner,
  Button,
  Inline,
  ProductImage,
  Stack,
  TextField,
  type StoreCategory,
} from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';
import { resizeImage, uploadImage, type UploadFailure } from './imageUpload';

export const ACCEPTED_IMAGES = 'image/jpeg,image/png,image/webp';

/**
 * Photo of a product, banner or offer: pick a file, it is resized in the browser (1200 px, JPEG),
 * uploaded to the server (manager only, needs the network) and its id handed to the form.
 * « Retirer la photo » only clears the reference: nothing is deleted.
 */
export function ImagePicker({
  label,
  alt,
  category = 'autre',
  imageId,
  src,
  base,
  token,
  onChange,
  ratio = 'landscape',
}: {
  label: string;
  alt: string;
  category?: StoreCategory;
  imageId: string | undefined;
  /** Public URL of the current photo, when known. */
  src: string | undefined;
  base: string | null;
  token: string;
  onChange: (imageId: string | undefined) => void;
  ratio?: 'square' | 'landscape' | 'wide';
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<UploadFailure | 'bad_file' | null>(null);
  const [done, setDone] = useState('');
  const [shown, setShown] = useState(0);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    setDone('');
    setBusy(true);
    try {
      const resized = await resizeImage(file);
      if (!resized.ok)
        return setProblem(resized.reason === 'unsupported' ? 'unsupported' : 'bad_file');
      const sent = await uploadImage({ base, token }, resized.blob);
      if (!sent.ok) return setProblem(sent.reason);
      onChange(sent.imageId);
      setDone(t('storefront.image.uploaded'));
      setShown((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap={3} data-testid="image-picker">
      <ProductImage src={src} alt={imageId ? alt : ''} category={category} ratio={ratio} />
      {problem && <Banner tone="danger" title={t(`storefront.image.err.${problem}`)} />}
      <TextField
        label={label}
        type="file"
        accept={ACCEPTED_IMAGES}
        disabled={busy}
        hint={busy ? t('storefront.image.busy') : t('storefront.image.hint')}
        data-testid="image-file"
        onChange={(e) => {
          const input = e.currentTarget;
          const file = input.files?.[0];
          void pick(file).finally(() => {
            input.value = '';
          });
        }}
      />
      <ActionFeedback message={done} triggerKey={shown} onDismiss={() => setDone('')} />
      {imageId && (
        <Inline justify="start">
          <Button
            variant="secondary"
            icon="x"
            onClick={() => {
              setProblem(null);
              onChange(undefined);
            }}
          >
            {t('storefront.image.remove')}
          </Button>
        </Inline>
      )}
    </Stack>
  );
}
