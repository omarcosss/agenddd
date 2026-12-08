import { join } from 'node:path';
import type { MailContent } from '@nestjs/mail';

/**
 * The logo every mail's layout shows (`cid:logo`). Attached to the message
 * rather than linked, so it shows without the recipient loading remote
 * images, and from any environment. A PNG: e-mail clients do not draw SVG.
 */
export const MAIL_LOGO: NonNullable<MailContent['attachments']>[number] = {
  filename: 'agenddd-logo.png',
  path: join(import.meta.dirname, 'templates/assets/agenddd-logo.png'),
  contentType: 'image/png',
  cid: 'logo',
};
