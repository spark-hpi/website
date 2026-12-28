/**
 * classify.ts — tells attack attempts from ordinary requests, by what they ask for.
 *
 * Both sites are small: nothing on them ends in .php or lives under /wp-admin. Whoever
 * asks for that is a script trying the holes of other software, one site after another.
 */
import { MAKER_NIGHT, type Site } from "./sites.ts";

export const KINDS = {
  injection: "Injected code",
  secrets: "Looking for secrets",
  exploits: "Known security holes",
  login: "Guessing logins",
  spam: "Flooding the message form",
  scanner: "Scanning tools",
} as const;
export type Kind = keyof typeof KINDS;

export interface Request {
  site: Site;
  method: string;
  uri: string;
  status: number;
  userAgent: string;
}

// Code in the address or the browser's name: SQL, scripts, paths out of the site's
// folder, Log4Shell
const INJECTION =
  /\bunion(?:\s|\/\*).{0,40}\bselect\b|\bselect\s.{1,80}\sfrom\b|\b(?:sleep|benchmark|waitfor delay|pg_sleep|extractvalue|updatexml)\s{0,5}\(|'\s{0,5}(?:or|and)\s{1,5}['\d]|<script|<\?php|javascript:|onerror\s{0,5}=|\.\.[/\\]|\$\{(?:jndi|env|lower|upper|::)|\(\)\s{0,5}\{|\/etc\/passwd|\/proc\/self|php:\/\/|\ballow_url_include\b|auto_prepend_file/i;
// Only in the address: a browser's name has things like "; id-ID" in it
const SHELL = /(?:[;|`]|\$\()\s{0,5}(?:wget|curl|cat|sh|bash|nc|ping|rm|chmod)(?:\s|\$\{?IFS)/i;

// Files that hold passwords, keys or a copy of the site, when someone left them there
const SECRETS =
  /\/\.(?!well-known(?:\/|$))[\w-]|\/(?:id_rsa|id_dsa|id_ed25519|credentials|secrets?|passwd|htpasswd|wp-config|web\.config|appsettings|docker-compose|dockerfile|composer|config\.(?:json|ya?ml|js|inc|ini)|env\.(?:js|json)|phpinfo|server-status|backup|dump|database|db)(?:[.\/]|$)|\.(?:env|sql|sqlite3?|bak|old|swp|pem|key|p12|pfx|tar|tgz|gz|rar|7z)$/i;

const EXPLOITS =
  /\.(?:php\d?|phtml|aspx?|jspx?|cgi|do|action|cfm)(?:\/|$)|\/(?:wp-|wordpress|xmlrpc|phpmyadmin|pma|myadmin|adminer|cgi-bin|vendor\/|actuator|solr|jenkins|hudson|manager\/html|owa|ecp|autodiscover|boaform|hnap1|goform|gponform|setup\.cgi|telescope|_ignition|_profiler|console|struts|geoserver|druid|nacos|containers\/json|v2\/_catalog|sdk$|evox|remote\/|dana-na|global-protect|\+cscoe\+|solarwinds|invoker|jmx-console|confluence|drupal|joomla|magento|cpanel|graphql|swagger|api-docs|graphiql)/i;
// Our own pages, which may be about Docker Compose or backups
const OURS = /^\/(?:projects|pages|kart|workshops|events|blog|images|media|_astro|fonts|assets|static|en|de)\//;
// Only Maker Night has an admin
const ADMIN = /^\/(?:admin|administrator|login|signin|user\/login)(?:\/|$)/i;

const TOOLS =
  /sqlmap|nikto|nuclei|nmap|masscan|zgrab|zmap|gobuster|dirbuster|feroxbuster|ffuf|wfuzz|wpscan|acunetix|nessus|openvas|netsparker|burp|hydra|l9explore|l9tcpid|leakix|censys|expanse|shodan|internetmeasurement|project ?discovery|fuzz faster/i;

const BOTS =
  /bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|preview|monitor|uptime|feed|gptbot|claude|perplexity|bytespider|curl|wget|python|go-http|java\/|okhttp|axios|node|libwww|headless|scrapy|httpx|aiohttp|^$/i;

/** The address without its %-codes, also those that hide others (%252e). */
function decoded(uri: string): string {
  for (let i = 0; i < 2; i++) {
    uri = uri.replace(/%([\da-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  }
  return uri.replace(/\+/g, " ");
}

/** What kind of attack attempt a request is, or null for an ordinary one. */
export function kindOf({ site, method, uri, status, userAgent }: Request): Kind | null {
  const text = decoded(uri);
  // Spaces came from a +, which a path may hold (/+CSCOE+/)
  const path = decoded(uri.split("?", 1)[0]).replace(/ /g, "+");
  if (INJECTION.test(text) || SHELL.test(text) || INJECTION.test(userAgent)) return "injection";
  const ours = OURS.test(path) && status < 400;
  if (!ours && SECRETS.test(path)) return "secrets";
  if ((!ours && EXPLOITS.test(path)) || !/^(?:GET|HEAD|POST|OPTIONS)$/.test(method)) {
    return "exploits";
  }
  if (path.startsWith("/api/messages") && status === 429) return "spam";
  if (site === MAKER_NIGHT) {
    // Someone logging in needs a few tries at most; assess.ts looks at how many there are
    if (method === "POST" && path.startsWith("/admin/login")) return "login";
  } else if (ADMIN.test(path)) return "exploits";
  if (TOOLS.test(userAgent)) return "scanner";
  return null;
}

/** Programs instead of people: search engines, link previews, AI crawlers, scripts. */
export const isBot = (userAgent: string) => BOTS.test(userAgent);
