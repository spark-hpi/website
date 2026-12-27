/** sites.ts — the sites whose requests we watch. deploy/spark.caddy sends us their log. */
export interface Site {
  host: string;
  /**
   * Whether we may store visitors' addresses. Maker Night's privacy page says that the
   * server stores none, so Caddy already leaves them out of what it sends us.
   */
  addresses: boolean;
}

export const SPARK: Site = { host: "spark-hpi.de", addresses: true };
export const MAKER_NIGHT: Site = { host: "makernight.spark-hpi.de", addresses: false };
export const SITES = [SPARK, MAKER_NIGHT];

export function siteOf(host: string): Site | undefined {
  const name = host.toLowerCase().replace(/:\d+$/, "").replace(/^www\./, "");
  return SITES.find((site) => site.host === name);
}
