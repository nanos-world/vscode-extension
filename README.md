# nanos world support for Lua language Server extension

Provides stubs of nanos world's Lua API to the Lua language Server extension.

All stubs are generated automatically from the nanos world [API repository](https://github.com/nanos-world/api) (see `docgen` branch).

![](https://github.com/nanos-world/vscode-extension/blob/master/assets/description/screenshot_01.jpg?raw=true)

![](https://github.com/nanos-world/vscode-extension/blob/master/assets/description/screenshot_02.jpg?raw=true)

![](https://github.com/nanos-world/vscode-extension/blob/master/assets/description/screenshot_03.jpg?raw=true)


## Requirements

https://github.com/LuaLS/lua-language-server


## Updating annotations

The extension downloads the latest definitions every time it starts and keeps a local copy for offline use. Run **nanos world: Update Annotations** from the Command Palette to update without restarting.

The extension adds its library to the user-level `Lua.workspace.library`. If your project overrides that list, add the path shown in the **nanos world Lua** output channel to your project's library list. The extension leaves project settings untouched.

## Development

Use Node.js 24. Run `npm ci` before launching the development host. Run `npm test` for the cache and migration tests.

## Credits

Originally created by [Derpius](https://github.com/Derpius/). Now officially maintained by [nanos world](https://nanos-world.com/).
