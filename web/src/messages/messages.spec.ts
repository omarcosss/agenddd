import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { routing } from '../i18n/routing';

type Catalog = { [key: string]: string | Catalog };

function entries(catalog: Catalog, prefix = ''): [string, string][] {
  return Object.entries(catalog).flatMap(([key, value]) =>
    typeof value === 'string'
      ? [[`${prefix}${key}`, value] as [string, string]]
      : entries(value, `${prefix}${key}.`),
  );
}

/**
 * The arguments a message takes: `{name}` and `{name, plural, ...}`. The text
 * of a plural branch also opens with a brace, but is translated.
 */
const placeholders = (message: string) =>
  [...message.matchAll(/\{(\w+)\s*[,}]/g)]
    .map((match) => match[1] ?? '')
    .sort((a, b) => a.localeCompare(b));

const load = (locale: string) =>
  JSON.parse(
    readFileSync(join(import.meta.dirname, `${locale}.json`), 'utf8'),
  ) as Catalog;

describe('web translation catalogs (RNF05)', () => {
  const [reference, ...others] = routing.locales;
  const expected = new Map(entries(load(reference)));

  it('has one catalog per supported locale and nothing else', () => {
    const files = readdirSync(import.meta.dirname)
      .filter((file) => file.endsWith('.json'))
      .sort();
    expect(files).toEqual(
      routing.locales.map((locale) => `${locale}.json`).sort(),
    );
  });

  describe.each(others)('%s', (locale) => {
    const actual = new Map(entries(load(locale)));

    it('has exactly the same keys as the reference catalog', () => {
      expect([...actual.keys()].sort()).toEqual([...expected.keys()].sort());
    });

    it('uses the same placeholders in every message', () => {
      for (const [key, message] of expected) {
        expect(placeholders(actual.get(key) ?? ''), key).toEqual(
          placeholders(message),
        );
      }
    });

    it('leaves no message empty', () => {
      for (const [key, message] of actual) {
        expect(message.trim(), key).not.toBe('');
      }
    });
  });
});
