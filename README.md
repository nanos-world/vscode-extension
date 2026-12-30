# nanos world Lua annotations

This branch generates the LuaLS definitions used by the [VS Code extension](https://github.com/nanos-world/vscode-extension/tree/master). The generator reads the Bleeding Edge JSON files listed in `APIFiles.json` and `Enums.json` from a local checkout of [nanos-world/api](https://github.com/nanos-world/api).

## Local development

Use Node.js 24. The default API path is `../docs/src/api`. To use a different checkout, pass its directory as the first argument. The optional second argument is the output directory (default `docs`).

```powershell
npm ci
npm run typecheck
npm start -- ../docs/src/api
npm test
```

For the LuaLS integration test, set `LUALS_BIN` to the path of the Lua Language Server executable. Set `API_DIR` to use a different API checkout in the tests. The test generates its own temporary library.

## Deployment

[Build Documentation](.github/workflows/build-docs.yml) runs on pushes to `docgen`, daily, manually, or when `nanos-world/api` changes (its `update-annotations.yml` starts it with the `VSCODE_EXTENSION_TOKEN` secret, a fine-grained token with **Actions: write** on this repository). It checks out `nanos-world/api@main`, generates the annotations, and verifies Lua syntax, renderer behavior and LuaLS integration before publishing `annotations.lua` to `docgen-output`. Each deployment commit identifies both source revisions. Existing extension installations read that branch directly.
