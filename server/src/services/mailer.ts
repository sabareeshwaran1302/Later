import nodemailer from 'nodemailer';
import type { AppConfig } from '../config';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  sendMail(message: MailMessage): Promise<void>;
}

export function createMailer(config: AppConfig): Mailer {
  if (config.emailTransport === 'smtp' && config.smtp) {
    const smtp = config.smtp;
    const transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
    });
    return {
      async sendMail(message) {
        await transport.sendMail({ from: smtp.from, ...message });
      },
    };
  }

  const transport = nodemailer.createTransport({ jsonTransport: true });
  return {
    async sendMail(message) {
      await transport.sendMail({ from: 'Later <later@example.com>', ...message });
      if (config.env !== 'test') {
        console.log(`[email] ${message.subject} -> ${message.to}`);
      }
    },
  };
}
