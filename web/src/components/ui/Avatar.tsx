import { cx } from './cx';

/** Up to two initials: first and last word. */
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? '') : '';
  return `${first}${last}`;
}

const SIZES = {
  xs: 'size-[22px] text-[10px]',
  sm: 'size-8 text-caption',
  md: 'size-10 text-label',
  lg: 'size-14 text-title',
} as const;

interface AvatarProps {
  name: string;
  /** xs 22px in meta lines, sm 32px in lists, md 40px in headers, lg 56px. */
  size?: keyof typeof SIZES;
  className?: string;
}

/** A person or a business, as initials on brand-soft. Decorative: the name is always next to it. */
export function Avatar({ name, size = 'sm', className }: AvatarProps) {
  return (
    <span
      className={cx(
        'inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-brand-soft font-semibold uppercase text-brand-ink',
        SIZES[size],
        className,
      )}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}
