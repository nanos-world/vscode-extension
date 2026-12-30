import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { generateAnnotations, loadDocs } from "../src/main.ts";

test(
	"LuaLS resolves the generated library with its default preload limit",
	{
		skip:
			!process.env.LUALS_BIN &&
			"Set LUALS_BIN to run the LuaLS integration test",
	},
	(t) => {
		const root = mkdtempSync(join(tmpdir(), "nanos-luals-"));
		t.after(() => rmSync(root, { recursive: true, force: true }));
		const library = join(root, "library");
		const workspace = join(root, "workspace");
		mkdirSync(library);
		mkdirSync(workspace);
		const docs = loadDocs(process.env.API_DIR ?? "../docs/src/api");
		writeFileSync(
			join(library, "annotations.lua"),
			generateAnnotations(docs),
		);
		writeFileSync(
			join(workspace, ".luarc.json"),
			JSON.stringify({
				"workspace.library": [library],
				"diagnostics.severity": {
					"undefined-global": "Error",
					"undefined-field": "Error",
					"assign-type-mismatch": "Error",
				},
			}),
		);
		writeFileSync(
			join(workspace, "test.lua"),
			`
local players = Player.GetAll()
for _, player in ipairs(players) do
	print(player:GetName())
end
Prop.Subscribe("NetworkAuthorityChange", function(self, is_network_authority)
	---@type boolean
	local value = is_network_authority
	print(self, value)
end)
Prop.Subscribe("NetworkAuthorityChange", function(self, old_player, new_player)
	-- LuaLS types old_player as the boolean of the client signature, only new_player can be checked
	print(self, old_player, new_player:GetName())
end)
Billboard.Subscribe("Spawn", function(self)
	-- Billboard only has inherited events, self must still be a Billboard
	self:SetMaterial("")
end)

-- The methods added to string work in both call styles, and the native ones keep the LuaLS declaration
local text = ("  a,b  "):Trim():upper()
---@type boolean
local starts = text:StartsWith("A") and string.EndsWith(text, "B")
---@type string[]
local pieces = text:Split(",")
print(starts, pieces, text:Split(), text:ToTable(), ("{1} {2}"):FormatArgs("a", 2), text:find("A"))

-- A variable number of returns, and tables with keys that depend on the asset
local first, second = Blueprint(Vector(), Rotator(), ""):CallBlueprintEvent("")
---@type string
local key = Assets.GetMaps("")[1].key
print(first, second, key, Assets.GetMaps("")[1].author)
return Character.GetPairs()
`,
		);
		execFileSync(
			process.env.LUALS_BIN,
			[
				"--check",
				workspace,
				"--logpath",
				join(root, "logs"),
				"--metapath",
				join(root, "meta"),
			],
			{ stdio: "inherit", timeout: 30000 },
		);
	},
);
