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
    <Section title={title}>
      <p>{hint}</p>
      {exceptions.length === 0 ? (
        <EmptyState>{t('noExceptions')}</EmptyState>
      ) : (
        <ul>
          {exceptions.map((exception) => (
            <li key={exception.id} data-exception-type={exception.type}>
              {t(`exceptionTypes.${exception.type}`)}:{' '}
              <TimeRange
                start={exception.startsAt}
                end={exception.endsAt}
                timeZone={timeZone}
              />
              {exception.reason ? ` (${exception.reason})` : null}
              <ActionForm
                action={removeAction(exception.id)}
                submitLabel={tCommon('remove')}
              />
            </li>
          ))}
        </ul>
      )}
      <h3>{t('addException')}</h3>
      <ActionForm action={addAction} submitLabel={tCommon('add')}>
        <SelectField
          name="type"
          label={t('exceptionType')}
          options={[
            { value: 'block', label: t('exceptionTypes.block') },
            { value: 'extra', label: t('exceptionTypes.extra') },
          ]}
        />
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
        <Field name="reason" label={t('reason')} maxLength={200} />
      </ActionForm>
    </Section>
  );
}
