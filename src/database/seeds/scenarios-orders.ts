import type { EntityManager } from 'typeorm';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import { NotificationTemplate } from '../../modules/messaging/notification-template.entity.js';
import type { NotificationKind } from '../../modules/notifications/notification.entity.js';
import type { Service } from '../../modules/services/service.entity.js';
import {
  addCategory,
  addResource,
  addService,
  book,
  createTenant,
  destinations,
  hours,
  person,
  reminders,
  saveHours,
  trail,
  workday,
  TIME_ZONE,
  type People,
} from './seed-support.js';

/**
 * Businesses that sell products by date: a bakery, with quotes in every
 * state; a ceramics studio that sells both lessons and orders; and a
 * business just created, with nothing in it yet.
 */

async function template(
  manager: EntityManager,
  tenantId: string,
  kind: NotificationKind,
  body: string,
) {
  await tenantScope(manager, NotificationTemplate, tenantId).create({
    kind,
    locale: 'pt-BR',
    body,
    source: 'manual',
    generatedAt: null,
  });
}

/**
 * A bakery: pickup on Tuesday to Saturday, six orders a day, a fully booked
 * day, and quotes asked, sent, close to expiring, expired, declined and
 * accepted. The messages are the owner's own.
 */
export async function seedBakery(
  manager: EntityManager,
  users: People,
): Promise<void> {
  const tenant = await createTenant(
    manager,
    users,
    {
      name: 'Doceria Demo',
      slug: 'doceria',
      slotIntervalMinutes: 60,
      orderDailyCapacity: 6,
      quoteValidityDays: 7,
      toneOfVoice: 'descontraido_acolhedor',
      businessDescription:
        'Doces para festa e bolos decorados, feitos por encomenda.',
      customMessagesEnabled: true,
    },
    ['bruno', 'marina', 'rafael', 'joana', 'beatriz', 'lucas', 'helena'],
  );
  if (!tenant) {
    return;
  }
  const days = [2, 3, 4, 5, 6];
  const d = (n: number) => workday(TIME_ZONE, days, n);
  await saveHours(manager, tenant, null, hours(days, 9, 17));

  const doces = await addCategory(manager, tenant, 'Doces', 0);
  const bolos = await addCategory(manager, tenant, 'Bolos e tortas', 1);
  const order = { schedulingMode: 'order', durationMinutes: null } as const;
  const brigadeiro = await addService(manager, tenant, {
    ...order,
    name: 'Cento de brigadeiro',
    categoryId: doces.id,
    pricingType: 'fixed',
    priceCents: 15000,
    productionTimeMinutes: 48 * 60,
  });
  const brownies = await addService(manager, tenant, {
    ...order,
    name: 'Caixa de brownies',
    categoryId: doces.id,
    pricingType: 'fixed',
    priceCents: 6800,
    productionTimeMinutes: 24 * 60,
  });
  const torta = await addService(manager, tenant, {
    ...order,
    name: 'Torta de limão',
    categoryId: bolos.id,
    pricingType: 'fixed',
    priceCents: 9500,
    productionTimeMinutes: 24 * 60,
  });
  const bolo = await addService(manager, tenant, {
    ...order,
    name: 'Bolo decorado',
    categoryId: bolos.id,
    pricingType: 'quote',
    priceCents: null,
    productionTimeMinutes: 72 * 60,
  });
  const kit = await addService(manager, tenant, {
    ...order,
    name: 'Kit festa',
    pricingType: 'quote',
    priceCents: null,
    productionTimeMinutes: 96 * 60,
  });

  await reminders(manager, tenant.id, [48 * 60, 24 * 60]);
  await destinations(manager, tenant.id, [
    {
      channel: 'sms',
      address: '+5582988880001',
      label: 'Celular da confeitaria',
    },
    { channel: 'email', address: 'owner@demo.test', label: 'Confeitaria' },
    {
      channel: 'whatsapp',
      address: '+5582988880001',
      label: 'WhatsApp da loja',
    },
  ]);
  await template(
    manager,
    tenant.id,
    'booking_confirmed',
    'Oi, {cliente}! Sua encomenda de {servico} está confirmada para retirada em {data} às {hora}. Qualquer ajuste, é só chamar.',
  );
  await template(
    manager,
    tenant.id,
    'booking_quote_sent',
    'Oi, {cliente}! Seu orçamento de {servico} ficou em {preco}, válido até {validade}. Para fechar, é só aceitar pelo link.',
  );
  await template(
    manager,
    tenant.id,
    'booking_reminder',
    'Oi, {cliente}! Passando para lembrar da retirada de {servico} em {data} às {hora}.',
  );

  const who = (key: string) => person(users, key);
  const place = (
    service: Service,
    key: string,
    day: number,
    time: string,
    extra: Partial<Parameters<typeof book>[2]> = {},
  ) =>
    book(manager, tenant, { service, client: who(key), day, time, ...extra });

  // A full day: six confirmed orders and the capacity is gone.
  const full = d(5);
  const crowd: [Service, string, string][] = [
    [brigadeiro, 'bruno', '09:00'],
    [brownies, 'marina', '10:00'],
    [torta, 'rafael', '11:00'],
    [brownies, 'joana', '13:00'],
    [brigadeiro, 'beatriz', '14:00'],
    [torta, 'helena', '16:00'],
  ];
  for (const [service, key, time] of crowd) {
    await place(service, key, full, time);
  }

  // Ordinary orders, ahead and behind.
  const brigadeiroOrder = await place(brigadeiro, 'marina', d(4), '15:00', {
    clientNotes: 'Metade com granulado colorido, metade tradicional.',
  });
  await place(torta, 'beatriz', d(3), '10:00');
  await place(brownies, 'helena', d(8), '11:00', {
    internalNotes: 'Sem nozes: alergia.',
    clientNotes: 'Sem nozes, por favor.',
  });
  await place(brigadeiro, 'rafael', d(-4), '15:00');
  await place(torta, 'joana', d(-10), '12:00');
  await place(brownies, 'lucas', d(-15), '10:00', {
    status: 'cancelled',
    cancelledHoursBefore: 72,
  });

  // Quotes, one in every state.
  await place(bolo, 'beatriz', d(9), '14:00', {
    status: 'quote_requested',
    clientNotes:
      'Bolo de dois andares com tema jardim encantado, para 40 pessoas. Recheio de ninho com morango.',
  });
  await place(kit, 'joana', d(12), '11:00', {
    status: 'quote_requested',
    clientNotes:
      'Aniversário de 7 anos com 50 convidados: bolo, 100 brigadeiros e 100 beijinhos.',
  });
  const sent = await place(bolo, 'rafael', d(10), '14:00', {
    status: 'quote_sent',
    priceCents: 38000,
    clientNotes: 'Bolo de chocolate para 25 pessoas, decoração com flores.',
    quote: {
      message:
        'Inclui a decoração com flores comestíveis e a caixa para transporte.',
      sentDaysAgo: 1,
      expiresInDays: 6,
    },
  });
  await place(kit, 'lucas', d(13), '15:00', {
    status: 'quote_sent',
    priceCents: 45000,
    clientNotes: 'Festa de formatura, 60 pessoas.',
    quote: {
      message:
        'Valor para 60 pessoas, com docinhos variados e um bolo de 3 kg.',
      sentDaysAgo: 6,
      expiresInDays: 1,
    },
  });
  await place(bolo, 'marina', d(6), '16:00', {
    status: 'expired',
    priceCents: 32000,
    clientNotes: 'Bolo de aniversário com a foto do cachorro.',
    quote: {
      message: 'Impressão comestível incluída.',
      sentDaysAgo: 9,
      expiresInDays: -2,
    },
  });
  await place(kit, 'helena', d(11), '10:00', {
    status: 'declined',
    priceCents: 90000,
    clientNotes: 'Casamento pequeno, 80 pessoas.',
    quote: {
      message: 'Valor para 80 pessoas com mesa de doces completa.',
      sentDaysAgo: 4,
      expiresInDays: 3,
    },
    internalNotes: 'Achou acima do orçamento.',
  });
  await place(bolo, 'bruno', d(7), '16:00', {
    priceCents: 42000,
    clientNotes: 'Bolo de casamento de bodas de prata, 30 fatias.',
    quote: {
      message: 'Com topo personalizado e entrega na retirada.',
      sentDaysAgo: 5,
      expiresInDays: 2,
    },
  });

  // Delivery trails: a quote sent, a failure of a channel that does not exist yet.
  await trail(manager, tenant, sent, [
    {
      kind: 'booking_quote_sent',
      status: 'sent',
      channel: 'email',
      address: 'rafael@demo.test',
      hoursAgo: 24,
    },
    {
      kind: 'booking_quote_requested',
      status: 'sent',
      channel: 'email',
      audience: 'establishment',
      address: 'owner@demo.test',
      hoursAgo: 40,
    },
    {
      kind: 'booking_quote_requested',
      status: 'failed',
      channel: 'whatsapp',
      audience: 'establishment',
      address: '+5582988880001',
      attempts: 3,
      error: 'The whatsapp channel is not available',
      hoursAgo: 40,
    },
  ]);
  await trail(manager, tenant, brigadeiroOrder, [
    {
      kind: 'booking_confirmed',
      status: 'sent',
      channel: 'sms',
      address: '+5582999990002',
      hoursAgo: 10,
    },
    {
      kind: 'booking_confirmed',
      status: 'sent',
      channel: 'sms',
      audience: 'establishment',
      address: '+5582988880001',
      hoursAgo: 10,
    },
  ]);
}

/**
 * A ceramics studio that sells both lessons, on a calendar of wheels, and
 * pieces, by pickup date: the two modes in one business.
 */
export async function seedStudio(
  manager: EntityManager,
  users: People,
): Promise<void> {
  const tenant = await createTenant(
    manager,
    users,
    {
      name: 'Ateliê Barro e Cor',
      slug: 'atelie',
      slotIntervalMinutes: 30,
      orderDailyCapacity: 3,
      toneOfVoice: 'descontraido_acolhedor',
      businessDescription:
        'Aulas de cerâmica e peças feitas à mão, sob encomenda.',
    },
    ['carla', 'joana', 'beatriz', 'helena', 'marina'],
  );
  if (!tenant) {
    return;
  }
  const days = [3, 4, 5, 6, 0];
  const d = (n: number) => workday(TIME_ZONE, days, n);
  await saveHours(manager, tenant, null, hours(days, 10, 18));
  const torno1 = await addResource(manager, tenant, {
    type: 'torno',
    name: 'Torno 1',
  });
  const torno2 = await addResource(manager, tenant, {
    type: 'torno',
    name: 'Torno 2',
  });
  const bancada = await addResource(manager, tenant, {
    type: 'bancada',
    name: 'Bancada de modelagem',
  });
  const oficina = await addService(
    manager,
    tenant,
    { name: 'Oficina de torno', durationMinutes: 120, priceCents: 18000 },
    [torno1, torno2],
  );
  const experimental = await addService(
    manager,
    tenant,
    { name: 'Aula experimental', durationMinutes: 90, priceCents: 12000 },
    [bancada, torno1],
  );
  const xicaras = await addService(manager, tenant, {
    name: 'Jogo de xícaras',
    schedulingMode: 'order',
    durationMinutes: null,
    pricingType: 'fixed',
    priceCents: 32000,
    productionTimeMinutes: 120 * 60,
  });
  const sobMedida = await addService(manager, tenant, {
    name: 'Peça sob medida',
    schedulingMode: 'order',
    durationMinutes: null,
    pricingType: 'quote',
    priceCents: null,
    productionTimeMinutes: 168 * 60,
  });
  await reminders(manager, tenant.id, [1440, 120]);
  await destinations(manager, tenant.id, [
    { channel: 'email', address: 'owner@demo.test', label: 'Ateliê' },
  ]);

  const who = (key: string) => person(users, key);
  const lesson = (
    service: Service,
    resource: { id: string },
    key: string,
    day: number,
    time: string,
    extra: Partial<Parameters<typeof book>[2]> = {},
  ) =>
    book(manager, tenant, {
      service,
      resourceId: resource.id,
      client: who(key),
      day,
      time,
      ...extra,
    });

  await lesson(oficina, torno1, 'carla', d(-8), '10:00');
  await lesson(experimental, bancada, 'joana', d(-4), '14:00');
  await lesson(oficina, torno1, 'carla', d(1), '10:00', {
    clientNotes: 'Já fiz duas aulas, quero treinar cilindros.',
  });
  await lesson(oficina, torno2, 'beatriz', d(1), '10:00');
  await lesson(experimental, bancada, 'helena', d(1), '15:00');
  await lesson(oficina, torno1, 'marina', d(4), '14:00');

  const piece = (
    service: Service,
    key: string,
    day: number,
    time: string,
    extra: Partial<Parameters<typeof book>[2]> = {},
  ) =>
    book(manager, tenant, { service, client: who(key), day, time, ...extra });
  await piece(xicaras, 'carla', d(9), '11:00', {
    clientNotes: 'Seis xícaras em azul-cobalto, sem asa.',
  });
  await piece(sobMedida, 'beatriz', d(11), '16:00', {
    status: 'quote_requested',
    clientNotes: 'Um vaso alto, 60 cm, esmalte fosco verde.',
  });
}

/** A business with nothing in it yet: every screen shows its empty state. */
export async function seedEmpty(
  manager: EntityManager,
  users: People,
): Promise<void> {
  await createTenant(manager, users, {
    name: 'Espaço Novo',
    slug: 'espaco-novo',
    slotIntervalMinutes: 30,
  });
}
