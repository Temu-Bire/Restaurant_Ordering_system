import { Injectable, Logger } from '@nestjs/common';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailProvider {
  readonly name: string;
  send(message: EmailMessage): Promise<void>;
}

/**
 * Development provider: logs the message instead of sending it. Delivery is
 * still recorded, so the retry/status machinery is exercised end-to-end.
 */
@Injectable()
export class ConsoleEmailProvider implements EmailProvider {
  readonly name = 'console';
  private readonly logger = new Logger(ConsoleEmailProvider.name);

  async send(message: EmailMessage): Promise<void> {
    this.logger.log(
      `[email:console] to=${message.to} subject="${message.subject}" body="${message.text}"`,
    );
  }
}

/**
 * HTTP email provider (Resend/Mailgun-style JSON API).
 * Configure `EMAIL_API_URL` and `EMAIL_API_KEY` to enable.
 */
@Injectable()
export class HttpEmailProvider implements EmailProvider {
  readonly name = 'http';
  private readonly logger = new Logger(HttpEmailProvider.name);

  constructor(
    private readonly url: string,
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    const response = await fetch(this.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      this.logger.warn(`Email provider rejected message: ${error}`);
      throw new Error(`Email provider responded ${response.status}`);
    }
  }
}

export function createEmailProvider(): EmailProvider {
  const url = process.env.EMAIL_API_URL;
  const apiKey = process.env.EMAIL_API_KEY;
  const from = process.env.EMAIL_FROM ?? 'no-reply@ariffood.local';

  if (url && apiKey) {
    return new HttpEmailProvider(url, apiKey, from);
  }
  return new ConsoleEmailProvider();
}
