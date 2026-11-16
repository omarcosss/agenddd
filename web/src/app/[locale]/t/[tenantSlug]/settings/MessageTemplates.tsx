import { getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { TextAreaField } from '@/components/form/Field';
import { Section } from '@/components/layout/Section';
import { api, type TemplateKind, type TenantWithRoleResponse } from '@/lib/api';
import { orNotFound } from '@/lib/api/loaders';
import {
  regenerateTemplatesAction,
  resetTemplateAction,
  saveTemplateAction,
} from '../actions';

/**
 * The placeholders each kind must contain, and those it may use. Mirrors
 * `KIND_VARIABLES` in the API, which checks them; the web app can only
 * import types from there.
 */
const VARIABLES: Record<TemplateKind, { required: string; optional: string }> =
  {
    booking_confirmed: {
      required: '{cliente}, {servico}, {data}, {hora}',
      optional: '{recurso}, {preco}',
    },
    booking_rescheduled: {
      required: '{cliente}, {servico}, {data}, {hora}',
      optional: '{recurso}',
    },
    booking_cancelled: {
      required: '{cliente}, {servico}, {data}, {hora}',
      optional: '{recurso}',
    },
    booking_reminder: {
      required: '{cliente}, {servico}, {data}, {hora}',
      optional: '{recurso}',
    },
    booking_quote_requested: {
      required: '{cliente}, {servico}, {data}',
      optional: '{hora}, {recurso}',
    },
    booking_quote_sent: {
      required: '{cliente}, {servico}, {preco}, {validade}',
      optional: '{data}, {hora}, {recurso}',
    },
    booking_quote_declined: {
      required: '{cliente}, {servico}',
      optional: '{data}, {hora}, {recurso}',
    },
    booking_quote_expired: {
      required: '{cliente}, {servico}',
      optional: '{data}, {hora}, {recurso}',
    },
  };

/** The owner's view of the messages sent to clients: read, edit, reset and regenerate. */
export async function MessageTemplates({
  tenant,
}: {
  tenant: TenantWithRoleResponse;
}) {
  const t = await getTranslations('templates');
  const tCommon = await getTranslations('common');
  const templates = await orNotFound(api.templates.list(tenant.slug));

  return (
    <Section title={t('title')}>
      <p>{t('intro')}</p>
      {tenant.customMessagesEnabled ? null : (
        <p data-templates-disabled>{t('disabled')}</p>
      )}
      <p>{t('regenerateHint')}</p>
      <ActionForm
        action={regenerateTemplatesAction.bind(null, tenant.slug)}
        submitLabel={t('regenerate')}
      />
      {templates.map((template) => {
        const bound = [tenant.slug, template.kind, template.locale] as const;
        // Eight forms look alike: each is named after its kind and language.
        const heading = t('heading', {
          kind: t(`kinds.${template.kind}`),
          language: tCommon(`languages.${template.locale}`),
        });
        return (
          <article
            key={`${template.kind}-${template.locale}`}
            data-template-source={template.source}
          >
            <h3>{heading}</h3>
            <p>{t(`sources.${template.source}`)}</p>
            <ActionForm
              action={saveTemplateAction.bind(null, ...bound)}
              submitLabel={tCommon('save')}
              aria-label={heading}
            >
              <TextAreaField
                name="body"
                label={t('body')}
                hint={t('bodyHint', VARIABLES[template.kind])}
                defaultValue={template.body ?? ''}
                maxLength={600}
                rows={4}
                required
              />
            </ActionForm>
            {template.source === 'default' ? null : (
              <ActionForm
                action={resetTemplateAction.bind(null, ...bound)}
                submitLabel={t('useDefault')}
                aria-label={`${t('useDefault')}: ${heading}`}
              />
            )}
          </article>
        );
      })}
    </Section>
  );
}
