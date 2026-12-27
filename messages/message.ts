/**
 * message.ts — what a visitor's message looks like, and the check for it.
 *
 * Used by: server.ts, and MessageForm.astro for the lengths.
 */
export const TEXT_MAX = 2000;
export const SENDER_MAX = 100;

export interface NewMessage {
  text: string;
  /** Who wrote it and how to answer. Free text, may be empty. */
  sender: string;
}

/** The message in a request's JSON body, or null if it isn't a valid one. */
export function parseMessage(body: string): NewMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { text, sender = "" } = data as Record<string, unknown>;
  if (typeof text !== "string" || typeof sender !== "string") return null;
  const message = { text: text.trim(), sender: sender.trim() };
  if (!message.text || message.text.length > TEXT_MAX) return null;
  if (message.sender.length > SENDER_MAX) return null;
  return message;
}
