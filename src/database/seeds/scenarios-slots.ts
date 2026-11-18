import type { EntityManager } from 'typeorm';
import {
  addCategory,
  addException,
  addResource,
  addService,
  book,
  createTenant,
  destinations,
  reminders,
  hours,
  person,
  saveHours,
  trail,
  workday,
  TIME_ZONE,
  type People,
} from './seed-support.js';

/**
 * Businesses that sell time: a clinic, a barbershop and a physiotherapy
 * practice abroad. Each is a different way of using the same core.
 */

const WEEKDAYS = [1, 2, 3, 4, 5];

/**
 * A clinic: lunch break in the default hours, a professional with hours of
 * her own, one only on Tuesdays and Thursdays, one on leave, a holiday, a
 * vaccination Saturday, a congress, categories, and a full history.
 */
export async function seedClinic(
  manager: EntityManager,
  users: People,
): Promise<void> {
  const tenant = await createTenant(
    manager,
    users,
    {
      name: 'Clínica Demo',
      slug: 'demo',
      slotIntervalMinutes: 30,
      businessDescription:
        'Clínica de bairro com consultas, exames de rotina e vacinas.',
      toneOfVoice: 'descontraido_acolhedor',
    },
    [
      'bruno',
      'marina',
      'rafael',
      'joana',
      'beatriz',
      'lucas',
      'helena',
      'thiago',
    ],
  );
  if (!tenant) {
    return;
  }
  const d = (weekdays: number[], days: number) =>
    workday(TIME_ZONE, weekdays, days);
  const open = (days: number) => d(WEEKDAYS, days);

  await saveHours(manager, tenant, null, [
    ...hours(WEEKDAYS, 8, 12),
    ...hours(WEEKDAYS, 13, 18),
  ]);
  const ana = await addResource(manager, tenant, {
    type: 'profissional',
    name: 'Dra. Ana',
  });
  const paulo = await addResource(
    manager,
    tenant,
    { type: 'profissional', name: 'Dr. Paulo' },
    hours([1, 2, 3, 4, 5, 6], 7, 12),
  );
  const camila = await addResource(
    manager,
    tenant,
    { type: 'profissional', name: 'Dra. Camila' },
    hours([2, 4], 14, 20),
  );
  await addResource(
    manager,
    tenant,
    { type: 'profissional', name: 'Dr. Rafael (afastado)', active: false },
    hours([1, 3], 8, 12),
  );

  const consultas = await addCategory(manager, tenant, 'Consultas', 0);
  const exames = await addCategory(manager, tenant, 'Exames', 1);
  const vacinas = await addCategory(manager, tenant, 'Vacinas', 2);
  const consulta = await addService(
    manager,
    tenant,
    {
      name: 'Consulta',
      categoryId: consultas.id,
      durationMinutes: 30,
      priceCents: 25000,
    },
    [ana, paulo],
  );
  const retorno = await addService(
    manager,
    tenant,
    {
      name: 'Retorno',
      categoryId: consultas.id,
      durationMinutes: 20,
      priceCents: 0,
    },
    [ana, paulo],
  );
  const pediatrica = await addService(
    manager,
    tenant,
    {
      name: 'Consulta pediátrica',
      categoryId: consultas.id,
      durationMinutes: 40,
      priceCents: 30000,
    },
    [camila],
  );
  const exame = await addService(
    manager,
    tenant,
    {
      name: 'Exame de rotina',
      categoryId: exames.id,
      durationMinutes: 40,
      priceCents: 18000,
    },
    [ana],
  );
  const vacina = await addService(
    manager,
    tenant,
    {
      name: 'Vacina',
      categoryId: vacinas.id,
      durationMinutes: 15,
      priceCents: 9000,
    },
    [ana, camila],
  );
  await addService(
    manager,
    tenant,
    { name: 'Atestado', durationMinutes: 15, priceCents: 5000 },
    [ana],
  );
  await addService(
    manager,
    tenant,
    {
      name: 'Consulta domiciliar',
      categoryId: consultas.id,
      durationMinutes: 60,
      priceCents: 45000,
      active: false,
    },
    [ana],
  );

  // Exceptions: a congress, a holiday, a vaccination Saturday, a duty Sunday.
  const congress = open(5);
  await addException(manager, tenant, {
    resourceId: ana.id,
    type: 'block',
    from: [congress, '00:00'],
    to: [congress + 3, '00:00'],
    reason: 'Congresso de clínica médica',
  });
  const holiday = open(16);
  await addException(manager, tenant, {
    resourceId: null,
    type: 'block',
    from: [holiday, '00:00'],
    to: [holiday + 1, '00:00'],
    reason: 'Feriado municipal',
  });
  const saturday = d([6], 8);
  await addException(manager, tenant, {
    resourceId: null,
    type: 'extra',
    from: [saturday, '08:00'],
    to: [saturday, '12:00'],
    reason: 'Mutirão de vacinação',
  });
  const sunday = d([0], 6);
  await addException(manager, tenant, {
    resourceId: paulo.id,
    type: 'extra',
    from: [sunday, '08:00'],
    to: [sunday, '12:00'],
    reason: 'Plantão',
  });

  await reminders(manager, tenant.id, [1440, 120]);
  await destinations(manager, tenant.id, [
    { channel: 'email', address: 'owner@demo.test', label: 'Recepção' },
    { channel: 'sms', address: '+5582988880002', label: 'Plantão da clínica' },
  ]);

  const who = (key: string) => person(users, key);
  const slot = (
    service: typeof consulta,
    resource: { id: string },
    clientKey: string,
    day: number,
    time: string,
    extra: Partial<Parameters<typeof book>[2]> = {},
  ) =>
    book(manager, tenant, {
      service,
      resourceId: resource.id,
      client: who(clientKey),
      day,
      time,
      ...extra,
    });

  // History: confirmed visits and cancellations.
  await slot(consulta, ana, 'carla', open(-20), '09:00');
  await slot(exame, ana, 'bruno', open(-20), '10:00');
  await slot(consulta, ana, 'rafael', open(-14), '08:30');
  await slot(retorno, ana, 'carla', open(-14), '14:00');
  await slot(consulta, ana, 'beatriz', open(-9), '09:30', {
    status: 'cancelled',
    cancelledHoursBefore: 30,
  });
  await slot(consulta, ana, 'lucas', open(-9), '11:00');
  await slot(vacina, ana, 'helena', open(-5), '08:00');
  await slot(consulta, paulo, 'thiago', d([1, 2, 3, 4, 5, 6], -12), '07:30');
  await slot(retorno, paulo, 'thiago', d([1, 2, 3, 4, 5, 6], -12), '08:00');
  await slot(consulta, paulo, 'joana', d([1, 2, 3, 4, 5, 6], -3), '09:00', {
    status: 'cancelled',
    cancelledHoursBefore: 3,
  });
  await slot(pediatrica, camila, 'carla', d([2, 4], -6), '14:00', {
    clientNotes: 'Febre desde ontem.',
  });
  await slot(pediatrica, camila, 'marina', d([2, 4], -13), '15:00');

  // Today.
  await slot(consulta, ana, 'rafael', open(0), '11:00');
  await slot(retorno, ana, 'marina', open(0), '14:30');
  await slot(consulta, paulo, 'bruno', d([1, 2, 3, 4, 5, 6], 0), '08:30', {
    internalNotes: 'Trazer exames anteriores.',
  });

  // Ahead.
  const tomorrow = await slot(consulta, ana, 'beatriz', open(1), '09:00', {
    clientNotes: 'Primeira consulta, quero conversar sobre enxaqueca.',
  });
  await slot(exame, ana, 'lucas', open(1), '09:30');
  await slot(consulta, paulo, 'joana', d([1, 2, 3, 4, 5, 6], 1), '09:00');
  await slot(consulta, ana, 'carla', open(2), '15:00');
  await slot(vacina, ana, 'helena', saturday, '09:00', {
    clientNotes: 'Vacina da gripe.',
  });
  await slot(vacina, camila, 'marina', d([2, 4], 1), '14:00');
  await slot(pediatrica, camila, 'rafael', d([2, 4], 1), '15:00');
  await slot(consulta, ana, 'bruno', open(10), '16:00');
  await slot(consulta, paulo, 'thiago', sunday, '09:00', {
    internalNotes: 'Plantão de domingo.',
  });
  await slot(consulta, ana, 'carla', open(13), '08:00', {
    status: 'cancelled',
    cancelledHoursBefore: 48,
  });

  // The delivery trail of two bookings: all delivered, and one that failed.
  await trail(manager, tenant, tomorrow, [
    {
      kind: 'booking_confirmed',
      status: 'sent',
      channel: 'email',
      address: 'beatriz@demo.test',
      hoursAgo: 30,
    },
    {
      kind: 'booking_confirmed',
      status: 'sent',
      channel: 'email',
      audience: 'establishment',
      address: 'owner@demo.test',
      hoursAgo: 30,
    },
    {
      kind: 'booking_reminder',
      status: 'pending',
      channel: 'email',
      address: 'beatriz@demo.test',
      hoursAgo: -2,
    },
  ]);
  const failed = await slot(
    consulta,
    paulo,
    'joana',
    d([1, 2, 3, 4, 5, 6], 4),
    '10:00',
  );
  await trail(manager, tenant, failed, [
    {
      kind: 'booking_confirmed',
      status: 'failed',
      channel: 'sms',
      address: '+5511999990004',
      attempts: 3,
      error: 'Twilio: the number is not reachable (21614)',
      hoursAgo: 5,
    },
    {
      kind: 'booking_confirmed',
      status: 'sent',
      channel: 'sms',
      audience: 'establishment',
      address: '+5582988880002',
      hoursAgo: 5,
    },
  ]);
}

/**
 * A barbershop: short slots every fifteen minutes, three barbers, one with
 * afternoon and evening hours, a fully booked day, last-minute
 * cancellations, SMS first and an hour of notice for the reminder.
 */
export async function seedBarbershop(
  manager: EntityManager,
  users: People,
): Promise<void> {
  const tenant = await createTenant(
    manager,
    users,
    {
      name: 'Barbearia Navalha',
      slug: 'barbearia',
      slotIntervalMinutes: 15,
      minBookingNoticeMinutes: 30,
      maxBookingAdvanceDays: 30,
      toneOfVoice: 'descontraido_direto',
      businessDescription: 'Corte e barba clássicos, sem frescura.',
      clientChannelPriority: ['sms', 'email'],
    },
    ['bruno', 'rafael', 'thiago', 'lucas'],
  );
  if (!tenant) {
    return;
  }
  const days = [2, 3, 4, 5, 6];
  const d = (n: number) => workday(TIME_ZONE, days, n);
  await saveHours(manager, tenant, null, hours(days, 9, 19));
  const leo = await addResource(manager, tenant, {
    type: 'barbeiro',
    name: 'Léo',
  });
  const caio = await addResource(manager, tenant, {
    type: 'barbeiro',
    name: 'Caio',
  });
  const zeca = await addResource(
    manager,
    tenant,
    { type: 'barbeiro', name: 'Zeca' },
    hours([4, 5, 6], 14, 22),
  );
  const everyone = [leo, caio, zeca];
  const corte = await addService(
    manager,
    tenant,
    { name: 'Corte', durationMinutes: 30, priceCents: 5500 },
    everyone,
  );
  const barba = await addService(
    manager,
    tenant,
    { name: 'Barba', durationMinutes: 15, priceCents: 3500 },
    everyone,
  );
  const combo = await addService(
    manager,
    tenant,
    { name: 'Corte e barba', durationMinutes: 45, priceCents: 8000 },
    everyone,
  );
  await addService(
    manager,
    tenant,
    { name: 'Sobrancelha', durationMinutes: 15, priceCents: 1500 },
    [leo, caio],
  );
  const pigmentacao = await addService(
    manager,
    tenant,
    { name: 'Pigmentação', durationMinutes: 60, priceCents: 12000 },
    [caio],
  );
  await reminders(manager, tenant.id, [60]);
  await destinations(manager, tenant.id, [
    { channel: 'sms', address: '+5582988880003', label: 'Celular do balcão' },
  ]);

  const who = (key: string) => person(users, key);
  const clients = ['bruno', 'rafael', 'thiago', 'lucas', 'carla'];

  // Léo's whole day is taken: twenty half-hour cuts in a row.
  const full = d(2);
  for (let index = 0; index < 20; index++) {
    const minutes = 9 * 60 + index * 30;
    const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    await book(manager, tenant, {
      service: corte,
      resourceId: leo.id,
      client: who(clients[index % clients.length]!),
      day: full,
      time,
    });
  }
  await book(manager, tenant, {
    service: combo,
    resourceId: caio.id,
    client: who('bruno'),
    day: full,
    time: '10:00',
  });
  await book(manager, tenant, {
    service: pigmentacao,
    resourceId: caio.id,
    client: who('lucas'),
    day: full,
    time: '15:00',
    clientNotes: 'Quero cobrir os fios brancos da barba.',
  });
  await book(manager, tenant, {
    service: barba,
    resourceId: zeca.id,
    client: who('thiago'),
    day: workday(TIME_ZONE, [4, 5, 6], 2),
    time: '17:00',
  });

  // Past weeks, with a late cancellation.
  const history: [typeof corte, { id: string }, string, number, string][] = [
    [corte, leo, 'bruno', -14, '10:00'],
    [combo, caio, 'rafael', -13, '11:00'],
    [corte, leo, 'thiago', -9, '09:30'],
    [barba, zeca, 'lucas', -8, '15:00'],
    [combo, leo, 'carla', -7, '16:00'],
    [corte, caio, 'bruno', -2, '10:30'],
  ];
  for (const [service, barber, client, offset, time] of history) {
    await book(manager, tenant, {
      service,
      resourceId: barber.id,
      client: who(client),
      day: workday(TIME_ZONE, days, offset),
      time,
    });
  }
  await book(manager, tenant, {
    service: corte,
    resourceId: caio.id,
    client: who('thiago'),
    day: workday(TIME_ZONE, days, -3),
    time: '14:00',
    status: 'cancelled',
    cancelledHoursBefore: 1,
    internalNotes: 'Cancelou em cima da hora.',
  });
  await book(manager, tenant, {
    service: combo,
    resourceId: leo.id,
    client: who('rafael'),
    day: d(9),
    time: '11:00',
  });
}

/**
 * A practice in New York: English, dollars, formal tone, one-hour slots, no
 * public page, and only e-mail to clients, so the one who gave a phone and
 * no address cannot be reached.
 */
export async function seedPhysio(
  manager: EntityManager,
  users: People,
): Promise<void> {
  const tenant = await createTenant(
    manager,
    users,
    {
      name: 'Harbor Physio',
      slug: 'harbor-physio',
      timezone: 'America/New_York',
      currency: 'USD',
      defaultLocale: 'en',
      slotIntervalMinutes: 60,
      minBookingNoticeMinutes: 24 * 60,
      toneOfVoice: 'formal',
      publicPageEnabled: false,
      clientChannelPriority: ['email'],
      businessDescription:
        'Physiotherapy and sports rehabilitation by appointment only.',
    },
    ['john', 'marina', 'beatriz'],
  );
  if (!tenant) {
    return;
  }
  const tz = tenant.timezone;
  const d = (n: number) => workday(tz, WEEKDAYS, n);
  await saveHours(manager, tenant, null, hours(WEEKDAYS, 7, 19));
  const miller = await addResource(manager, tenant, {
    type: 'therapist',
    name: 'Dr. Miller',
  });
  const chen = await addResource(manager, tenant, {
    type: 'therapist',
    name: 'Dr. Chen',
  });
  const assessment = await addService(
    manager,
    tenant,
    { name: 'Initial assessment', durationMinutes: 60, priceCents: 14000 },
    [miller, chen],
  );
  const followUp = await addService(
    manager,
    tenant,
    { name: 'Follow-up', durationMinutes: 60, priceCents: 9500 },
    [miller, chen],
  );
  const massage = await addService(
    manager,
    tenant,
    { name: 'Sports massage', durationMinutes: 60, priceCents: 11000 },
    [chen],
  );
  await reminders(manager, tenant.id, [1440]);
  await destinations(manager, tenant.id, [
    { channel: 'email', address: 'owner@demo.test', label: 'Front desk' },
  ]);

  const who = (key: string) => person(users, key);
  const slot = (
    service: typeof massage,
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

  await slot(assessment, miller, 'john', d(-10), '09:00');
  await slot(followUp, miller, 'john', d(-3), '09:00');
  await slot(massage, chen, 'beatriz', d(-6), '17:00');
  const next = await slot(followUp, miller, 'john', d(4), '09:00', {
    clientNotes: 'The knee feels better, but stairs still hurt.',
  });
  const unreachable = await slot(assessment, chen, 'marina', d(2), '10:00');
  await slot(massage, chen, 'beatriz', d(5), '17:00');
  await trail(manager, tenant, next, [
    {
      kind: 'booking_confirmed',
      status: 'sent',
      channel: 'email',
      address: 'john@demo.test',
      hoursAgo: 72,
    },
  ]);
  // Marina has a phone and no e-mail: nothing reaches her.
  await trail(manager, tenant, unreachable, [
    {
      kind: 'booking_confirmed',
      status: 'skipped',
      channel: 'email',
      error: 'no_contact',
      attempts: 0,
      hoursAgo: 20,
    },
  ]);
}
