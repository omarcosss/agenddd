import { getFormatter } from 'next-intl/server';

interface MoneyProps {
  /** Integer minor units, as the API stores them. */
  cents: number;
  /** ISO 4217 code. */
  currency: string;
  className?: string;
}

/** An amount formatted with `Intl.NumberFormat` for the page's language (RNF07). */
export async function Money({ cents, currency, className }: MoneyProps) {
  const format = await getFormatter();
  return (
    <data value={(cents / 100).toFixed(2)} className={className}>
      {format.number(cents / 100, { style: 'currency', currency })}
    </data>
  );
}
