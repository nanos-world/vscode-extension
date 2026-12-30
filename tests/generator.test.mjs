import assert from "node:assert/strict";
import { test } from "node:test";
import { generateAnnotations, loadDocs } from "../src/main.ts";

const server = {
	name: "Changed",
	authority: "server",
	arguments: [
		{ name: "self", type: "Actor" },
		{ name: "player", type: "Player?" },
	],
};
const client = {
	name: "Changed",
	authority: "client",
	arguments: [
		{ name: "self", type: "Actor" },
		{ name: "active", type: "boolean" },
	],
};

test("inherited events keep every signature, and an event declared by the class replaces them", () => {
	const output = generateAnnotations({
		classes: {
			Actor: { name: "Actor", events: [server, client] },
			Prop: {
				name: "Prop",
				inheritance: ["Actor"],
				events: [{ name: "Other" }],
			},
			Weapon: {
				name: "Weapon",
				inheritance: ["Actor"],
				events: [{ name: "Changed", arguments: [] }],
			},
		},
		enums: {},
	});
	const prop = output.slice(
		output.indexOf("Prop = {}"),
		output.indexOf("Weapon = {}"),
	);
	const weapon = output.slice(output.indexOf("Weapon = {}"));
	const count = (text, signature) =>
		text.split('event_name: "Changed", callback: fun(' + signature + ")")
			.length - 1;
	assert.equal(count(prop, "self: Prop, player?: Player"), 4);
	assert.equal(count(prop, "self: Prop, active: boolean"), 4);
	assert.equal(count(weapon, ""), 4);
	assert.doesNotMatch(weapon, /player|active/);
});

test("enum descriptions retain their last character and link to the matching API version", () => {
	const output = generateAnnotations({
		classes: {},
		enums: {
			Mode: {
				enums: [{ key: "Zoom", value: "1", description: "Zoomed in" }],
			},
		},
	});
	assert.match(output, /Zoom = 1, -- Zoomed in\n/);
	assert.ok(
		output.includes("/docs/next/scripting-reference/glossary/enums#mode"),
	);
});

test("published API shape, ownership links, inheritance and collections", () => {
	const docs = loadDocs(process.env.API_DIR ?? "../docs/src/api");
	const output = generateAnnotations(docs);

	// Installed extensions reject a file without these markers (valid() in src/annotations.ts of the master branch)
	assert.ok(output.startsWith("---@meta"));
	assert.ok(output.includes("function Player.GetAll()"));
	assert.ok(output.includes("---@enum "));
	assert.ok(output.trimEnd().endsWith("}"));

	assert.ok(
		output.includes(
			"self: Character, old_network_authority?: Player, new_network_authority?: Player",
		),
	);
	assert.ok(
		output.includes("self: Character, is_network_authority: boolean"),
	);
	assert.match(
		output,
		/---@return Player\[\].*\nfunction Player\.GetAll\(\)/,
	);
	assert.match(
		output,
		/---@return EntityIterator<Character>.*\nfunction Character\.GetPairs\(\)/,
	);
	assert.match(
		output,
		/---@param \.\.\. any.*\n.*\nfunction string\.FormatArgs\(self, \.\.\.\)/,
	);
	assert.doesNotMatch(output, /@param \.\.\.\?|@return \S*\.\.\.|\.\.\.: /);
	assert.match(
		output,
		/\[Client Side\].*\n---Also available on .*\[Server Side\]<\/b> as <code>Events\.CallRemote\(event_name, player, reliability, \.\.\.\)/,
	);
	assert.match(
		output,
		/\[Server Side\].*\n---Also available on .*\[Client Side\]<\/b> as <code>Entity:CallRemoteEvent\(event_name, reliability, \.\.\.\)/,
	);
	assert.doesNotMatch(output, /function (string[:.]find|math[:.]|table[:.])/);
	assert.ok(output.includes("---@class Character.Inherited : Character"));
	assert.ok(
		output.includes(
			"/docs/next/scripting-reference/classes/base-classes/entity#static-function-getall",
		),
	);
	assert.doesNotMatch(
		output,
		/href="https:\/\/docs\.nanos-world\.com\/docs\/scripting-reference\//,
	);
	assert.equal(generateAnnotations(docs), output);
});
