import * as fs from "fs/promises";
import * as path from "path";
import { randomBytes } from "crypto";

const ANNOTATIONS_URL = "https://raw.githubusercontent.com/nanos-world/vscode-extension/docgen-output/annotations.lua";
const DOWNLOAD_TIMEOUT = 30 * 1000;

// Published under another ID before go-horse-studios.nanos-world
const DEPRECATED_EXTENSION_ID = "derpius.nanosworld";

// The old extension registered a versioned directory under the VS Code extensions folder
export function libraryPaths(current: string[], directory: string, extensionId: string): string[] {
	const retained = current.filter(entry => {
		const parts = entry.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase().split("/");
		const parent = parts[parts.length - 2] ?? "";
		const legacy = [extensionId, DEPRECATED_EXTENSION_ID].some(id => parent === id ||
			(parent.startsWith(id + "-") && /^\d+\.\d+\.\d+/.test(parent.slice(id.length + 1))));
		return parts[parts.length - 1] !== "emmylua" || !legacy;
	});
	if (!retained.includes(directory)) {
		retained.push(directory);
	}
	return retained;
}

function valid(text: string) {
	return text.startsWith("---@meta") && text.includes("function Player.GetAll()") &&
		text.includes("---@enum ") && text.trimEnd().endsWith("}");
}

async function readCache(file: string) {
	try {
		return await fs.readFile(file, "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") {
			return "";
		}
		throw error;
	}
}

// LuaLS and other windows may read the file at any time, so they never see it half written
async function replaceFile(file: string, text: string) {
	const tmp = file + "." + randomBytes(8).toString("hex") + ".tmp";
	try {
		await fs.writeFile(tmp, text);
		await fs.rename(tmp, file);
	} finally {
		await fs.rm(tmp, { force: true });
	}
}

// Returns whether there is a usable copy from a previous download
export async function prepareLibrary(file: string): Promise<boolean> {
	// LuaLS only watches a library that exists when it loads, so create it before the first download
	await fs.mkdir(path.dirname(file), { recursive: true });
	return valid(await readCache(file));
}

export async function updateLibrary(file: string) {
	const response = await fetch(ANNOTATIONS_URL, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT) });
	if (!response.ok) {
		throw new Error("The server answered with HTTP " + response.status);
	}

	const text = await response.text();
	if (!valid(text)) {
		throw new Error("Incomplete or invalid nanos world annotations");
	}

	// Writing the same content would make LuaLS reload the library
	if (text !== await readCache(file)) {
		await replaceFile(file, text);
	}
}
