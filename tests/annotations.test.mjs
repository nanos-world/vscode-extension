import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { libraryPaths, prepareLibrary, updateLibrary } from "../src/annotations.ts";

const sample = "---@meta\nfunction Player.GetAll() end\n---@enum Mode\nMode = { A = 1, }\n";
const newer = sample.replace("A = 1", "A = 2");

async function fixture(t) {
	const root = await fs.mkdtemp(join(tmpdir(), "nanos-annotations-"));
	t.after(() => fs.rm(root, { recursive: true, force: true }));
	const file = join(root, "library", "annotations.lua");
	assert.equal(await prepareLibrary(file), false);
	await fs.writeFile(file, sample);
	return { file, root };
}

test("migrate only old nanos world libraries and keep unrelated paths", () => {
	const id = "go-horse-studios.nanos-world";
	const other = ["./my-library", "/home/user/" + id + "-tools/EmmyLua", "/other/EmmyLua"];
	const current = [...other, "C:\\Extensions\\" + id + "-1.2.1/EmmyLua/", "/ext/" + id + "-1.0.0-linux-x64/EmmyLua",
		"c:\\Extensions\\derpius.nanosworld-1.0.0/EmmyLua/"];
	const result = libraryPaths(Object.freeze(current), "/cache/library", id);
	assert.deepEqual(result, [...other, "/cache/library"]);
	assert.deepEqual(libraryPaths(result, "/cache/library", id), result);
});

test("a restart keeps a valid cache, a missing or damaged one is downloaded again", async t => {
	const { file } = await fixture(t);
	assert.equal(await prepareLibrary(file), true);
	assert.equal(await fs.readFile(file, "utf8"), sample);
	t.mock.method(globalThis, "fetch", async () => new Response(newer));
	for (const damage of [() => fs.rm(file), () => fs.writeFile(file, "truncated")]) {
		await damage();
		assert.equal(await prepareLibrary(file), false);
		await updateLibrary(file);
		assert.equal(await fs.readFile(file, "utf8"), newer);
	}
});

test("an update replaces the file only when the content changed", async t => {
	const { file, root } = await fixture(t);
	t.mock.method(globalThis, "fetch", async () => new Response(newer));
	await updateLibrary(file);
	assert.equal(await fs.readFile(file, "utf8"), newer);
	await fs.utimes(file, 1, 1);
	await updateLibrary(file);
	assert.equal((await fs.stat(file)).mtimeMs, 1000);
	assert.deepEqual(await fs.readdir(join(root, "library")), ["annotations.lua"]);
});

test("network errors and bad responses leave the working file intact", async t => {
	const { file } = await fixture(t);
	const mock = t.mock.method(globalThis, "fetch", async () => { throw new Error("offline"); });
	await assert.rejects(updateLibrary(file), /offline/);
	mock.mock.mockImplementation(async () => new Response(newer, { status: 503 }));
	await assert.rejects(updateLibrary(file), /503/);
	for (const text of ["<html>error</html>", newer.slice(0, -4)]) {
		mock.mock.mockImplementation(async () => new Response(text));
		await assert.rejects(updateLibrary(file), /invalid/);
	}
	assert.equal(await fs.readFile(file, "utf8"), sample);
});
