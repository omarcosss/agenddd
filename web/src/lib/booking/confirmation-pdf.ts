import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PageSizes, rgb, type PDFFont } from 'pdf-lib';
import {
  confirmationColors,
  loadConfirmationLogo,
  wrapConfirmationText,
  type ConfirmationDetails,
} from './confirmation';
import { canvasBlob } from './confirmation-image';

const margin = 54;
const bodySize = 11;
const bodyLeading = 16;

const ink = color(confirmationColors.ink);
const muted = color(confirmationColors.muted);
const divider = color(confirmationColors.line);
const success = color(confirmationColors.success);

export async function createConfirmationPdf(details: ConfirmationDetails) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(details.title);
  pdf.registerFontkit(fontkit);

  const [sans, serif, logo] = await Promise.all([
    // PDF font subsetting needs static TrueType versions of the UI fonts.
    embedFont(pdf, '/brand/fonts/Geist-Regular.ttf'),
    embedFont(pdf, '/brand/fonts/GeistSerif-Regular.ttf'),
    embedLogo(pdf),
  ]);

  const page = pdf.addPage(PageSizes.A4);
  const right = page.getWidth() - margin;
  const width = right - margin;
  const logoSize = logo.scaleToFit(82, 20);
  let y = page.getHeight() - margin - logoSize.height;

  page.drawImage(logo, { x: margin, y, ...logoSize });
  y -= 38;

  function paragraph(
    value: string,
    {
      x = margin,
      font = sans,
      size = bodySize,
      leading = bodyLeading,
      fill = ink,
    } = {},
  ) {
    const lines = wrapConfirmationText(
      value.normalize('NFC'),
      right - x,
      (line) => font.widthOfTextAtSize(line, size),
    );
    for (const line of lines) {
      page.drawText(line, { x, y, font, size, color: fill });
      y -= leading;
    }
  }

  function rule() {
    page.drawLine({
      start: { x: margin, y },
      end: { x: right, y },
      thickness: 0.75,
      color: divider,
    });
  }

  paragraph(details.title, { font: serif, size: 20, leading: 30 });
  paragraph(details.service, { size: 12, leading: 18 });
  paragraph(details.business, { fill: muted });
  y -= 2;
  rule();

  y -= 22;
  page.drawText(details.status, {
    x: margin,
    y,
    font: sans,
    size: bodySize,
    color: details.statusTone === 'neutral' ? muted : success,
  });
  paragraph(details.mode, {
    x: margin + sans.widthOfTextAtSize(details.status, bodySize) + 14,
    fill: muted,
  });
  y -= 4;
  paragraph(details.date);
  paragraph(details.time, { fill: muted });
  y -= 2;

  const valueX = margin + width / 4;
  for (const { label, value } of details.fields) {
    rule();
    y -= 18;
    page.drawText(label, {
      x: margin,
      y,
      font: sans,
      size: bodySize,
      color: muted,
    });
    paragraph(value, { x: valueX });
    y -= 1;
  }

  return pdf.save();
}

async function embedFont(pdf: PDFDocument, url: string): Promise<PDFFont> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Could not load PDF font');
  }
  return pdf.embedFont(await response.arrayBuffer(), {
    subset: true,
    features: { liga: false, clig: false },
  });
}

async function embedLogo(pdf: PDFDocument) {
  const logo = await loadConfirmationLogo();
  const canvas = document.createElement('canvas');
  canvas.width = 246;
  canvas.height = Math.round(
    (canvas.width * logo.naturalHeight) / logo.naturalWidth,
  );
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas is unavailable');
  }
  ctx.drawImage(logo, 0, 0, canvas.width, canvas.height);
  return pdf.embedPng(await (await canvasBlob(canvas)).arrayBuffer());
}

function color(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  return rgb(
    (value >> 16) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
  );
}
