import {
  confirmationColors as colors,
  loadConfirmationLogo,
  wrapConfirmationText,
  type ConfirmationDetails,
} from './confirmation';

const width = 540;
const padding = 40;
const contentWidth = width - padding * 2;

export async function loadConfirmationArtwork(details: ConfirmationDetails) {
  const styles = getComputedStyle(document.documentElement);
  const sans = styles.getPropertyValue('--font-geist').trim() + ', sans-serif';
  const serif =
    styles.getPropertyValue('--font-geist-serif').trim() + ', serif';

  // Canvas does not wait for web fonts the way ordinary text does.
  const [logo] = await Promise.all([
    loadConfirmationLogo(),
    document.fonts.load(`40px ${serif}`, details.service + details.day),
    document.fonts.load(`400 18px ${sans}`),
    document.fonts.load(`600 18px ${sans}`),
  ]);

  return { sans, serif, logo };
}

export function drawConfirmation(
  details: ConfirmationDetails,
  { sans, serif, logo }: Awaited<ReturnType<typeof loadConfirmationArtwork>>,
) {
  const height = (width * 16) / 9;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('Canvas is unavailable');
  }

  ctx.scale(scale, scale);
  ctx.fillStyle = colors.page;
  ctx.fillRect(0, 0, width, canvas.height / scale);
  ctx.textBaseline = 'top';

  const text = (
    value: string,
    x: number,
    y: number,
    font: string,
    color: string,
  ) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  const box = (
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    color: string,
  ) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = color;
    ctx.fill();
  };

  const titleFont = `40px ${serif}`;
  const bodyFont = `18px ${sans}`;
  const captionFont = `600 14px ${sans}`;
  const dateFont = `600 20px ${sans}`;
  const wrap = (value: string, font: string, maxWidth: number) => {
    ctx.font = font;
    return wrapConfirmationText(
      value,
      maxWidth,
      (line) => ctx.measureText(line).width,
    );
  };
  const service = wrap(details.service, titleFont, contentWidth);
  const business = wrap(details.business, bodyFont, contentWidth);
  const date = wrap(details.date, dateFont, contentWidth - 124);
  const time = wrap(details.time, bodyFont, contentWidth - 124);
  const fields = details.fields.map(({ label, value }) => ({
    label,
    lines: wrap(value, bodyFont, contentWidth - 48),
  }));
  const dateHeight = Math.max(76, 26 * date.length + 23 * time.length);
  const fieldsHeight = fields.reduce(
    (sum, field) => sum + 42 + field.lines.length * 24,
    0,
  );
  const cardHeight = 106 + dateHeight + fieldsHeight;
  const layoutHeight =
    154 + 46 * service.length + 25 * business.length + cardHeight;
  const fit = Math.min(1, (height - 2 * padding) / layoutHeight);

  ctx.translate(
    (width - contentWidth * fit) / 2,
    (height - layoutHeight * fit) / 2,
  );
  ctx.scale(fit, fit);

  const lines = (
    values: string[],
    x: number,
    y: number,
    step: number,
    font: string,
    color: string,
  ) => {
    values.forEach((value, index) =>
      text(value, x, y + step * index, font, color),
    );
  };
  const pill = (
    label: string,
    x: number,
    y: number,
    bg: string,
    ink: string,
  ) => {
    ctx.font = captionFont;
    const w = ctx.measureText(label).width + 24;
    box(x, y, w, 28, 14, bg);
    text(label, x + 12, y + 6, captionFont, ink);
    return w;
  };

  ctx.drawImage(
    logo,
    0,
    0,
    115,
    (115 * logo.naturalHeight) / logo.naturalWidth,
  );
  text(details.title, 0, 63, captionFont, colors.muted);
  lines(service, 0, 88, 46, titleFont, colors.ink);
  const businessY = 92 + service.length * 46;
  lines(business, 0, businessY, 25, bodyFont, colors.muted);

  const cardY = businessY + business.length * 25 + 28;
  box(0, cardY, contentWidth, cardHeight, 20, colors.card);
  const badgeY = cardY + 24;
  const statusWidth = pill(
    details.status,
    24,
    badgeY,
    details.statusTone === 'neutral' ? colors.page : colors.successSoft,
    details.statusTone === 'neutral' ? colors.ink : colors.success,
  );
  pill(details.mode, 32 + statusWidth, badgeY, colors.page, colors.muted);

  const dateY = cardY + 68;
  box(24, dateY, 64, 76, 10, colors.page);
  ctx.textAlign = 'center';
  text(details.month, 56, dateY + 12, captionFont, colors.brand);
  text(details.day, 56, dateY + 30, `31px ${serif}`, colors.ink);
  ctx.textAlign = 'left';
  const dateTextY =
    dateY + (dateHeight - (date.length * 26 + time.length * 23)) / 2;
  lines(date, 104, dateTextY, 26, dateFont, colors.ink);
  lines(time, 104, dateTextY + date.length * 26, 23, bodyFont, colors.muted);

  let y = dateY + dateHeight + 18;
  for (const field of fields) {
    ctx.fillStyle = colors.line;
    ctx.fillRect(24, y, contentWidth - 48, 1);
    text(field.label, 24, y + 15, captionFont, colors.muted);
    lines(field.lines, 24, y + 35, 24, bodyFont, colors.ink);
    y += 42 + field.lines.length * 24;
  }

  return canvas;
}

export function canvasBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('Image export failed')),
      'image/png',
    ),
  );
}
