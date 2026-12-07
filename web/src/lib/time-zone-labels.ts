const BRAZILIAN_ZONES = [
  'America/Sao_Paulo',
  'America/Maceio',
  'America/Recife',
  'America/Fortaleza',
  'America/Salvador',
  'America/Belem',
  'America/Manaus',
  'America/Cuiaba',
  'America/Porto_Velho',
  'America/Boa_Vista',
  'America/Campo_Grande',
  'America/Rio_Branco',
  'America/Noronha',
];

const CITY_NAMES: Record<string, string> = {
  Sao_Paulo: 'São Paulo',
  Maceio: 'Maceió',
  Belem: 'Belém',
  Brasilia: 'Brasília',
  Bogota: 'Bogotá',
  Mexico_City: 'Cidade do México',
  Asuncion: 'Assunção',
};

const ENGLISH_CITY_NAMES: Record<string, string> = {
  Mexico_City: 'Mexico City',
  Asuncion: 'Asunción',
};

const FRIENDLY_ZONE: Record<string, string> = {
  'Brazil/East': 'America/Sao_Paulo',
  'Brazil/West': 'America/Manaus',
  'Brazil/Acre': 'America/Rio_Branco',
  'Brazil/DeNoronha': 'America/Noronha',
  'US/Eastern': 'America/New_York',
  'US/Central': 'America/Chicago',
  'US/Mountain': 'America/Denver',
  'US/Pacific': 'America/Los_Angeles',
};

export function validTimeZone(zone: string) {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions()
      .timeZone;
  } catch {
    return undefined;
  }
}

function timeZonePart(
  timeZone: string,
  locale: string,
  timeZoneName: Intl.DateTimeFormatOptions['timeZoneName'],
  instant: Date,
) {
  return new Intl.DateTimeFormat(locale, { timeZone, timeZoneName })
    .formatToParts(instant)
    .find(({ type }) => type === 'timeZoneName')?.value;
}

function zoneCity(zone: string, locale: string, instant: Date) {
  const resolved = validTimeZone(zone);
  if (!resolved) return undefined;
  const named = FRIENDLY_ZONE[zone] ?? resolved;
  if (named === 'UTC' || named === 'Etc/UTC' || named === 'GMT') return 'UTC';
  if (
    !/^(?:Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)\//.test(
      named,
    )
  ) {
    return timeZonePart(zone, locale, 'longGeneric', instant) ?? 'UTC';
  }
  const city = named.split('/').at(-1)!;
  return (
    (locale.startsWith('pt')
      ? CITY_NAMES[city]
      : (ENGLISH_CITY_NAMES[city] ?? CITY_NAMES[city])) ??
    city.replaceAll('_', ' ')
  );
}

export function timeZoneOffset(zone: string, instant: Date) {
  return (timeZonePart(zone, 'en', 'longOffset', instant) ?? 'GMT')
    .replace(/^GMT/, 'UTC')
    .replace('-', '−');
}

/** For a schedule heading or a time the user is about to commit to. */
export function timeZoneLabel(
  zone: string,
  locale: string,
  {
    instant = new Date(),
    showOffset = false,
  }: { instant?: Date; showOffset?: boolean } = {},
) {
  const city = zoneCity(zone, locale, instant);
  if (!city)
    return locale.startsWith('pt')
      ? 'Fuso horário indisponível'
      : 'Time zone unavailable';
  if (city === 'UTC') return city;
  const name = locale.startsWith('pt') ? `Horário de ${city}` : `${city} time`;
  return showOffset ? `${name} · ${timeZoneOffset(zone, instant)}` : name;
}

function searchText(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('−', '-')
    .replace(/[/_·]/g, ' ')
    .trim();
}

export function timeZoneOption(zone: string, locale: string, instant: Date) {
  const city = zoneCity(zone, locale, instant);
  if (!city) return null;
  const offset = timeZoneOffset(zone, instant);
  const region = timeZonePart(zone, locale, 'longGeneric', instant);
  return {
    id: zone,
    label: city === 'UTC' ? city : `${city} · ${offset}`,
    search: searchText(
      [
        zone,
        city,
        region,
        offset,
        offset.replace(':00', ''),
        offset.replace(/^UTC/, 'GMT'),
        zone === 'America/Sao_Paulo' ? 'Brasília Brasil Brazil' : '',
      ].join(' '),
    ),
  };
}

export function timeZoneChoices(
  locale: string,
  instant: Date,
  extra: string[],
) {
  const option = (zone: string) => timeZoneOption(zone, locale, instant);
  const brazil = BRAZILIAN_ZONES.map(option).filter((item) => item !== null);
  const brazilIds = new Set(BRAZILIAN_ZONES);
  const worldwide = [
    ...new Set(['UTC', ...Intl.supportedValuesOf('timeZone'), ...extra]),
  ]
    .filter((zone) => !brazilIds.has(zone))
    .map(option)
    .filter((item) => item !== null)
    .sort((a, b) => a.label.localeCompare(b.label, locale));
  return [...brazil, ...worldwide];
}

export function timeZoneMatches(search: string, input: string) {
  const normalized = searchText(search);
  return searchText(input)
    .split(/\s+/)
    .every((word) => normalized.includes(word));
}
