import { CACHE_MANAGER, type Cache } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import { DataSource, In } from 'typeorm';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import { MINUTE_MS } from '../../common/time/zoned-time.js';
import type { SupportedLocale } from '../../config/env.js';
import { AiError } from '../ai/ai-text-provider.js';
import { AiService } from '../ai/ai.service.js';
import { Resource } from '../resources/resource.entity.js';
import { Service } from './service.entity.js';
import {
  buildTypicalDurationPrompt,
  ruleFindings,
  typicalDurationSchema,
  typicalFinding,
  type HintFinding,
  type TypicalDuration,
} from './service-hints.js';
import type {
  ServiceHintResponse,
  ServiceHintsDto,
} from './services.schemas.js';

const TYPICAL_TTL_MS = 60 * MINUTE_MS;
const TYPICAL_FAILURE_TTL_MS = 2 * MINUTE_MS;

/**
 * Hints about a service that is being typed (RF03). They are advice: saving
 * never depends on them, and when the model is unavailable the rule-based
 * ones are returned alone.
 */
@Injectable()
export class ServiceHintsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly aiService: AiService,
    private readonly i18nService: I18nService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  async hints(
    tenantId: string,
    input: ServiceHintsDto,
    locale: SupportedLocale,
  ): Promise<ServiceHintResponse[]> {
    const { manager } = this.dataSource;
    // A quote's price is only a reference, and an order has no duration.
    const draft: ServiceHintsDto = {
      ...input,
      priceCents: input.pricingType === 'quote' ? undefined : input.priceCents,
      durationMinutes:
        input.schedulingMode === 'order' ? undefined : input.durationMinutes,
    };
    const others = await tenantScope(manager, Service, tenantId).find({
      where: { pricingType: 'fixed' },
    });
    const findings = ruleFindings(
      draft,
      others
        .filter((service) => service.id !== draft.serviceId)
        .flatMap((service) =>
          service.priceCents === null ? [] : [service.priceCents],
        ),
    );

    // Only when there is something to compare, and no rule already spoke about the duration.
    if (
      draft.name &&
      draft.durationMinutes !== undefined &&
      !findings.some((finding) => finding.field === 'durationMinutes')
    ) {
      const resources =
        draft.resourceIds.length > 0
          ? await tenantScope(manager, Resource, tenantId).find({
              where: { id: In(draft.resourceIds) },
            })
          : [];
      const types = [...new Set(resources.map((resource) => resource.type))];
      const typical = await this.typicalDuration(
        tenantId,
        draft.name,
        types.sort((a, b) => a.localeCompare(b)),
        locale,
      );
      const finding = typical && typicalFinding(typical, draft.durationMinutes);
      if (finding) {
        findings.push(finding);
      }
    }
    return findings.map((finding) => this.toResponse(finding, locale));
  }

  private async typicalDuration(
    tenantId: string,
    name: string,
    resourceTypes: string[],
    locale: SupportedLocale,
  ): Promise<TypicalDuration | null> {
    const key = `service-typical:${tenantId}:${locale}:${JSON.stringify([name.toLowerCase(), resourceTypes])}`;
    const cached = await this.cache.get<{ answer: TypicalDuration | null }>(
      key,
    );
    if (cached) {
      return cached.answer;
    }
    let answer: TypicalDuration | null = null;
    try {
      answer = await this.aiService.generateJson({
        tenantId,
        purpose: 'service-hints',
        ...buildTypicalDurationPrompt({ name, resourceTypes, locale }),
        schema: typicalDurationSchema,
      });
    } catch (error) {
      if (!(error instanceof AiError)) {
        throw error;
      }
    }
    await this.cache.set(
      key,
      { answer },
      answer ? TYPICAL_TTL_MS : TYPICAL_FAILURE_TTL_MS,
    );
    return answer;
  }

  private toResponse(
    finding: HintFinding,
    locale: SupportedLocale,
  ): ServiceHintResponse {
    const message =
      finding.type === 'duration_typical'
        ? this.i18nService.t('hints.duration_typical', {
            locale,
            args: {
              label: finding.label,
              min: finding.min,
              max: finding.max,
              duration: finding.duration,
            },
          })
        : this.i18nService.t(`hints.${finding.type}`, { locale });
    return { type: finding.type, field: finding.field, message };
  }
}
