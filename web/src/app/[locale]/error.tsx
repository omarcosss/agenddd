'use client';

import { ErrorState } from '@/components/feedback/ErrorState';

export default function ErrorBoundary({
  retry,
}: {
  error: Error;
  /** Fetches the segment again; `reset` would only redraw what failed. */
  retry: () => void;
}) {
  return <ErrorState retry={retry} />;
}
