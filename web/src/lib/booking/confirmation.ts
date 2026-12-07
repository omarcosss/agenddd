export interface ConfirmationDetails {
  title: string;
  service: string;
  business: string;
  status: string;
  statusTone?: 'neutral';
  mode: string;
  day: string;
  month: string;
  date: string;
  time: string;
  fields: { label: string; value: string }[];
}

// The light design tokens keep files consistent across devices and on paper.
export const confirmationColors = {
  page: '#ffffff',
  card: '#f3f3f6',
  line: '#e7e7ea',
  ink: '#17171a',
  muted: '#5e5e66',
  brand: '#d11a20',
  success: '#0f7a55',
  successSoft: '#e7f6ef',
};

export async function loadConfirmationLogo() {
  const logo = new Image();
  logo.src = '/brand/agenddd-logo.svg';
  await logo.decode();
  return logo;
}

/** Prefer word breaks and still fit long names such as unspaced CJK text. */
export function wrapConfirmationText(
  value: string,
  maxWidth: number,
  measure: (text: string) => number,
) {
  const lines: string[] = [];
  let line = '';
  for (const word of value.trim().split(/\s+/u)) {
    const candidate = line ? `${line} ${word}` : word;
    if (measure(candidate) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) {
      lines.push(line);
      line = '';
    }
    for (const { segment } of new Intl.Segmenter().segment(word)) {
      if (line && measure(line + segment) > maxWidth) {
        lines.push(line);
        line = '';
      }
      line += segment;
    }
  }
  lines.push(line);
  return lines;
}
