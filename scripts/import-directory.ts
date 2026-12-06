// Re-runnable: npx tsx scripts/import-directory.ts
// Reads data/agency-directory.csv (the "Directory" sheet) and writes api/src/data/directory.json.
// Routing data (agencies.json, councils.json) is not touched; entries link to rows through "dirId".
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { toDirectory } from "../api/src/data/directoryImport.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const entries = toDirectory(readFileSync(`${root}data/agency-directory.csv`, "utf8"));
writeFileSync(`${root}api/src/data/directory.json`, JSON.stringify(entries, null, 1) + "\n");
const byChannel: Record<string, number> = {};
for (const e of entries) byChannel[e.delivery.channel] = (byChannel[e.delivery.channel] ?? 0) + 1;
console.log(`Wrote ${entries.length} entries to api/src/data/directory.json`, byChannel);
