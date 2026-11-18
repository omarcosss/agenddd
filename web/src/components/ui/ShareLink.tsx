'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from './Button';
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

/** Only touch devices get the share sheet; on a desktop, copying is what people expect. */
const shareSheetAvailable = () =>
  typeof navigator.share === 'function' &&
  window.matchMedia('(pointer: coarse)').matches;

/**
 * The address of a public page with one button to pass it on: the system
 * share sheet where there is one (phones), the clipboard everywhere else.
 */
export function ShareLink({
  url,
  title,
  surface = 'card',
  compact,
}: ShareLinkProps) {
  const t = useTranslations('publicPage.share');
  const [copied, setCopied] = useState(false);
  const canShare = useSyncExternalStore(
    noSubscription,
    shareSheetAvailable,
    () => false,
  );

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function share() {
    if (canShare) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        // Closing the sheet is not a failure; anything else falls back to copying.
        if ((error as Error).name === 'AbortError') {
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt(t('copyPrompt'), url);
    }
  }

  const button = (
    <Button
      variant="secondary"
      size={compact ? 'md' : 'sm'}
      iconStart={copied ? 'check' : canShare ? 'share' : 'link'}
      onPress={share}
    >
      {copied ? t('copied') : canShare ? t('share') : t('copy')}
    </Button>
  );
  const status = (
    <span className="sr-only" role="status" aria-live="polite">
      {copied ? t('copied') : ''}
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
          {url.replace(/^https?:\/\//, '')}
        </a>
      </div>
      {button}
      {status}
    </div>
  );
}
