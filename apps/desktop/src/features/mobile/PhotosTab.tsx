import {
  ActionFeedback,
  Banner,
  Button,
  FileField,
  Inline,
  ProductImage,
  SearchField,
  Stack,
  type StoreCategory,
} from '@kilo/design-system';
import { useRef, useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { useScanner } from '../../lib/useScanner';
import { ACCEPTED_IMAGES } from '../storefront/ImagePicker';
import { resizeImage, uploadImage, type UploadFailure } from '../storefront/imageUpload';
import { imageUrl, serverBase } from '../storefront/serverLinks';
import { CameraScanner } from './CameraScanner';
import { productOfCode, readMobileCatalogue, searchProducts } from './model';

type Problem = UploadFailure | 'bad_file' | 'save' | null;

/**
 * Photos produits: choose a product (search, or scan its barcode), take a photo, check it, send it.
 * The picked (resized) photo stays in memory until it is sent, so a failure loses nothing.
 */
export function PhotosTab() {
  const { kilo, syncSettings } = useServices();
  const cat = useKiloQuery(readMobileCatalogue);
  const [text, setText] = useState('');
  const [productId, setProductId] = useState<string | null>(null);
  const [unknown, setUnknown] = useState(false);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string | null } | null>(null);
  const [problem, setProblem] = useState<Problem>(null);
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [shown, setShown] = useState(0);
  // Once uploaded, the image id is kept: a retry after a failed save never uploads twice.
  const uploaded = useRef<string | null>(null);

  const base = serverBase(syncSettings);
  const current = useKiloQuery(
    async (k) => (productId ? k.queries.productPhoto(productId) : undefined),
    [productId],
  );
  const product = cat?.products.find((p) => p.id === productId);

  const choose = (id: string) => {
    revoke(photo);
    setProductId(id);
    setPhoto(null);
    setProblem(null);
    setUnknown(false);
    setDone('');
    uploaded.current = null;
  };
  const onCode = (raw: string) => {
    const id = cat ? productOfCode(cat, raw) : null;
    if (id) choose(id);
    else setUnknown(true);
  };
  useScanner(onCode, true);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    setDone('');
    setBusy(true);
    try {
      const resized = await resizeImage(file);
      if (!resized.ok)
        return setProblem(resized.reason === 'unsupported' ? 'unsupported' : 'bad_file');
      revoke(photo);
      uploaded.current = null;
      setPhoto({ blob: resized.blob, url: previewUrl(resized.blob) });
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    if (!kilo || !productId || !photo) return;
    setProblem(null);
    setBusy(true);
    try {
      if (uploaded.current === null) {
        const sent = await uploadImage({ base, token: syncSettings.token }, photo.blob);
        if (!sent.ok) return setProblem(sent.reason);
        uploaded.current = sent.imageId;
      }
      try {
        await kilo.setProductPhoto({ productId, imageId: uploaded.current });
      } catch (e) {
        setDetail(errorMessage(e));
        return setProblem('save');
      }
      revoke(photo);
      setPhoto(null);
      uploaded.current = null;
      setDone(t('mobile.photos.sent', { name: product?.name ?? '' }));
      setShown((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  const hits = cat ? searchProducts(cat, text) : [];
  const category = (product?.category ?? 'autre') as StoreCategory;
  const shownSrc = photo?.url ?? imageUrl(base, current);

  return (
    <Stack gap={4} data-testid="mobile-photos">
      <CameraScanner onCode={onCode} idleHint={t('mobile.photos.scanHint')} />
      {unknown && <Banner tone="warning" title={t('mobile.photos.unknown')} />}
      <SearchField
        fullWidth
        placeholder={t('mobile.photos.search')}
        aria-label={t('mobile.photos.search')}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {hits.length > 0 && (
        <Stack gap={2}>
          {hits.map((p) => (
            <Button
              key={p.id}
              variant={p.id === productId ? 'primary' : 'secondary'}
              size="lg"
              block
              onClick={() => choose(p.id)}
            >
              {p.name}
            </Button>
          ))}
        </Stack>
      )}
      {product && (
        <Stack gap={3} data-testid="mobile-photo-product">
          <b className="heading">{product.name}</b>
          <ProductImage
            src={shownSrc}
            alt={shownSrc ? product.name : ''}
            category={category}
            ratio="landscape"
          />
          {photo && <small className="caption">{t('mobile.photos.preview')}</small>}
          {problem && (
            <Banner
              tone="danger"
              title={t(`mobile.photos.err.${problem}`)}
              action={
                photo && problem !== 'bad_file' && problem !== 'unsupported' ? (
                  <Button variant="secondary" icon="sync" onClick={() => void send()}>
                    {t('mobile.photos.retry')}
                  </Button>
                ) : undefined
              }
            >
              {problem === 'save' ? detail : null}
            </Banner>
          )}
          <FileField
            label={t('mobile.photos.take')}
            accept={ACCEPTED_IMAGES}
            capture="environment"
            busy={busy}
            buttonLabel={t('mobile.photos.takeButton')}
            busyLabel={t('storefront.image.busy')}
            dropLabel=""
            data-testid="mobile-photo-file"
            onFiles={(files) => void pick(files[0])}
          />
          {photo && (
            <Inline justify="start">
              <Button
                variant="pay"
                size="lg"
                icon="upload"
                disabled={busy}
                onClick={() => void send()}
              >
                {t('mobile.photos.send')}
              </Button>
            </Inline>
          )}
          <ActionFeedback message={done} triggerKey={shown} onDismiss={() => setDone('')} />
        </Stack>
      )}
      {!product && done !== '' && (
        <ActionFeedback message={done} triggerKey={shown} onDismiss={() => setDone('')} />
      )}
    </Stack>
  );
}

function previewUrl(blob: Blob): string | null {
  try {
    return typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(blob)
      : null;
  } catch {
    return null;
  }
}
function revoke(photo: { url: string | null } | null): void {
  if (photo?.url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(photo.url);
}
