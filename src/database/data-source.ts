import { DataSource, type DataSourceOptions } from 'typeorm';
import {
  AvailabilityException,
  WorkingHours,
} from '../modules/agenda/agenda.entities.js';
import { RefreshToken } from '../modules/auth/refresh-token.entity.js';
import { Booking } from '../modules/bookings/booking.entity.js';
import { NotificationTemplate } from '../modules/messaging/notification-template.entity.js';
import { Notification } from '../modules/notifications/notification.entity.js';
import { Resource } from '../modules/resources/resource.entity.js';
import {
  ResourceService,
  Service,
} from '../modules/services/service.entity.js';
import { Membership } from '../modules/tenants/membership.entity.js';
import { Tenant } from '../modules/tenants/tenant.entity.js';
import { User } from '../modules/users/user.entity.js';
import { InitialSchema1790000000000 } from './migrations/1790000000000-initial-schema.js';
import { PhoneSignIn1790000002000 } from './migrations/1790000002000-phone-sign-in.js';
import { ToneOfVoiceAndTemplates1790000001000 } from './migrations/1790000001000-tone-of-voice-and-templates.js';

export const entities = [
  Tenant,
  User,
  Membership,
  Resource,
  Service,
  ResourceService,
  WorkingHours,
  AvailabilityException,
  Booking,
  Notification,
  NotificationTemplate,
  RefreshToken,
];

export const migrations = [
  InitialSchema1790000000000,
  ToneOfVoiceAndTemplates1790000001000,
  PhoneSignIn1790000002000,
];

/**
 * What the application's `TypeOrmModule` and the TypeORM CLI share.
 * `synchronize` is never on: the schema only changes through migrations.
 */
export function dataSourceOptions(url: string | undefined): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    entities,
    migrations,
    synchronize: false,
  };
}

// The TypeORM CLI's data source (`pnpm db:migrate`, `pnpm db:migration:*`).
export default new DataSource(dataSourceOptions(process.env.DATABASE_URL));
