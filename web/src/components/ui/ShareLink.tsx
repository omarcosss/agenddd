'use client';

import { useTranslations } from 'next-intl';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  Dialog,
  Heading,
  Menu,
  MenuItem,
  MenuTrigger,
  Modal,
  ModalOverlay,
  Popover,
} from 'react-aria-components';
import { Button, IconButton } from './Button';
import { cx } from './cx';
import { Icon } from './Icon';

interface ShareLinkProps {
  url: string;
  /** What is shared, for the system share sheet. */
  title: string;
  /** `page` on a gray card, `card` (the default) on the white page. */
  surface?: 'card' | 'page';
  /** Only the button, to sit beside other actions. */
  compact?: boolean;
}

const noSubscription = () => () => {};

/** Only touch devices are offered the share sheet; a desktop gets copying and the QR code. */
const shareSheetAvailable = () =>
  typeof navigator.share === 'function' &&
  window.matchMedia('(pointer: coarse)').matches;

const itemStyles =
  'flex cursor-pointer items-center gap-3 rounded-sm px-3 py-2.5 text-body text-ink outline-none hover:bg-card focused:bg-card';

/** An address without its protocol, as people read it. */
const readable = (url: string) => url.replace(/^https?:\/\//, '');

/**
 * The address of a public page with a "Share" menu holding every way to pass
 * it on: copying it, showing or copying its QR code and, on phones, the system
 * share sheet.
 */
export function ShareLink({
  url,
  title,
  surface = 'card',
  compact,
}: ShareLinkProps) {
  const t = useTranslations('publicPage.share');
  const tCommon = useTranslations('common');
  const [qrOpen, setQrOpen] = useState(false);
  /** What the button reports for a moment after a copy. */
  const [result, setResult] = useState<
    'copied' | 'qrCopied' | 'qrFailed' | null
  >(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const canShare = useSyncExternalStore(
    noSubscription,
    shareSheetAvailable,
    () => false,
  );

  useEffect(() => {
    if (!result) {
      return;
    }
    const timer = setTimeout(() => setResult(null), 2500);
    return () => clearTimeout(timer);
  }, [result]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setResult('copied');
    } catch {
      window.prompt(t('copyPrompt'), url);
    }
  }

  async function copyQr() {
    try {
      // The blob goes in as a promise: Safari only allows a write that starts
      // right away, inside the user's gesture.
      const png = new Promise<Blob>((resolve, reject) => {
        const toPng = (blob: Blob | null) =>
          blob ? resolve(blob) : reject(new Error('No image'));
        canvas.current?.toBlob(toPng, 'image/png');
      });
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': png }),
      ]);
      setResult('qrCopied');
    } catch {
      setResult('qrFailed');
    }
  }

  async function shareSheet() {
    try {
      await navigator.share({ title, url });
    } catch (error) {
      // Closing the sheet is not a failure; anything else falls back to copying.
      if ((error as Error).name !== 'AbortError') {
        await copy();
      }
    }
  }

  const button = (
    <>
      <MenuTrigger>
        <Button
          variant="secondary"
          size={compact ? 'md' : 'sm'}
          iconStart={
            result === 'qrFailed' ? 'alert' : result ? 'check' : 'share'
          }
          iconEnd="chevron-down"
        >
          {result ? t(result) : t('share')}
        </Button>
        <Popover
          offset={6}
          placement="bottom end"
          className="w-72 max-w-[calc(100vw-2rem)] overflow-auto rounded-md bg-page p-1 shadow-lg ring-1 ring-line outline-none entering:animate-[ag-fade_120ms_ease-out]"
        >
          <Menu aria-label={t('share')} className="outline-none">
            <MenuItem
              textValue={t('copy')}
              className={itemStyles}
              onAction={copy}
            >
              <Icon name="link" />
              <span className="flex min-w-0 flex-col">
                <span>{t('copy')}</span>
                <span className="text-label break-all text-ink-muted">
                  {readable(url)}
                </span>
              </span>
            </MenuItem>
            <MenuItem
              textValue={t('qr')}
              className={itemStyles}
              onAction={() => setQrOpen(true)}
            >
              <Icon name="qr-code" />
              {t('qr')}
            </MenuItem>
            <MenuItem
              textValue={t('copyQr')}
              className={itemStyles}
              onAction={copyQr}
            >
              <Icon name="photo" />
              {t('copyQr')}
            </MenuItem>
            {canShare ? (
              <MenuItem
                textValue={t('more')}
                className={itemStyles}
                onAction={shareSheet}
              >
                <Icon name="share" />
                {t('more')}
              </MenuItem>
            ) : null}
          </Menu>
        </Popover>
      </MenuTrigger>
      {/* Drawn out of sight, to be copied as a PNG. */}
      <QRCodeCanvas
        ref={canvas}
        value={url}
        size={1024}
        marginSize={4}
        level="M"
        className="hidden!"
        aria-hidden
      />
      <ModalOverlay
        isDismissable
        isOpen={qrOpen}
        onOpenChange={setQrOpen}
        className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-overlay p-4 entering:animate-[ag-fade_150ms_ease-out] exiting:animate-[ag-fade_100ms_ease-in_reverse]"
      >
        <Modal className="my-auto w-full max-w-120 rounded-xl bg-page p-8 shadow-lg outline-none max-sm:p-6 entering:animate-[ag-rise_200ms_ease-out]">
          <Dialog className="flex flex-col gap-6 outline-none">
            <div className="flex items-center justify-between gap-4">
              <Heading slot="title" className="font-serif text-display-sm">
                {t('qrTitle')}
              </Heading>
              <IconButton
                icon="x"
                label={tCommon('close')}
                variant="ghost"
                size="sm"
                onPress={() => setQrOpen(false)}
              />
            </div>
            <p className="text-ink-muted">{t('qrHint')}</p>
            {/* Always dark on white, with a margin, so cameras can read it in dark mode too. */}
            <QRCodeSVG
              value={url}
              title={t('qrAlt', { name: title })}
              size={512}
              marginSize={4}
              level="M"
              className="mx-auto aspect-square h-auto w-full max-w-96 rounded-lg border border-line"
            />
            <p className="text-center text-label break-all text-ink-muted">
              {readable(url)}
            </p>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  );
  const status = (
    <span className="sr-only" role="status" aria-live="polite">
      {result ? t(result) : ''}
    </span>
  );

  if (compact) {
    return (
      <>
        {button}
        {status}
      </>
    );
  }

  return (
    <div
      className={cx(
        'flex flex-wrap items-center gap-3 rounded-lg p-4 max-sm:flex-col max-sm:items-stretch',
        surface === 'card' ? 'bg-card' : 'bg-page',
      )}
      data-share-link
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-brand-soft text-brand-ink max-sm:hidden">
        <Icon name="globe" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-label font-semibold">{t('title')}</span>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="truncate text-label text-ink-muted"
        >
          {readable(url)}
        </a>
      </div>
      {button}
      {status}
    </div>
  );
}
