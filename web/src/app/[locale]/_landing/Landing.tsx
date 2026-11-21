import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import {
  ServicePrice,
  ServiceTime,
} from '@/app/[locale]/t/[tenantSlug]/services/ServiceSummary';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { cx } from '@/components/ui/cx';
import { Icon, type IconName } from '@/components/ui/Icon';
import { cardStyles } from '@/components/ui/styles';
import { exampleService } from './examples';
import { HeroPreview } from './HeroPreview';

const MODES = [
  { key: 'slot', icon: 'clock' },
  { key: 'order', icon: 'shopping-bag' },
] as const satisfies readonly { key: string; icon: IconName }[];

const STEPS = ['setup', 'receive', 'manage'] as const;

const FEATURES = [
  { key: 'dashboard', icon: 'squares' },
  { key: 'team', icon: 'users' },
  { key: 'hours', icon: 'calendar-days' },
  { key: 'quotes', icon: 'document' },
  { key: 'notifications', icon: 'bell' },
  { key: 'bookingPage', icon: 'link' },
] as const satisfies readonly { key: string; icon: IconName }[];

/** A landing section: a `<section>` labelled by its serif `<h2>`. */
function LandingSection({
  id,
  title,
  lead,
  children,
}: {
  id: string;
  title: string;
  lead?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="flex scroll-mt-20 flex-col gap-8 max-sm:gap-6"
    >
      <div className="flex max-w-[60ch] flex-col gap-3">
        <h2
          id={`${id}-title`}
          className="font-serif text-display-md max-sm:text-display-sm"
        >
          {title}
        </h2>
        {lead ? <p className="text-body-lg text-ink-muted">{lead}</p> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * The signed-out home: what agenddd is and who it is for. Owners of
 * service businesses are the audience; clients get one way out, to the
 * link of the business they book with.
 */
export async function Landing() {
  const t = await getTranslations('landing');
  const locale = await getLocale();

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-24 max-md:gap-16">
      <section
        aria-labelledby="hero-title"
        className="grid grid-cols-1 items-center gap-12 pt-10 max-md:gap-10 max-md:pt-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)]"
      >
        <div className="flex flex-col items-start gap-6">
          {/* oxlint-disable-next-line nextjs/no-img-element */}
          <img
            src="/brand/agenddd-icon.svg"
            alt=""
            width={56}
            height={56}
            className="size-14"
          />
          <h1
            id="hero-title"
            className="font-serif text-display-xl max-sm:text-display-lg"
          >
            {t('hero.title')}
          </h1>
          <p className="max-w-[46ch] text-body-lg text-ink-muted">
            {t('hero.lead')}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <ButtonLink href="/sign-up" size="lg" iconEnd="arrow-right">
              {t('hero.cta')}
            </ButtonLink>
            <ButtonLink href="/sign-in" variant="secondary" size="lg">
              {t('hero.signIn')}
            </ButtonLink>
          </div>
          <p className="text-label text-ink-muted">{t('hero.clientHint')}</p>
        </div>
        <HeroPreview />
      </section>

      <LandingSection
        id="audience"
        title={t('audience.title')}
        lead={t('audience.lead')}
      >
        <div className="grid gap-4 md:grid-cols-2">
          {MODES.map(({ key, icon }) => {
            const service = exampleService(
              locale,
              key,
              t(`audience.${key}.service`),
            );
            return (
              <article
                key={key}
                className={cx(cardStyles, 'flex flex-col gap-5')}
              >
                <span
                  aria-hidden="true"
                  className="grid size-11 place-items-center rounded-full bg-brand-soft text-brand-ink"
                >
                  <Icon name={icon} />
                </span>
                <div className="flex flex-col gap-2">
                  <h3 className="text-title-lg font-semibold">
                    {t(`audience.${key}.title`)}
                  </h3>
                  <p className="text-ink-muted">{t(`audience.${key}.body`)}</p>
                </div>
                <div className="mt-auto flex flex-col gap-1 rounded-md bg-card px-4 py-3">
                  <span className="text-caption font-medium uppercase text-ink-muted">
                    {t('audience.example')}
                  </span>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="font-semibold">{service.name}</span>
                    <span className="text-label text-ink-muted">
                      <ServiceTime service={service} />
                      {' · '}
                      <span className="font-semibold text-ink tabular-nums">
                        <ServicePrice service={service} />
                      </span>
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        <p className="text-ink-muted">{t('audience.both')}</p>
      </LandingSection>

      <LandingSection id="how-it-works" title={t('steps.title')}>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li
              key={step}
              className="flex flex-col gap-3 rounded-lg bg-card p-6"
            >
              <span
                aria-hidden="true"
                className="grid size-8 place-items-center rounded-full bg-brand text-label font-semibold tabular-nums text-on-brand"
              >
                {index + 1}
              </span>
              <h3 className="text-title font-semibold">
                {t(`steps.${step}.title`)}
              </h3>
              <p className="text-ink-muted">{t(`steps.${step}.body`)}</p>
            </li>
          ))}
        </ol>
      </LandingSection>

      <LandingSection id="features" title={t('features.title')}>
        <ul className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ key, icon }) => (
            <li key={key} className="flex gap-4">
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-full bg-card text-ink"
              >
                <Icon name={icon} />
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="font-semibold">{t(`features.${key}.title`)}</h3>
                <p className="text-label text-ink-muted">
                  {t(`features.${key}.body`)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </LandingSection>

      <section
        aria-labelledby="client-title"
        className={cx(
          cardStyles,
          'flex items-center gap-5 max-sm:flex-col max-sm:items-start',
        )}
      >
        <span
          aria-hidden="true"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-card text-ink"
        >
          <Icon name="user-circle" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="client-title" className="text-title-lg font-semibold">
            {t('client.title')}
          </h2>
          <p className="max-w-[60ch] text-ink-muted">{t('client.body')}</p>
        </div>
        <ButtonLink href="/sign-in" variant="secondary">
          {t('client.cta')}
        </ButtonLink>
      </section>

      <section
        aria-labelledby="closing-title"
        className="flex flex-col items-center gap-6 rounded-xl bg-brand-soft px-6 py-16 text-center max-sm:py-12"
      >
        <h2
          id="closing-title"
          className="font-serif text-display-lg max-sm:text-display-md"
        >
          {t('closing.title')}
        </h2>
        <ButtonLink href="/sign-up" size="lg" iconEnd="arrow-right">
          {t('closing.cta')}
        </ButtonLink>
      </section>
    </div>
  );
}
