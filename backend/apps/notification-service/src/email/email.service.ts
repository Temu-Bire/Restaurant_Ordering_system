import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { IdentityClient } from '../clients/identity.client.js';
import {
  createEmailProvider,
  type EmailProvider,
} from './email-provider.js';
import { BUILTIN_EMAIL_TEMPLATES, renderEmail, type EmailTemplate } from './email-templates.js';

const RETRY_TICK_MS = 15_000;

/**
 * Sends and retries email notifications (FR-68, FR-71, FR-72).
 *
 * Each notification gets an EMAIL delivery row. Sending is attempted inline;
 * failures are stored with `nextAttemptAt`, and a periodic worker retries them
 * with exponential backoff until EMAIL_MAX_ATTEMPTS is reached.
 */
@Injectable()
export class EmailService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EmailService.name);
  private readonly provider: EmailProvider = createEmailProvider();
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: IdentityClient,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.seedTemplates().catch((err: unknown) => {
      this.logger.warn(`Email template seeding failed: ${err instanceof Error ? err.message : String(err)}`);
    });
    this.timer = setInterval(() => {
      void this.retryFailed().catch((err: unknown) => {
        this.logger.error(
          `Email retry sweep failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      });
    }, RETRY_TICK_MS);
    this.timer.unref?.();
    this.logger.log(`Email delivery provider: ${this.provider.name}`);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async seedTemplates(): Promise<void> {
    for (const [eventType, template] of Object.entries(BUILTIN_EMAIL_TEMPLATES)) {
      await this.prisma.notificationTemplate.upsert({
        where: { eventType_channel: { eventType, channel: 'EMAIL' } },
        update: {},
        create: {
          eventType,
          channel: 'EMAIL',
          titleTemplate: template.subject,
          bodyTemplate: template.text,
          emailSubject: template.subject,
        },
      });
    }
  }

  private async resolveTemplate(notificationType: string): Promise<EmailTemplate | null> {
    try {
      const row = await this.prisma.notificationTemplate.findUnique({
        where: { eventType_channel: { eventType: notificationType, channel: 'EMAIL' } },
      });
      if (row) {
        return { subject: row.emailSubject ?? row.titleTemplate, text: row.bodyTemplate };
      }
    } catch {
      // fall back to built-in templates
    }
    return null;
  }

  async deliver(deliveryId: string): Promise<void> {
    const delivery = await this.prisma.notificationDelivery.findUnique({
      where: { id: deliveryId },
      include: { notification: true },
    });

    if (!delivery || delivery.channel !== 'EMAIL' || delivery.status === 'SENT') {
      return;
    }

    if (process.env.EMAIL_ENABLED === 'false') {
      await this.prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: { status: 'SKIPPED', lastError: 'Email disabled', recipient: null },
      });
      return;
    }

    const recipient =
      delivery.recipient ??
      (await this.identity.getContact(delivery.notification.userId))?.email ??
      null;

    if (!recipient) {
      await this.prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: 'SKIPPED',
          lastError: 'No email address on file',
          sentAt: null,
        },
      });
      return;
    }

    const attempts = delivery.attempts + 1;

    try {
      const template = await this.resolveTemplate(delivery.notification.type);
      const email = renderEmail(delivery.notification, template);
      await this.provider.send({
        to: recipient,
        subject: email.subject,
        text: email.text,
      });

      await this.prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: {
          recipient,
          status: 'SENT',
          attempts,
          sentAt: new Date(),
          nextAttemptAt: null,
          lastError: null,
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const maxAttempts = Number(process.env.EMAIL_MAX_ATTEMPTS ?? 5);
      const delay = Number(process.env.EMAIL_RETRY_DELAY_MS ?? 60_000);
      const exhausted = attempts >= maxAttempts;

      await this.prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: {
          recipient,
          status: 'FAILED',
          attempts,
          lastError: message,
          nextAttemptAt: exhausted
            ? null
            : new Date(Date.now() + delay * Math.max(1, attempts)),
        },
      });

      this.logger.warn(
        `Email delivery ${delivery.id} failed (attempt ${attempts}/${maxAttempts}): ${message}`,
      );
    }
  }

  async retryFailed(): Promise<void> {
    if (process.env.EMAIL_ENABLED === 'false') return;

    const due = await this.prisma.notificationDelivery.findMany({
      where: {
        channel: 'EMAIL',
        status: 'FAILED',
        attempts: { lt: Number(process.env.EMAIL_MAX_ATTEMPTS ?? 5) },
        nextAttemptAt: { lte: new Date() },
      },
      orderBy: { nextAttemptAt: 'asc' },
      take: 25,
      select: { id: true },
    });

    for (const delivery of due) {
      await this.deliver(delivery.id);
    }
  }
}
