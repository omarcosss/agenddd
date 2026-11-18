import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon, type IconName } from './Icon';

type AlertTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

const TONES: Record<AlertTone, { box: string; icon: string; name: IconName }> =
  {
    info: { box: 'bg-info-soft', icon: 'text-info', name: 'info' },
    success: {
      box: 'bg-success-soft',
      icon: 'text-success',
      name: 'check-circle',
    },
    warning: { box: 'bg-warning-soft', icon: 'text-warning', name: 'warning' },
    danger: { box: 'bg-danger-soft', icon: 'text-danger', name: 'alert' },
    neutral: { box: 'bg-page', icon: 'text-ink-muted', name: 'info' },
  };

interface AlertProps {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  icon?: IconName;
  /** `alert` interrupts assistive technology; use it for errors only. */
  role?: 'alert' | 'status';
  /** Trailing content, such as a dismiss button. */
  action?: ReactNode;
  className?: string;
}

/** An inline message tied to the content around it. */
export function Alert({
  tone = 'info',
  title,
  children,
  icon,
  role,
  action,
  className,
}: AlertProps) {
  const style = TONES[tone];
  return (
    <div
      role={role}
      className={cx(
        'flex items-start gap-3 rounded-md px-5 py-4 text-label text-ink',
        style.box,
        className,
      )}
    >
      <Icon name={icon ?? style.name} className={style.icon} />
      <div className="min-w-0 flex-1">
        {title ? (
          <strong className="mb-0.5 block font-semibold">{title}</strong>
        ) : null}
        {children}
      </div>
      {action}
    </div>
  );
}
