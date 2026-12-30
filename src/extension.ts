import * as path from "path";
import * as vscode from "vscode";
import { libraryPaths, prepareLibrary, updateLibrary } from "./annotations";

const UPDATE_COMMAND = "nanos-world.updateAnnotations";

async function registerLibrary(context: vscode.ExtensionContext, directory: string) {
	const config = vscode.workspace.getConfiguration("Lua");
	const key = "workspace.library";

	// Never copy a project's library paths into the user's settings
	const current = config.inspect<string[]>(key)?.globalValue ?? [];
	const updated = libraryPaths(current, directory, context.extension.id);
	if (updated.length !== current.length || updated.some((entry, i) => current[i] !== entry)) {
		await config.update(key, updated, vscode.ConfigurationTarget.Global);
	}
}

export async function activate(context: vscode.ExtensionContext) {
	const directory = path.join(context.globalStorageUri.fsPath, "library");
	const file = path.join(directory, "annotations.lua");
	const output = vscode.window.createOutputChannel("nanos world Lua");
	context.subscriptions.push(output);

	const hasLocalCopy = await prepareLibrary(file);
	output.appendLine("Library: " + directory);
	try {
		await registerLibrary(context, directory);
	} catch (error) {
		// VS Code refuses to write a user settings file that has syntax errors or unsaved changes
		void vscode.window.showErrorMessage("Failed to add the nanos world annotations to your settings, fix them and reload the window: " + error);
	}

	context.subscriptions.push(vscode.commands.registerCommand(UPDATE_COMMAND, async () => {
		try {
			await updateLibrary(file);
			void vscode.window.showInformationMessage("nanos world annotations are up to date.");
		} catch (error) {
			void vscode.window.showErrorMessage("Failed to update nanos world annotations: " + error);
		}
	}));

	// Runs in the background, the local copy from the last download works in the meantime
	updateLibrary(file).catch(error => {
		output.appendLine("Failed to update annotations: " + error);
		if (!hasLocalCopy) {
			void vscode.window.showErrorMessage("Failed to download the nanos world annotations, run \"nanos world: Update Annotations\" to try again: " + error);
		}
	});
}
