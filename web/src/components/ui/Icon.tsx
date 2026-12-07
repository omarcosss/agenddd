import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowPathIcon,
  ArrowRightIcon,
  ArrowRightStartOnRectangleIcon,
  ArrowUpIcon,
  BellIcon,
  BuildingStorefrontIcon,
  CalendarDaysIcon,
  CalendarIcon,
  ChatBubbleLeftEllipsisIcon,
  CheckCircleIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardDocumentListIcon,
  ClipboardDocumentIcon,
  ClockIcon,
  Cog6ToothIcon,
  DocumentTextIcon,
  EnvelopeIcon,
  ExclamationCircleIcon,
  ExclamationTriangleIcon,
  FolderIcon,
  GlobeAltIcon,
  HomeIcon,
  InformationCircleIcon,
  LinkIcon,
  LockClosedIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  PhoneIcon,
  PhotoIcon,
  PlusIcon,
  PowerIcon,
  QrCodeIcon,
  ShareIcon,
  ShoppingBagIcon,
  SparklesIcon,
  Squares2X2Icon,
  TagIcon,
  TrashIcon,
  UserCircleIcon,
  UserIcon,
  UsersIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { cx } from './cx';

/**
 * The Heroicons (v2, outline) the app uses, under short names. Names, not
 * components, cross the server/client boundary, so client components can
 * take an icon as a prop.
 */
const ICONS = {
  'arrow-down': ArrowDownIcon,
  'arrow-left': ArrowLeftIcon,
  'arrow-right': ArrowRightIcon,
  'arrow-up': ArrowUpIcon,
  bell: BellIcon,
  clipboard: ClipboardDocumentListIcon,
  copy: ClipboardDocumentIcon,
  calendar: CalendarIcon,
  'calendar-days': CalendarDaysIcon,
  chat: ChatBubbleLeftEllipsisIcon,
  check: CheckIcon,
  'check-circle': CheckCircleIcon,
  'chevron-down': ChevronDownIcon,
  'chevron-left': ChevronLeftIcon,
  'chevron-right': ChevronRightIcon,
  clock: ClockIcon,
  cog: Cog6ToothIcon,
  document: DocumentTextIcon,
  folder: FolderIcon,
  globe: GlobeAltIcon,
  home: HomeIcon,
  info: InformationCircleIcon,
  link: LinkIcon,
  lock: LockClosedIcon,
  alert: ExclamationCircleIcon,
  warning: ExclamationTriangleIcon,
  mail: EnvelopeIcon,
  'map-pin': MapPinIcon,
  phone: PhoneIcon,
  photo: PhotoIcon,
  plus: PlusIcon,
  power: PowerIcon,
  'qr-code': QrCodeIcon,
  refresh: ArrowPathIcon,
  search: MagnifyingGlassIcon,
  share: ShareIcon,
  'shopping-bag': ShoppingBagIcon,
  'sign-out': ArrowRightStartOnRectangleIcon,
  sparkles: SparklesIcon,
  squares: Squares2X2Icon,
  store: BuildingStorefrontIcon,
  tag: TagIcon,
  trash: TrashIcon,
  user: UserIcon,
  'user-circle': UserCircleIcon,
  users: UsersIcon,
  x: XMarkIcon,
} as const;

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  /** `md` 20px in buttons and inputs (default), `sm` 16px beside small text. */
  size?: 'sm' | 'md';
  /** Accessible name, only when the icon stands alone and carries meaning. */
  label?: string;
  className?: string;
}

/** A Heroicon drawn in `currentColor`. Decorative unless it has a `label`. */
export function Icon({ name, size = 'md', label, className }: IconProps) {
  const Svg = ICONS[name];
  return (
    <Svg
      className={cx('shrink-0', size === 'sm' ? 'size-4' : 'size-5', className)}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    />
  );
}

/** A spinner in `currentColor`, for buttons and loading states. */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'inline-block size-[18px] shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent',
        className,
      )}
    />
  );
}
