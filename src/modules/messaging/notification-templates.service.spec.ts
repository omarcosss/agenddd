import { InMemoryManager } from '../../../test/support/in-memory-manager.js';
import { AppError } from '../../common/errors/app-error.js';
import type { AiTextProvider } from '../ai/ai-text-provider.js';
import { AiService } from '../ai/ai.service.js';
import { Tenant } from '../tenants/tenant.entity.js';
import { NotificationTemplate } from './notification-template.entity.js';
import {
  NotificationTemplatesService,
  type MessagingSettings,
} from './notification-templates.service.js';
import { TEMPLATED_KINDS } from './template-rules.js';
import { TONE_INSTRUCTIONS } from './tone.js';

const body = (tag: string, kind: string = 'booking_confirmed') =>
  kind === 'booking_quote_sent'
    ? `${tag}: {cliente}, {servico} por {preco}, válido até {validade}.`
    : `${tag}: {cliente}, {servico} com {recurso} em {data} às {hora}.`;
/** Every kind, in both languages. */
const ALL = TEMPLATED_KINDS.length * 2;

const snapshot = (tenant: Tenant): MessagingSettings => ({
  id: tenant.id,
  toneOfVoice: tenant.toneOfVoice,
  businessDescription: tenant.businessDescription,
  customMessagesEnabled: tenant.customMessagesEnabled,
});

/** A model that answers with valid templates tagged with the tone it was asked for. */
function answering(overrides: Record<string, string> = {}) {
  return vi.fn<AiTextProvider['generateJson']>(({ system }) => {
    const tone = Object.entries(TONE_INSTRUCTIONS).find(([, instruction]) =>
      system.includes(instruction),
    )![0];
    return Promise.resolve(
      JSON.stringify({
        ...Object.fromEntries(
          TEMPLATED_KINDS.map((kind) => [kind, body(tone, kind)]),
        ),
        ...overrides,
      }),
    );
  });
}

function setup(generateJson: AiTextProvider['generateJson'] | null) {
  const manager = new InMemoryManager();
  const tenant = manager.seed(Tenant, {
    id: 'tenant-1',
    toneOfVoice: 'neutro',
    businessDescription: null,
    customMessagesEnabled: true,
  });
  const service = new NotificationTemplatesService(
    manager.asDataSource(),
    new AiService(generateJson ? { name: 'mock', generateJson } : null),
  );
  const templates = () => manager.rows(NotificationTemplate);
  /** Saves new settings the way `TenantsService.update()` does. */
  const change = async (patch: Partial<Tenant>) => {
    const before = snapshot(tenant);
    Object.assign(tenant, patch);
    await service.syncAfterSettingsChange(before, tenant);
  };
  return { manager, tenant, service, templates, change };
}

describe('NotificationTemplatesService', () => {
  it('generates one template per kind and language, with the provider mocked', async () => {
    const generateJson = answering();
    const { service, tenant, templates } = setup(generateJson);

    expect(await service.generate(tenant)).toBe(ALL);
    expect(generateJson).toHaveBeenCalledTimes(2);
    expect(templates()).toHaveLength(ALL);
    expect(
      templates().every(
        (template) =>
          template.source === 'ai' &&
          template.tenantId === 'tenant-1' &&
          template.generatedAt instanceof Date,
      ),
    ).toBe(true);
    const listed = await service.list(tenant.id);
    expect(listed).toHaveLength(ALL);
    expect(listed.every((template) => template.source === 'ai')).toBe(true);
  });

  it('changing the tone invalidates the generated templates and generates new ones', async () => {
    const generateJson = answering();
    const { service, tenant, templates, change } = setup(generateJson);
    await service.generate(tenant);
    expect(templates().every((t) => t.body.startsWith('neutro'))).toBe(true);
    const firstIds = templates().map((template) => template.id);
    generateJson.mockClear();

    await change({ toneOfVoice: 'formal' });

    expect(generateJson).toHaveBeenCalledTimes(2);
    expect(templates()).toHaveLength(ALL);
    expect(templates().every((t) => t.body.startsWith('formal'))).toBe(true);
    expect(templates().some((t) => firstIds.includes(t.id))).toBe(false);
  });

  it('a tone change with the model down leaves no stale template: defaults apply', async () => {
    const generateJson = answering();
    const { service, tenant, templates, change } = setup(generateJson);
    await service.generate(tenant);
    generateJson.mockRejectedValue(new Error('unavailable'));

    await expect(
      change({ toneOfVoice: 'descontraido_direto' }),
    ).resolves.toBeUndefined();

    expect(templates()).toHaveLength(0);
    expect(
      (await service.list(tenant.id)).every(
        (template) => template.source === 'default' && template.body === null,
      ),
    ).toBe(true);
  });

  it('saving without changing tone or description does not call the model', async () => {
    const generateJson = answering();
    const { service, tenant, change } = setup(generateJson);
    await service.generate(tenant);
    generateJson.mockClear();
    await change({});
    expect(generateJson).not.toHaveBeenCalled();
  });

  it('turning custom messages on generates; while off, a tone change only invalidates', async () => {
    const generateJson = answering();
    const { tenant, templates, change } = setup(generateJson);
    tenant.customMessagesEnabled = false;

    await change({ toneOfVoice: 'formal' });
    expect(generateJson).not.toHaveBeenCalled();

    await change({ customMessagesEnabled: true });
    expect(generateJson).toHaveBeenCalledTimes(2);
    expect(templates()).toHaveLength(ALL);
  });

  it('discards a template with a blocked term or a missing variable, keeping the others', async () => {
    const { service, tenant, templates } = setup(
      answering({
        booking_confirmed: `${body('x')} Seja bem-vindo!`,
        booking_reminder: 'Lembrete de {servico} em {data} às {hora}.',
      }),
    );
    expect(await service.generate(tenant)).toBe(ALL - 4);
    const kinds = new Set(templates().map((template) => template.kind));
    expect(kinds.has('booking_confirmed')).toBe(false);
    expect(kinds.has('booking_reminder')).toBe(false);
    expect(kinds.size).toBe(TEMPLATED_KINDS.length - 2);
  });

  it('keeps a blocked term the owner wrote in the description', async () => {
    const { service, tenant, templates } = setup(
      answering({ booking_confirmed: `${body('x')} Até logo, rapaz!` }),
    );
    tenant.businessDescription = 'Barbearia do rapaz';
    expect(await service.generate(tenant)).toBe(ALL);
    expect(templates()).toHaveLength(ALL);
  });

  it('falls back to defaults when the answer is invalid or no provider is configured', async () => {
    const invalid = setup(() => Promise.resolve('{"booking_confirmed": 1}'));
    expect(await invalid.service.generate(invalid.tenant)).toBe(0);
    expect(invalid.templates()).toHaveLength(0);

    const disabled = setup(null);
    expect(await disabled.service.generate(disabled.tenant)).toBe(0);
    expect(disabled.templates()).toHaveLength(0);
  });

  it('keeps hand-written templates through regeneration and tone changes', async () => {
    const { service, tenant, templates, change } = setup(answering());
    await service.generate(tenant);
    await service.saveManual(
      tenant.id,
      'booking_confirmed',
      'pt-BR',
      body('meu'),
    );

    await service.regenerate(tenant);
    await change({ toneOfVoice: 'formal' });

    const manual = templates().filter(
      (template) => template.source === 'manual',
    );
    expect(manual).toHaveLength(1);
    expect(manual[0]).toMatchObject({
      kind: 'booking_confirmed',
      locale: 'pt-BR',
      body: body('meu'),
      generatedAt: null,
    });
    expect(templates()).toHaveLength(ALL);
  });

  it('refuses a hand-written template that lacks a variable', async () => {
    const { service, tenant } = setup(answering());
    const error = await service
      .saveManual(tenant.id, 'booking_confirmed', 'en', 'Hello {cliente}')
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe('template.missingVariables');
  });

  it('resets one kind and language to the default', async () => {
    const { service, tenant } = setup(answering());
    await service.generate(tenant);
    await service.reset(tenant.id, 'booking_reminder', 'en');
    const listed = await service.list(tenant.id);
    expect(
      listed.find((t) => t.kind === 'booking_reminder' && t.locale === 'en')
        ?.source,
    ).toBe('default');
    expect(listed.filter((t) => t.source === 'ai')).toHaveLength(ALL - 1);
  });

  it('drops an answer that arrives after the settings changed again', async () => {
    const { manager, service, tenant, templates } = setup(answering());
    const stale = snapshot(tenant);
    manager.rows(Tenant)[0]!.toneOfVoice = 'formal';
    expect(await service.generate(stale)).toBe(0);
    expect(templates()).toHaveLength(0);
  });

  it('never puts another tenant in the prompt or in what it stores', async () => {
    const generateJson = answering();
    const { manager, service, tenant, templates } = setup(generateJson);
    manager.seed(Tenant, {
      id: 'tenant-2',
      toneOfVoice: 'formal',
      businessDescription: 'Clínica Outra',
      customMessagesEnabled: true,
    });
    await service.generate(tenant);
    for (const [request] of generateJson.mock.calls) {
      expect(request.system + request.prompt).not.toContain('Clínica Outra');
    }
    expect(templates().every((t) => t.tenantId === 'tenant-1')).toBe(true);
  });
});
