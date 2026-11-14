'use client';

import { ErrorState } from '@/components/feedback/ErrorState';

export default function ErrorBoundary({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return <ErrorState retry={reset} />;
}
