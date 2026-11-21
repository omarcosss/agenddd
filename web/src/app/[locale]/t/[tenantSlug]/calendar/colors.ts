/**
 * One color per resource, so the grid shows at a glance who is booked.
 * Class names are written out in full for Tailwind to find them.
 */
export interface EventColor {
  /** A confirmed booking: tinted, with a bar on the left. */
  solid: string;
  /** A request still waiting on a quote: outlined, dashed. */
  dashed: string;
  title: string;
  dot: string;
}

export const RESOURCE_COLORS: readonly EventColor[] = [
  {
    solid: 'border-l-[3px] border-cal-1 bg-cal-1-soft',
    dashed: 'border border-dashed border-cal-1 bg-page',
    title: 'text-cal-1',
    dot: 'bg-cal-1',
  },
  {
    solid: 'border-l-[3px] border-cal-2 bg-cal-2-soft',
    dashed: 'border border-dashed border-cal-2 bg-page',
    title: 'text-cal-2',
    dot: 'bg-cal-2',
  },
  {
    solid: 'border-l-[3px] border-cal-3 bg-cal-3-soft',
    dashed: 'border border-dashed border-cal-3 bg-page',
    title: 'text-cal-3',
    dot: 'bg-cal-3',
  },
  {
    solid: 'border-l-[3px] border-cal-4 bg-cal-4-soft',
    dashed: 'border border-dashed border-cal-4 bg-page',
    title: 'text-cal-4',
    dot: 'bg-cal-4',
  },
  {
    solid: 'border-l-[3px] border-cal-5 bg-cal-5-soft',
    dashed: 'border border-dashed border-cal-5 bg-page',
    title: 'text-cal-5',
    dot: 'bg-cal-5',
  },
  {
    solid: 'border-l-[3px] border-cal-6 bg-cal-6-soft',
    dashed: 'border border-dashed border-cal-6 bg-page',
    title: 'text-cal-6',
    dot: 'bg-cal-6',
  },
];

/** Orders, and bookings with no resource. */
export const NEUTRAL_COLOR: EventColor = {
  solid: 'border-l-[3px] border-ink-subtle bg-card',
  dashed: 'border border-dashed border-ink-subtle bg-page',
  title: 'text-ink',
  dot: 'bg-ink-subtle',
};
