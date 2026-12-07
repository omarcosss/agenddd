'use client';

import { useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Form, Meter } from 'react-aria-components';
import { SelectField, type Option } from '@/components/form/Field';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useRouter } from '@/i18n/navigation';

export function AvailabilityFilter({
  serviceId,
  options,
}: {
  serviceId: string;
  options: Option[];
}) {
  const t = useTranslations('dashboard');

  return (
    <Form
      action="#availability"
      method="get"
      className="flex flex-wrap items-end gap-3"
    >
      <SelectField
        name="service"
        label={t('service')}
        defaultValue={serviceId}
        options={options}
        className="w-full max-w-xs"
      />
      <Button type="submit" variant="secondary">
        {t('showSlots')}
      </Button>
    </Form>
  );
}

export function SummaryRetry() {
  const t = useTranslations('dashboard');
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="secondary"
      iconStart="refresh"
      isPending={pending}
      onPress={() => startTransition(() => router.refresh())}
    >
      {t('retry')}
    </Button>
  );
}

export function CapacityMeter({
  label,
  value,
  maxValue,
  display,
  fullLabel,
}: {
  label: string;
  value: number;
  maxValue: number;
  display: string;
  fullLabel: string;
}) {
  const full = value >= maxValue;

  return (
    <div className="flex flex-col items-start gap-1">
      <Meter
        aria-label={label}
        value={Math.min(value, maxValue)}
        maxValue={maxValue}
        valueLabel={display}
        className="grid w-full min-w-0 items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1fr)_minmax(6ch,auto)]"
      >
        {({ percentage }) => (
          <>
            <div className="h-2 min-w-0 overflow-hidden rounded-full bg-surface-sunken max-sm:row-start-2">
              <div
                className="h-full rounded-full bg-brand"
                style={{ width: `${percentage}%` }}
              />
            </div>
            <span
              aria-hidden="true"
              className="shrink-0 font-medium tabular-nums"
            >
              {display}
            </span>
          </>
        )}
      </Meter>
      {full ? <Badge tone="brand">{fullLabel}</Badge> : null}
    </div>
  );
}
