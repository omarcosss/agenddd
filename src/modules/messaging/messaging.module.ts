import { Module } from '@nestjs/common';
import { NotificationTemplatesService } from './notification-templates.service.js';

/** Generation and storage of message templates. Its HTTP routes live in `TenantsModule`, which owns the tenant context. */
@Module({
  providers: [NotificationTemplatesService],
  exports: [NotificationTemplatesService],
})
export class MessagingModule {}
