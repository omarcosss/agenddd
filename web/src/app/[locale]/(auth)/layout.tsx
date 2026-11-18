import type { ReactNode } from 'react';

/**
 * Signing in and up: the brand panel on the left (desktop only), the logo
 * and the flow on the right. It covers the page; the site header hides.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div
      data-auth-shell
      className="fixed inset-0 z-30 grid grid-cols-2 overflow-y-auto bg-page max-lg:grid-cols-1"
    >
      <div
        aria-hidden="true"
        className="relative my-[5vh] h-[90vh] overflow-hidden flex rounded-r-xl max-lg:hidden bg-brand"
      >
        {/* oxlint-disable-next-line nextjs/no-img-element */}
        <img
          src="/brand/agenddd-icon-white.svg"
          alt=""
          className="absolute -left-20 min-h-[90%] top-1/2 -translate-y-1/2 w-auto max-w-full"
        />
      </div>
      <div className="flex min-h-full flex-col items-center px-8 pt-[12vh] pb-12 max-lg:items-start max-lg:px-6 max-lg:pt-10">
        {/* oxlint-disable-next-line nextjs/no-img-element */}
        <img
          src="/brand/agenddd-logo.svg"
          alt="agenddd"
          className="h-11 w-auto"
        />
        <div className="mt-[10vh] flex w-full max-w-100 flex-col gap-6 max-lg:mt-12 max-lg:max-w-none">
          {children}
        </div>
      </div>
    </div>
  );
}
