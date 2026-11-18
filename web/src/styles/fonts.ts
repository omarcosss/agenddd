import localFont from 'next/font/local';

/** Geist, the UI face: body, labels, buttons, inputs and numbers. */
export const geist = localFont({
  src: './fonts/Geist-Variable.woff2',
  variable: '--font-geist',
  weight: '100 900',
  display: 'swap',
});

/** Geist Serif, the face of the wordmark: page titles and friendly headings. */
export const geistSerif = localFont({
  src: './fonts/GeistSerif-Regular.woff2',
  variable: '--font-geist-serif',
  weight: '400',
  display: 'swap',
});

/** Geist Mono, for codes and IDs only. */
export const geistMono = localFont({
  src: './fonts/GeistMono-Variable.woff2',
  variable: '--font-geist-mono',
  weight: '100 900',
  display: 'swap',
  preload: false,
});
