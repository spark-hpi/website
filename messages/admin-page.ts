/** admin-page.ts — the HTML of the admin panel: the list of messages. */
import type { Message } from "./store.ts";

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
/** Everything a visitor wrote goes through this before it reaches the page. */
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ENTITIES[c]);

const time = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Berlin",
});

function senderHtml(sender: string): string {
  if (!sender) return "Anonymous";
  const text = escapeHtml(sender);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sender)
    ? `<a href="mailto:${encodeURIComponent(sender)}">${text}</a>`
    : text;
}

const messageHtml = (m: Message, page: number) => `
<li class="${m.read ? "read" : "unread"}">
  <p class="meta">
    <strong>${senderHtml(m.sender)}</strong>
    <time datetime="${new Date(m.createdAt).toISOString()}">${time.format(m.createdAt)}</time>
    ${m.read ? "" : "<span>New</span>"}
  </p>
  <p class="text">${escapeHtml(m.text)}</p>
  <form method="post" action="/messages/${m.id}?page=${page}">
    <button name="action" value="${m.read ? "unread" : "read"}">Mark as ${m.read ? "unread" : "read"}</button>
    <details>
      <summary>Delete</summary>
      <button name="action" value="delete">Yes, delete it</button>
    </details>
  </form>
</li>`;

export function adminPage(view: {
  messages: Message[];
  total: number;
  unread: number;
  page: number;
  pages: number;
}): string {
  const { messages, total, unread, page, pages } = view;
  const link = (to: number, label: string) =>
    to >= 1 && to <= pages ? `<a href="/?page=${to}">${label}</a>` : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${unread ? `(${unread}) ` : ""}Messages — Spark</title>
<style>
:root { color-scheme: light dark; --bg: light-dark(#d4e3fe, #101010); --fg: light-dark(#11053b, #fff);
  --muted: color-mix(in oklab, var(--fg) 65%, var(--bg)); --rule: color-mix(in oklab, var(--fg) 40%, var(--bg)); }
* { box-sizing: border-box; }
body { margin: 0 auto; max-width: 800px; padding: 24px 16px; background: var(--bg); color: var(--fg);
  font: 16px/1.5 system-ui, sans-serif; }
h1 { margin: 0; font-size: 28px; }
a { color: inherit; }
ul { list-style: none; margin: 24px 0; padding: 0; display: grid; gap: 12px; }
li { border: 1px solid var(--rule); padding: 14px 16px; }
li.unread { border-color: var(--fg); border-left-width: 5px; }
p { margin: 0; }
.meta { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 14px; overflow-wrap: anywhere; }
.meta time, .count { color: var(--muted); }
.text { margin: 8px 0 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
form { display: flex; flex-wrap: wrap; align-items: start; gap: 8px; font-size: 14px; }
button, summary { font: inherit; color: inherit; background: none; border: 1px solid var(--rule);
  padding: 4px 10px; cursor: pointer; }
summary { list-style: none; }
details[open] { display: flex; gap: 8px; }
nav { display: flex; gap: 16px; }
</style>
</head>
<body>
<h1>Messages</h1>
<p class="count">${unread} new, ${total} in total</p>
${messages.length ? `<ul>${messages.map((m) => messageHtml(m, page)).join("")}</ul>` : "<p>Nothing here yet.</p>"}
<nav>${link(page - 1, "← Newer")}${link(page + 1, "Older →")}</nav>
</body>
</html>`;
}
