'use client';

import { useEffect, useState, type ReactNode } from 'react';

export function ScrolledHeader({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 0);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <header
      className={`sticky top-0 z-20 bg-page/50 backdrop-blur-2xl ${scrolled ? 'border-b border-line' : ''}`}
    >
      {children}
    </header>
  );
}
