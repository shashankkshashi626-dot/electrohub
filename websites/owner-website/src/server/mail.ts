import "server-only";
import nodemailer from "nodemailer";

/** Sends through any SMTP provider. Without SMTP_URL, development prints the message to the terminal. */
export const mailConfigured = () => !!process.env.SMTP_URL && !!process.env.MAIL_FROM;

export async function sendMail(to: string, subject: string, text: string) {
  if (!mailConfigured()) {
    if (process.env.NODE_ENV !== "production" || process.env.MAIL_TO_CONSOLE === "true")
      console.log(`\n--- Email not sent (SMTP_URL is not set) ---\nTo: ${to}\nSubject: ${subject}\n\n${text}\n---\n`);
    else console.error(`Email "${subject}" was not sent: SMTP_URL and MAIL_FROM are not set.`);
    return false;
  }
  try {
    await nodemailer.createTransport(process.env.SMTP_URL).sendMail({ from: process.env.MAIL_FROM, to, subject, text });
    return true;
  } catch (e) {
    console.error(`Email "${subject}" failed:`, (e as Error).message);
    return false;
  }
}
