import { getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { TextAreaField } from '@/components/form/Field';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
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
    <div className="flex flex-col gap-5 border-t border-line pt-6">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-1">
          <h3 className="text-title font-semibold">{t('title')}</h3>
          <p className="max-w-[72ch] text-label text-ink-muted">{t('intro')}</p>
        </div>
        <ActionForm
          action={regenerateTemplatesAction.bind(null, tenant.slug)}
          submitLabel={t('regenerate')}
          submitVariant="secondary"
          submitIcon="sparkles"
        />
      </div>
      {tenant.customMessagesEnabled ? null : (
        <div data-templates-disabled>
          <Alert tone="warning">{t('disabled')}</Alert>
        </div>
      )}
      <p className="text-label text-ink-muted">{t('regenerateHint')}</p>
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
            className="flex flex-col gap-4 border-t border-line pt-6"
            data-template-source={template.source}
          >
            <header className="flex flex-wrap items-center gap-2">
              <h4 className="font-semibold">{heading}</h4>
              <Badge
                tone={
                  template.source === 'manual'
                    ? 'brand'
                    : template.source === 'ai'
                      ? 'info'
                      : 'neutral'
                }
              >
                {t(`sources.${template.source}`)}
              </Badge>
            </header>
            <ActionForm
              action={saveTemplateAction.bind(null, ...bound)}
              submitLabel={tCommon('save')}
              submitVariant="secondary"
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
                submitVariant="ghost"
                submitSize="sm"
                submitIcon="refresh"
                aria-label={`${t('useDefault')}: ${heading}`}
              />
            )}
          </article>
        );
      })}
    </div>
  );
}
