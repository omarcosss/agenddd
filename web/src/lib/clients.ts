/* How the pickers of a customer name and search them. */

import type { MemberResponse } from '@/lib/api/types';

export type Client = Pick<
  MemberResponse,
  'userId' | 'name' | 'email' | 'phone'
>;

/** What identifies a customer besides the name. */
export const contactOf = (client: Client) => client.phone ?? client.email ?? '';

/** The text of a chosen customer, which is also what typing searches. */
export const labelOf = (client: Client) =>
  [client.name, contactOf(client)].filter(Boolean).join(' · ');

/** Lower case and without accents, so that "joao" finds "João". */
export const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

const digitsOf = (value: string) => value.replace(/\D/g, '');

/** By name, e-mail or phone; a number matches however it is punctuated. */
export function matches(client: Client, typed: string): boolean {
  const wanted = fold(typed.trim());
  if (fold(`${labelOf(client)} ${client.email ?? ''}`).includes(wanted)) {
    return true;
  }
  const digits = /^[\d\s()+.-]+$/.test(wanted) ? digitsOf(wanted) : '';
  return digits !== '' && digitsOf(client.phone ?? '').includes(digits);
}
