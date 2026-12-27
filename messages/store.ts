/** store.ts — the messages in their SQLite file. */
import { DatabaseSync } from "node:sqlite";
import type { NewMessage } from "./message.ts";

export interface Message extends NewMessage {
  id: number;
  createdAt: number;
  read: boolean;
}

export class Store {
  #db: DatabaseSync;

  constructor(path: string) {
    this.#db = new DatabaseSync(path);
    // The public server and the admin each have the file open: wait for the other's write
    this.#db.exec("PRAGMA busy_timeout = 5000");
    this.#db.exec(`CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      text TEXT NOT NULL,
      sender TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      read INTEGER NOT NULL DEFAULT 0
    )`);
  }

  add({ text, sender }: NewMessage, now = Date.now()) {
    this.#db
      .prepare("INSERT INTO messages (text, sender, created_at) VALUES (?, ?, ?)")
      .run(text, sender, now);
  }

  /** Newest first */
  list(limit: number, offset = 0): Message[] {
    return this.#db
      .prepare("SELECT * FROM messages ORDER BY id DESC LIMIT ? OFFSET ?")
      .all(limit, offset)
      .map((row) => ({
        id: Number(row.id),
        text: String(row.text),
        sender: String(row.sender),
        createdAt: Number(row.created_at),
        read: row.read === 1,
      }));
  }

  count(): { total: number; unread: number } {
    const row = this.#db
      .prepare("SELECT count(*) AS total, count(*) FILTER (WHERE read = 0) AS unread FROM messages")
      .get()!;
    return { total: Number(row.total), unread: Number(row.unread) };
  }

  setRead(id: number, read: boolean) {
    this.#db.prepare("UPDATE messages SET read = ? WHERE id = ?").run(read ? 1 : 0, id);
  }

  delete(id: number) {
    this.#db.prepare("DELETE FROM messages WHERE id = ?").run(id);
  }

  close() {
    this.#db.close();
  }
}
