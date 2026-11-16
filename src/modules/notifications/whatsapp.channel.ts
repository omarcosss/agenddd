import { Injectable } from '@nestjs/common';
import {
  ChannelUnavailableError,
  type NotificationChannel,
} from './notification-channel.js';

/**
 * WhatsApp (RF13) has a place in the channel order, but no adapter yet: it
 * needs message templates approved by Meta. Sending fails with a clear
 * error, and the message goes to the next channel of the client's order.
 */
@Injectable()
export class WhatsAppChannel implements NotificationChannel {
  readonly name = 'whatsapp';

  send(): Promise<void> {
    return Promise.reject(new ChannelUnavailableError(this.name));
  }
}
