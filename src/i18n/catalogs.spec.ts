import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LOCALES } from '../config/env.js';

type Catalog = { [key: string]: string | Catalog };

/** Plural forms are leaves: `one`/`other` differ between languages by design. */
const PLURAL_FORMS = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);

function keysOf(catalog: Catalog, prefix = ''): string[] {
  const entries = Object.entries(catalog);
  if (entries.length > 0 && entries.every(([key]) => PLURAL_FORMS.has(key))) {
    return [prefix.slice(0, -1)];
  }
  return entries.flatMap(([key, value]) =>
    typeof value === 'string'
      ? [`${prefix}${key}`]
      : keysOf(value, `${prefix}${key}.`),
  );
}

function placeholdersOf(
  catalog: Catalog,
  prefix = '',
): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(catalog).flatMap(([key, value]) =>
      typeof value === 'string'
        ? [
            [
              `${prefix}${key}`,
              [...value.matchAll(/\{(\w+)\}/g)]
                .map((match) => match[1]!)
                .sort(),
            ],
          ]
        : Object.entries(placeholdersOf(value, `${prefix}${key}.`)),
    ),
  );
}

const root = import.meta.dirname;
const load = (locale: string, file: string) =>
  JSON.parse(readFileSync(join(root, locale, file), 'utf8')) as Catalog;

describe('API translation catalogs (RNF05)', () => {
  const [reference, ...others] = SUPPORTED_LOCALES;
  const files = readdirSync(join(root, reference)).filter((file) =>
    file.endsWith('.json'),
  );

  it('has one directory per supported locale and nothing else', () => {
    const directories = readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect(directories).toEqual([...SUPPORTED_LOCALES].sort());
  });

  describe.each(others)('%s', (locale) => {
    it('has the same catalog files', () => {
      expect(readdirSync(join(root, locale)).sort()).toEqual([...files].sort());
    });

    it.each(files)('%s has exactly the same keys', (file) => {
      expect(keysOf(load(locale, file)).sort()).toEqual(
        keysOf(load(reference, file)).sort(),
      );
    });

    it.each(files)(
      '%s uses the same placeholders in singular messages',
      (file) => {
        const expected = placeholdersOf(load(reference, file));
        const actual = placeholdersOf(load(locale, file));
        for (const [key, placeholders] of Object.entries(expected)) {
          if (key in actual && !PLURAL_FORMS.has(key.split('.').at(-1)!)) {
            expect(actual[key], key).toEqual(placeholders);
          }
        }
      },
    );
  });
});
