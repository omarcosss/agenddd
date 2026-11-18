import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { Field, SelectField } from '@/components/form/Field';
import { Section } from '@/components/layout/Section';
import { TimeRange } from '@/components/TimeRange';
import type { ExceptionResponse } from '@/lib/api';
import type { FormAction } from '@/lib/form-state';

interface ExceptionsSectionProps {
  title: string;
  /** What blocks and extra hours mean here. */
  hint: string;
  exceptions: ExceptionResponse[];
  timeZone: string;
  /** The remove action of one exception. */
  removeAction: (exceptionId: string) => FormAction;
  addAction: FormAction;
}

/** Upcoming exceptions, each removable, and the form that adds one. */
export async function ExceptionsSection({
  title,
  hint,
  exceptions,
  timeZone,
  removeAction,
  addAction,
}: ExceptionsSectionProps) {
  const t = await getTranslations('schedule');
  const tCommon = await getTranslations('common');
  return (
    <Section title={title} description={hint}>
      {exceptions.length === 0 ? (
        <EmptyState icon="calendar" compact>
          {t('noExceptions')}
        </EmptyState>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {exceptions.map((exception) => (
            <li
              key={exception.id}
              className="flex min-w-0 items-center gap-4 py-4 first:pt-0 last:pb-0 max-sm:flex-wrap"
              data-exception-type={exception.type}
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium tabular-nums">
                  <TimeRange
                    start={exception.startsAt}
                    end={exception.endsAt}
                    timeZone={timeZone}
                  />
                </p>
                <p className="flex flex-wrap gap-x-3 text-label text-ink-muted">
                  <span>{t(`exceptionTypes.${exception.type}`)}</span>
                  {exception.reason ? <span>{exception.reason}</span> : null}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2 max-sm:w-full">
                <ActionForm
                  action={removeAction(exception.id)}
                  submitLabel={tCommon('remove')}
                  submitVariant="danger"
                  submitIcon="trash"
                  iconOnly
                  confirm={{
                    title: t('removeConfirm'),
                    body: tCommon('cannotUndo'),
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <hr className="border-0 border-t border-line" />
      <h3 className="text-title font-semibold">{t('addException')}</h3>
      <ActionForm
        action={addAction}
        submitLabel={tCommon('add')}
        submitVariant="secondary"
        submitIcon="plus"
        columns={2}
      >
        <SelectField
          name="type"
          label={t('exceptionType')}
          options={[
            { value: 'block', label: t('exceptionTypes.block') },
            { value: 'extra', label: t('exceptionTypes.extra') },
          ]}
        />
        <Field name="reason" label={t('reason')} maxLength={200} />
        <Field
          name="startsAt"
          type="datetime-local"
          label={t('startsAt')}
          required
        />
        <Field
          name="endsAt"
          type="datetime-local"
          label={t('endsAt')}
          required
        />
      </ActionForm>
    </Section>
  );
}
