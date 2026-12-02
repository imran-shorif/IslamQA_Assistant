/**
 * Re-parses already downloaded raw HTML (no network) and rebuilds clean/ + manifest.jsonl.
 * Use after improving the parser:
 *
 *   npx tsx pipeline/reparse-islamqa-org.ts
 */
import { readdir, readFile, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { parseFatwaPage, sha256, PARSER_VERSION, type UrlIndexEntry, type FatwaRecord } from "./lib/islamqaOrg";

const DATA_DIR = path.join(process.cwd(), "pipeline", "data", "islamqa.org");
const RAW_DIR = path.join(DATA_DIR, "raw");
const CLEAN_DIR = path.join(DATA_DIR, "clean");

async function readJsonl(file: string): Promise<any[]> {
  try {
    return (await readFile(file, "utf8")).split("\n").filter(Boolean).map((l) => JSON.parse(l));
  } catch {
    return [];
  }
}

async function main() {
  const index: UrlIndexEntry[] = await readJsonl(path.join(DATA_DIR, "url-index.jsonl"));
  const byId = new Map(index.map((e) => [e.fatwaId, e]));
  // Earlier run logs give each page's topic and fetch time
  const previous = [...(await readJsonl(path.join(DATA_DIR, "manifest.jsonl"))), ...(await readJsonl(path.join(DATA_DIR, "failures.jsonl")))];
  const meta = new Map<string, { topic?: string; at?: string }>();
  for (const p of previous) {
    const id = p.fatwaId || String(p.url).match(/\/(\d+)\/[^/]+\/?$/)?.[1];
    if (id) meta.set(id, { topic: p.topic, at: p.fetchedAt || p.at });
  }

  const manifest: string[] = [];
  const failures: string[] = [];
  const methods: Record<string, number> = {};
  for (const file of (await readdir(RAW_DIR)).filter((f) => f.endsWith(".html")).sort()) {
    const fatwaId = file.replace(/\.html$/, "");
    const entry = byId.get(fatwaId);
    const info = meta.get(fatwaId) || {};
    if (!entry) {
      failures.push(JSON.stringify({ fatwaId, reason: "not in URL index" }));
      continue;
    }
    const raw = await readFile(path.join(RAW_DIR, file), "utf8");
    const fetchedAt = info.at || (await stat(path.join(RAW_DIR, file))).mtime.toISOString();
    const parsed = parseFatwaPage(raw, entry);
    if ("reason" in parsed) {
      failures.push(JSON.stringify({ url: entry.url, topic: info.topic, reason: `parse: ${parsed.reason}`, at: fetchedAt }));
      console.log(`FAIL #${fatwaId}: ${parsed.reason}`);
      continue;
    }
    const record: FatwaRecord = { url: entry.url, fetchedAt, rawSha256: sha256(raw), ...parsed.data };
    await writeFile(path.join(CLEAN_DIR, `${fatwaId}.json`), JSON.stringify(record, null, 2), "utf8");
    methods[record.splitMethod] = (methods[record.splitMethod] || 0) + 1;
    manifest.push(
      JSON.stringify({
        url: entry.url,
        fatwaId,
        madhhab: entry.madhhab,
        institution: entry.institution,
        topic: info.topic,
        title: record.title,
        fetchedAt,
        rawSha256: record.rawSha256,
        cleanSha256: record.cleanSha256,
        splitMethod: record.splitMethod,
        originalSourceUrl: record.originalSourceUrl,
        questionChars: record.question.length,
        answerChars: record.answer.length,
      })
    );
    console.log(`OK #${fatwaId} [${record.splitMethod}] ${record.title}`);
  }

  await writeFile(path.join(DATA_DIR, "manifest.jsonl"), manifest.join("\n") + (manifest.length ? "\n" : ""), "utf8");
  await writeFile(path.join(DATA_DIR, "failures.jsonl"), failures.join("\n") + (failures.length ? "\n" : ""), "utf8");
  console.log(`\n${PARSER_VERSION}: ${manifest.length} parsed, ${failures.length} failed. Split methods: ${JSON.stringify(methods)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
