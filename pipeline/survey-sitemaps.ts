/**
 * Walks the public sitemaps of the approved base portals and lists every URL they publish.
 *
 *   npx tsx pipeline/survey-sitemaps.ts [site ...] [--delay 3000]
 *
 * Output per site: pipeline/data/<site>/sitemap-urls.jsonl ({ url, lastmod, sitemap }).
 * Only sitemap files are read here (no fatwa pages); the same polite rules apply.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { USER_AGENT, sleep } from "./lib/islamqaOrg";

export const BASE_SITES: Record<string, { madhhab: string; sitemaps: string[] }> = {
  "banuri.edu.pk": { madhhab: "hanafi", sitemaps: ["https://www.banuri.edu.pk/sitemap.xml"] },
  "shafifiqh.org": { madhhab: "shafii", sitemaps: ["https://shafifiqh.org/sitemap_index.xml"] },
  "malikimadhab.org": { madhhab: "maliki", sitemaps: ["https://premium.malikimadhab.org/sitemap_index.xml"] },
  "alifta.gov.sa": { madhhab: "hanbali", sitemaps: ["https://alifta.gov.sa/sitemap.xml"] },
  "islamqa.info": { madhhab: "salafi", sitemaps: ["https://islamqa.info/sitemaps/sitemap-index.xml"] },
  "dar-alifta.org": { madhhab: "contemporary", sitemaps: ["https://www.dar-alifta.org/en/sitemap.xml", "https://www.dar-alifta.org/ar/sitemap.xml"] },
  "alorwahalwuthqa.com": { madhhab: "shia", sitemaps: ["https://alorwahalwuthqa.com/sitemap_index.xml"] },
};

const args = process.argv.slice(2);
const di = args.indexOf("--delay");
const DELAY = di >= 0 ? Number(args[di + 1]) : 3000;
const only = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--delay");
const log = (m: string) => console.log(`[${new Date().toISOString()}] ${m}`);

async function getXml(url: string): Promise<string | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 30000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, redirect: "follow", signal: ctl.signal });
    if (res.status !== 200) { log(`  ${url} -> HTTP ${res.status}`); return null; }
    const buf = Buffer.from(await res.arrayBuffer());
    return (url.endsWith(".gz") || (buf[0] === 0x1f && buf[1] === 0x8b) ? gunzipSync(buf) : buf).toString("utf8");
  } catch (e: any) {
    log(`  ${url} -> ${e.message}`);
    return null;
  } finally {
    clearTimeout(t);
  }
}

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/<!\[CDATA\[|\]\]>/g, "").trim();

async function surveySite(site: string) {
  const conf = BASE_SITES[site];
  const queue = [...conf.sitemaps];
  const seen = new Set<string>();
  const urls: { url: string; lastmod?: string; sitemap: string }[] = [];
  while (queue.length) {
    const sm = queue.shift()!;
    if (seen.has(sm)) continue;
    seen.add(sm);
    await sleep(DELAY);
    const xml = await getXml(sm);
    if (!xml) continue;
    if (/<sitemapindex/i.test(xml)) {
      for (const m of xml.matchAll(/<sitemap>[\s\S]*?<loc>([\s\S]*?)<\/loc>/gi)) queue.push(decode(m[1]));
      log(`  index ${sm}: ${queue.length} sitemaps queued`);
    } else {
      let n = 0;
      for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/gi)) {
        const loc = m[1].match(/<loc>([\s\S]*?)<\/loc>/i);
        if (!loc) continue;
        const lastmod = m[1].match(/<lastmod>([\s\S]*?)<\/lastmod>/i)?.[1];
        urls.push({ url: decode(loc[1]), lastmod: lastmod ? decode(lastmod) : undefined, sitemap: sm });
        n++;
      }
      log(`  ${sm}: ${n} urls (total ${urls.length})`);
    }
  }
  const dir = path.join(process.cwd(), "pipeline", "data", site);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "sitemap-urls.jsonl"), urls.map((u) => JSON.stringify(u)).join("\n") + "\n", "utf8");
  log(`${site}: ${urls.length} urls from ${seen.size} sitemap files`);
}

async function main() {
  for (const site of only.length ? only : Object.keys(BASE_SITES)) {
    log(`== ${site}`);
    await surveySite(site);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
