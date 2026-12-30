import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { generateAnnotations, loadDocs } from "./main.ts";

const [directory = "../docs/src/api", output = "docs"] = process.argv.slice(2);
const docs = loadDocs(directory);
const annotations = generateAnnotations(docs);
mkdirSync(output, { recursive: true });
writeFileSync(join(output, "annotations.lua"), annotations);
console.log(
	`Generated annotations for ${Object.keys(docs.classes).length} classes and ${Object.keys(docs.enums).length} enums`,
);
