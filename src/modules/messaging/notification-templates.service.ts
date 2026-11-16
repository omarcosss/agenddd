import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppError } from '../../common/errors/app-error.js';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import { SUPPORTED_LOCALES, type SupportedLocale } from '../../config/env.js';
import { AiError } from '../ai/ai-text-provider.js';
import { AiService } from '../ai/ai.service.js';
import type { NotificationKind } from '../notifications/notification.entity.js';
import { Tenant } from '../tenants/tenant.entity.js';
import { NotificationTemplate } from './notification-template.entity.js';
import type { NotificationTemplateResponse } from './notification-templates.schemas.js';
import {
  buildTemplatePrompt,
  generatedTemplatesSchema,
  isAcceptableGenerated,
  TEMPLATED_KINDS,
  missingVariables,
  unexpectedVariables,
} from './template-rules.js';

/** The part of a tenant that decides what its generated messages say. */
export type MessagingSettings = Pick<
  Tenant,
  'id' | 'toneOfVoice' | 'businessDescription' | 'customMessagesEnabled'
>;

/**
 * Templates are generated when the owner saves the messaging settings or
 * asks for new ones, never while a message is being sent. Whatever goes
 * wrong with the model leaves the kind and language without a template,
 * which means the system's default text.
 */
@Injectable()
export class NotificationTemplatesService {
  private readonly logger = new Logger(NotificationTemplatesService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly aiService: AiService,
  ) {}

  /** Every kind and language, with the tenant's template where there is one. */
  async list(tenantId: string): Promise<NotificationTemplateResponse[]> {
    const stored = await this.scope(tenantId).find();
    return TEMPLATED_KINDS.flatMap((kind) =>
      SUPPORTED_LOCALES.map((locale): NotificationTemplateResponse => {
        const template = stored.find(
          (candidate) => candidate.kind === kind && candidate.locale === locale,
        );
        return {
          kind,
          locale,
          source: template?.source ?? 'default',
          body: template?.body ?? null,
          generatedAt: template?.generatedAt?.toISOString() ?? null,
        };
      }),
    );
  }

  /** The owner's own text. It is kept through tone changes and regenerations. */
  async saveManual(
    tenantId: string,
    kind: NotificationKind,
    locale: SupportedLocale,
    body: string,
  ): Promise<void> {
    const missing = missingVariables(kind, body);
    if (missing.length > 0) {
      throw AppError.unprocessable('template.missingVariables', {
        variables: missing.map((name) => `{${name}}`).join(', '),
      });
    }
    const unexpected = unexpectedVariables(kind, body);
    if (unexpected.length > 0) {
      throw AppError.unprocessable('template.unexpectedVariables', {
        variables: unexpected.map((name) => `{${name}}`).join(', '),
      });
    }
    const scope = this.scope(tenantId);
    const values = { body, source: 'manual' as const, generatedAt: null };
    if ((await scope.update({ kind, locale }, values)) === 0) {
      await scope.create({ kind, locale, ...values });
    }
  }

  /** Back to the system's default text for one kind and language. */
  async reset(
    tenantId: string,
    kind: NotificationKind,
    locale: SupportedLocale,
  ): Promise<void> {
    await this.scope(tenantId).delete({ kind, locale });
  }

  /**
   * Called after the tenant's settings were saved. A new tone or description
   * invalidates what was generated from the old one; with custom messages on,
   * new templates are generated when something changed or they were just
   * turned on.
   */
  async syncAfterSettingsChange(
    before: MessagingSettings | null,
    after: MessagingSettings,
  ): Promise<void> {
    const changed =
      before !== null &&
      (before.toneOfVoice !== after.toneOfVoice ||
        before.businessDescription !== after.businessDescription);
    if (changed) {
      await this.invalidateGenerated(after.id);
    }
    const turnedOn = !before?.customMessagesEnabled;
    if (after.customMessagesEnabled && (changed || turnedOn)) {
      await this.generate(after);
    }
  }

  /** Same as `syncAfterSettingsChange`, without making the caller wait or fail. */
  syncInBackground(after: MessagingSettings): void {
    void this.syncAfterSettingsChange(null, after).catch((error: unknown) =>
      this.logger.error(error),
    );
  }

  /** The "Regenerate" button: new generated templates; hand-written ones stay. */
  async regenerate(settings: MessagingSettings): Promise<void> {
    await this.invalidateGenerated(settings.id);
    await this.generate(settings);
  }

  private async invalidateGenerated(tenantId: string): Promise<void> {
    await this.scope(tenantId).delete({ source: 'ai' });
  }

  /**
   * Asks the model for the four messages of each language and stores those
   * that pass the deterministic checks. Resolves to how many were stored.
   */
  async generate(settings: MessagingSettings): Promise<number> {
    const results = await Promise.all(
      SUPPORTED_LOCALES.map(async (locale) => ({
        locale,
        bodies: await this.generateLocale(settings, locale),
      })),
    );

    return this.dataSource.transaction(async (manager) => {
      // Settings saved while the model was answering make this answer stale.
      const current = await manager.findOneBy(Tenant, { id: settings.id });
      if (
        !current ||
        current.toneOfVoice !== settings.toneOfVoice ||
        current.businessDescription !== settings.businessDescription
      ) {
        return 0;
      }
      const scope = tenantScope(manager, NotificationTemplate, settings.id);
      const existing = await scope.find();
      const generatedAt = new Date();
      let stored = 0;
      for (const { locale, bodies } of results) {
        for (const kind of TEMPLATED_KINDS) {
          const body = bodies?.[kind];
          const previous = existing.find(
            (template) => template.kind === kind && template.locale === locale,
          );
          if (previous?.source === 'manual') {
            continue;
          }
          if (
            body === undefined ||
            !isAcceptableGenerated(kind, body, settings.businessDescription)
          ) {
            // Rejected or missing: the system default, not an older generation.
            await scope.delete({ kind, locale, source: 'ai' });
            continue;
          }
          const values = { body, source: 'ai' as const, generatedAt };
          if ((await scope.update({ kind, locale }, values)) === 0) {
            await scope.create({ kind, locale, ...values });
          }
          stored += 1;
        }
      }
      return stored;
    });
  }

  private async generateLocale(
    settings: MessagingSettings,
    locale: SupportedLocale,
  ): Promise<Partial<Record<NotificationKind, string>> | null> {
    try {
      return await this.aiService.generateJson({
        tenantId: settings.id,
        purpose: 'notification-templates',
        ...buildTemplatePrompt({
          tone: settings.toneOfVoice,
          locale,
          description: settings.businessDescription,
        }),
        schema: generatedTemplatesSchema,
      });
    } catch (error) {
      if (error instanceof AiError) {
        return null;
      }
      throw error;
    }
  }

  private scope(tenantId: string) {
    return tenantScope(this.dataSource.manager, NotificationTemplate, tenantId);
  }
}
