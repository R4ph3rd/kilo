import {
  ActionFeedback,
  Button,
  Inline,
  ProductImage,
  Stack,
  FileField,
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
  generatedSrc,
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
  /** AI image shown while there is no personal photo (labelled, decision 3). */
  generatedSrc?: string | undefined;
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
      {!imageId && generatedSrc ? (
        <ProductImage src={generatedSrc} alt={alt} category={category} ratio={ratio} generated />
      ) : (
        <ProductImage src={src} alt={imageId ? alt : ''} category={category} ratio={ratio} />
      )}
      <FileField
        label={label}
        accept={ACCEPTED_IMAGES}
        busy={busy}
        hint={t('storefront.image.hint')}
        error={problem ? t(`storefront.image.err.${problem}`) : undefined}
        buttonLabel={t('storefront.image.pick')}
        busyLabel={t('storefront.image.busy')}
        dropLabel={t('storefront.image.drop')}
        data-testid="image-file"
        onFiles={(files) => void pick(files[0])}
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
