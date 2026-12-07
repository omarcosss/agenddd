'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormDialog } from '@/components/ui/FormDialog';
import type { ConfirmationDetails } from '@/lib/booking/confirmation';
import {
  canvasBlob,
  drawConfirmation,
  loadConfirmationArtwork,
} from '@/lib/booking/confirmation-image';

export function ConfirmationShare({
  details,
  quote = false,
}: {
  details: ConfirmationDetails;
  quote?: boolean;
}) {
  const t = useTranslations('bookings.confirmation');

  const tQuotes = useTranslations('quotes');

  return (
    <FormDialog
      title={details.title}
      triggerLabel={quote ? tQuotes('exportAction') : t('share')}
      triggerIcon="share"
    >
      <ConfirmationActions
        details={details}
        downloadOnly={quote}
        fileName={quote ? tQuotes('exportFileName') : t('fileName')}
      />
    </FormDialog>
  );
}

function ConfirmationActions({
  details,
  fileName,
  downloadOnly,
}: {
  details: ConfirmationDetails;
  fileName: string;
  downloadOnly: boolean;
}) {
  const t = useTranslations('bookings.confirmation');
  const [image, setImage] = useState<{
    file: File;
    canShare: boolean;
  }>();
  const [pending, setPending] = useState<'pdf' | 'share'>();
  const [imageFailed, setImageFailed] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    async function prepare() {
      try {
        const artwork = await loadConfirmationArtwork(details);
        const blob = await canvasBlob(drawConfirmation(details, artwork));
        const file = new File([blob], fileName + '.png', {
          type: 'image/png',
        });
        const canShare =
          !downloadOnly && (navigator.canShare?.({ files: [file] }) ?? false);
        if (active) {
          setImage({ file, canShare });
        }
      } catch {
        if (active) {
          setImageFailed(true);
        }
      }
    }
    void prepare();
    return () => {
      active = false;
    };
  }, [details, downloadOnly, fileName]);

  async function shareImage() {
    if (!image) {
      return;
    }
    setError(false);
    setPending('share');
    try {
      if (image.canShare) {
        try {
          await navigator.share({ files: [image.file] });
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') {
            return;
          }
        }
      }
      download(image.file, image.file.name);
    } catch {
      setError(true);
    } finally {
      setPending(undefined);
    }
  }

  async function downloadPdf() {
    setError(false);
    setPending('pdf');
    try {
      const { createConfirmationPdf } =
        await import('@/lib/booking/confirmation-pdf');
      const bytes = await createConfirmationPdf(details);
      download(
        new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
        fileName + '.pdf',
      );
    } catch {
      setError(true);
    } finally {
      setPending(undefined);
    }
  }

  return (
    <>
      <div className="grid gap-2">
        <Button
          variant="secondary"
          iconStart="document"
          isDisabled={pending === 'share'}
          isPending={pending === 'pdf'}
          onPress={downloadPdf}
        >
          {t('pdf')}
        </Button>
        <Button
          iconStart="photo"
          isDisabled={!image || pending === 'pdf'}
          isPending={pending === 'share'}
          onPress={shareImage}
        >
          {t(image?.canShare ? 'shareImage' : 'downloadImage')}
        </Button>
      </div>
      {!image && !imageFailed ? (
        <p role="status" className="text-label text-ink-muted">
          {t('preparing')}
        </p>
      ) : null}
      {error || imageFailed ? (
        <p role="alert" className="text-label text-danger">
          {t(error ? 'failed' : 'prepareFailed')}
        </p>
      ) : null}
    </>
  );
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
