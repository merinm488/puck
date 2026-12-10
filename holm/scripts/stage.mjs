import { cp, mkdir, rm, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const stage = new URL(".deploy/", root);
const ids = [...new Set((process.env.HOLM_EDITOR_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean))];
if (ids.some((id) => !/^holm_usr_[A-Za-z0-9]+$/.test(id))) throw new Error("Use comma-separated Holm member IDs in HOLM_EDITOR_IDS.");

await rm(stage, { recursive: true, force: true });
await mkdir(stage, { recursive: true });
for (const name of ["web", "api", "holm.json", "holm.symbol.svg"]) {
  await cp(new URL(name, root), new URL(name, stage), { recursive: true });
}
await writeFile(new URL("api/editors.js", stage), "export const editorIds = " + JSON.stringify(ids) + ";\n");
console.log("Staged deployment in holm/.deploy");
