import type { ComponentProps } from 'react';
import { Link } from '@/i18n/navigation';
import { Icon, type IconName } from './Icon';
import { buttonStyles, type ButtonSize, type ButtonVariant } from './styles';

type ButtonLinkProps = Omit<ComponentProps<typeof Link>, 'className'> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  iconStart?: IconName;
  iconEnd?: IconName;
  className?: string;
};

/** A link that looks like a Button: for navigation, never for actions. */
export function ButtonLink({
  variant,
  size,
  fullWidth,
  iconStart,
  iconEnd,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link
      {...rest}
      className={buttonStyles({ variant, size, fullWidth, className })}
    >
      {iconStart ? <Icon name={iconStart} /> : null}
      {children}
      {iconEnd ? <Icon name={iconEnd} /> : null}
    </Link>
  );
}
