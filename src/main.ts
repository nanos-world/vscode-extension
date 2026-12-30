import { readFileSync } from "node:fs";
import { join } from "node:path";

import type {
	Authority,
	Docs,
	DocClass,
	DocFunction,
	DocParameter,
	DocReturn,
	DocEnumValue,
	DocDescriptive,
	DocTyped,
	DocConstructor,
} from "./schema.d.ts";

// Path category constants for class types
const PATH_CATEGORIES = {
	CLASSES: "Classes",
	STATIC_CLASSES: "StaticClasses",
	STRUCTS: "Structs",
	UTILITY_CLASSES: "UtilityClasses",
	STANDARD_LIBRARIES: "StandardLibraries",
} as const;

const ENUMS_FILE = "Enums.json";

type PathCategory = (typeof PATH_CATEGORIES)[keyof typeof PATH_CATEGORIES];

/**
 * Determines the category of a JSON file path for classification purposes.
 * @returns The category name, or null if not a class-like file
 */
function getPathCategory(path: string): PathCategory | null {
	for (const category of Object.values(PATH_CATEGORIES)) {
		if (path.startsWith(category)) {
			return category;
		}
	}
	return null;
}

const DOCS_BASE_URL =
	"https://docs.nanos-world.com/docs/next/scripting-reference/";

const DOCS_FOLDERS: Record<PathCategory, string> = {
	[PATH_CATEGORIES.CLASSES]: "classes",
	[PATH_CATEGORIES.STATIC_CLASSES]: "static-classes",
	[PATH_CATEGORIES.STRUCTS]: "structs",
	[PATH_CATEGORIES.UTILITY_CLASSES]: "utility-libraries",
	[PATH_CATEGORIES.STANDARD_LIBRARIES]: "standard-libraries",
};

const BASE_CLASSES_PATH_PREFIX = `${PATH_CATEGORIES.CLASSES}/Base`;

const ENUMS_DOCS_FOLDER = "glossary";

function getDocsFolder(jsonFileName: string): string {
	if (jsonFileName === ENUMS_FILE) {
		return ENUMS_DOCS_FOLDER;
	}

	const folder =
		DOCS_FOLDERS[getPathCategory(jsonFileName) ?? PATH_CATEGORIES.CLASSES];
	return jsonFileName.startsWith(BASE_CLASSES_PATH_PREFIX)
		? `${folder}/base-classes`
		: folder;
}

function generateDocsUrl(
	jsonFileName: string,
	page: string,
	anchor?: string,
): string {
	return `${DOCS_BASE_URL}${getDocsFolder(jsonFileName)}/${page.toLowerCase()}${
		anchor === undefined ? "" : `#${anchor}`
	}`;
}

function generateDocsLink(
	jsonFileName: string,
	page: string,
	anchor?: string,
): string {
	return `<a href="${generateDocsUrl(jsonFileName, page, anchor)}">docs</a>`;
}

function getConstructorAnchor(constructor: DocConstructor): string {
	if (constructor.name === undefined) {
		return "constructors";
	}
	return `constructor-${constructor.name.toLowerCase().replaceAll(" ", "-")}`;
}

function generateConstructorLinks(jsonFileName: string, cls: DocClass): string {
	if (!cls.constructors?.length) return "";

	const links = cls.constructors
		.map(
			(constructor) =>
				`<a href="${generateDocsUrl(
					jsonFileName,
					cls.name,
					getConstructorAnchor(constructor),
				)}">${constructor.name ?? "Constructor"}</a>`,
		)
		.join(", ");

	return `\n---<b>Constructors:</b> ${links}`;
}

const RAW_ASSETS_BASE_URL =
	"https://raw.github.com/nanos-world/vscode-extension/master/assets/";
function generateAuthorityString(authority: Authority) {
	switch (authority) {
		case "server":
			return `<img src="${RAW_ASSETS_BASE_URL}server-only.png" height="21"> <b>[Server Side]</b>`;
		case "client":
			return `<img src="${RAW_ASSETS_BASE_URL}client-only.png" height="21"> <b>[Client Side]</b>`;
		case "authority":
			return `<img src="${RAW_ASSETS_BASE_URL}authority-only.png" height="21"> <b>[Authority Side]</b>`;
		case "network-authority":
			return `<img src="${RAW_ASSETS_BASE_URL}network-authority.png" height="21"> <b>[Network Authority]</b>`;
		case "both-net-authority-first":
			return `<img src="${RAW_ASSETS_BASE_URL}both-net-authority-first.png" height="21"> <b>[Both Sides (Network Authority First)]</b>`;
		//case "both":
		default:
			return `<img src="${RAW_ASSETS_BASE_URL}both.png" height="21"> <b>[Client/Server Side]</b>`;
	}
}

const OPERATORS = {
	__unm: "unm",
	__bnot: "bnot",
	__len: "len",
	__add: "add",
	__sub: "sub",
	__mul: "mul",
	__div: "div",
	__mod: "mod",
	__pow: "pow",
	__idiv: "idiv",
	__band: "band",
	__bor: "bor",
	__bxor: "bxor",
	__shl: "shl",
	__shr: "shr",
	__concat: "concat",
	__call: "call",
};

function generateDocstring(obj: DocDescriptive): string {
	const docstring = [obj.description, obj.description_details]
		.filter(Boolean)
		.join("<br/><br/>");
	return docstring.replaceAll("\r\n", "\n").replaceAll("\n", "<br>");
}

function generateInlineDocstring(descriptive: DocDescriptive): string {
	let docstring = generateDocstring(descriptive);
	return docstring.length > 0 ? `@${docstring}` : "";
}

function generateParamDocstring(param: DocParameter): string {
	let docstring = generateInlineDocstring(param);
	if (param.default !== undefined) {
		const defaultValue =
			param.default.length === 0
				? '""'
				: param.default
						.replaceAll("\r\n", "\n")
						.replaceAll("\n", "\n--- ");
		docstring += `${docstring.length > 0 ? " " : "@"}(Default: ${defaultValue})`;
	}
	return docstring;
}

interface LuaType {
	name: string;
	array: boolean;
}

class ComplexType {
	public optional: boolean = false;
	public typenames: LuaType[] = [];

	private mapTypename(name: string) {
		if (name.endsWith("Path")) {
			return "string";
		}

		switch (name) {
			case "float":
				return "number";
			default:
				return name;
		}
	}

	public toString = (): string => {
		let ret = "";
		this.typenames.forEach((type) => {
			ret += this.mapTypename(type.name);
			if (type.array) ret += "[]";
			ret += "|";
		});
		ret = ret.slice(0, -1);
		return ret;
	};
}

function generateType(typed: DocTyped): ComplexType {
	let complexType = new ComplexType();

	let typeString = typed.type;
	if (typeString.endsWith("?")) {
		complexType.optional = true;
		typeString = typeString.slice(0, -1);
	} else if (typed.default !== undefined) {
		complexType.optional = true;
	}

	if (typed.table_properties === undefined) {
		typeString.split("|").forEach((typename) => {
			let type: LuaType = {
				name: typename,
				array: false,
			};

			if (type.name.endsWith("[]")) {
				type.array = true;
				type.name = type.name.slice(0, -2);
			}

			complexType.typenames.push(type);
		});
	} else {
		complexType.typenames.push({
			name: `{ ${typed.table_properties
				.map(
					(prop) =>
						// LuaLS has no "..." field, any other key is written as [string]
						`${prop.name === "..." ? "[string]" : prop.name}: ${generateType(
							{
								type: prop.type,
							},
						).toString()}`,
				)
				.join(", ")} }`,
			array: typeString.endsWith("[]"),
		});
	}

	return complexType;
}

function generateReturns(rets?: DocReturn[]): string {
	if (rets === undefined) return "";
	return rets
		.map((ret) => {
			// LuaLS expects "any ..." for a variable number of returns, not "any..."
			if (ret.type.endsWith("...")) {
				return `\n---@return ${ret.type.slice(0, -3)} ... ${generateInlineDocstring(ret)}`;
			}

			const type = generateType(ret);
			return `\n---@return ${type.toString() + (type.optional ? "?" : "")} ${generateInlineDocstring(ret)}`;
		})
		.join("");
}

// This can be refactored out once the overload rework on the language server is done
function generateInlineReturns(
	rets?: DocReturn[],
	areAllOptional?: boolean,
): string {
	if (rets === undefined) return "";
	return (
		": " +
		rets
			.map((ret) => {
				const type = generateType(ret);
				return (
					type.toString() +
					(areAllOptional || type.optional ? "?" : "")
				);
			})
			.join(", ")
	);
}

function generateParams(params?: DocParameter[]): {
	string: string;
	names: string;
} {
	let ret = { string: "", names: "" };
	if (params === undefined) return ret;

	params.forEach(function (param) {
		param.name = param.name ?? "missing_name";

		// The API marks varargs in the type, e.g. "any..."
		if (param.type.endsWith("...")) {
			param.name = "...";
			param.type = param.type.slice(0, -3);
		}
		param.name = param.name.replaceAll("/", "_"); // bug-fix until Syed gives us more definite answer...

		const type = generateType(param);
		ret.string += `\n---@param ${param.name}${
			type.optional ? "?" : ""
		} ${type.toString()} ${generateParamDocstring(param)}`;
		ret.names += param.name + ", ";
	});

	ret.names = ret.names.slice(0, -2);
	return ret;
}

function generateInlineParams(params: DocParameter[]): string {
	return params
		.map((param) => {
			param.name = param.name ?? "missing_name";
			const type = generateType(param);
			return `${param.name}${
				type.optional ? "?" : ""
			}: ${type.toString()}`;
		})
		.join(", ");
}

// While a call is incomplete LuaLS shows only one of the signatures, so each one points to the others
function generateOtherSides(
	fun: DocFunction,
	accessor: string,
	siblings: DocFunction[],
): string {
	return siblings
		.filter((other) => other !== fun && other.name === fun.name)
		.map(
			(other) =>
				`\n---Also available on ${generateAuthorityString(other.authority)} as <code>${accessor}${other.name}(${generateParams(other.parameters).names})</code><br/>`,
		)
		.join("");
}

function generateFunction(
	jsonFileName: string,
	fun: DocFunction,
	className: string,
	accessor: string = "",
	isStatic: boolean = false,
	siblings: DocFunction[] = [],
): string {
	const params = generateParams(fun.parameters);
	return `

---${generateAuthorityString(fun.authority)}${generateOtherSides(fun, accessor, siblings)}
---${generateDocsLink(jsonFileName, className, `${isStatic ? "static-function" : "function"}-${fun.anchor ?? fun.name.toLowerCase()}`)}
---
---${generateDocstring(fun)}${params.string}${generateReturns(fun.return)}
function ${accessor}${fun.name}(${params.names}) end`;
}

function generateConstructor(
	constructor: DocConstructor,
	className: string,
): string {
	const params = generateInlineParams(constructor.parameters);
	return `\n---@overload fun(${params}): ${className}`;
}

const INHERITING_SYSTEM_URL =
	"https://docs.nanos-world.com/docs/next/core-concepts/scripting/inheriting-classes";

interface StaticFunctionSource {
	fun: DocFunction;
	owner: DocClass;
}

function getClassHierarchy(
	classes: Record<string, DocClass>,
	cls: DocClass,
	visited = new Set<string>(),
): DocClass[] {
	if (visited.has(cls.name)) return [];
	visited.add(cls.name);

	return [
		cls,
		...(cls.inheritance ?? []).flatMap((name) =>
			classes[name] === undefined
				? []
				: getClassHierarchy(classes, classes[name], visited),
		),
	];
}

/**
 * Finds a static function this class exposes, either declared on
 * itself or picked up from one of its parents.
 */
function findStaticFunction(
	classes: Record<string, DocClass>,
	cls: DocClass,
	name: string,
): StaticFunctionSource | undefined {
	if (cls.staticClass || cls.struct) return undefined;

	for (const candidate of getClassHierarchy(classes, cls)) {
		const fun = candidate?.static_functions?.find(
			(fun) => fun.name === name,
		);
		if (fun !== undefined) {
			return { fun, owner: candidate };
		}
	}

	return undefined;
}

// Collection values belong to the class the method is called on, even when
// the method itself is inherited from Entity.
function findEntityCollections(
	classes: Record<string, DocClass>,
	cls: DocClass,
): StaticFunctionSource[] {
	if (cls.staticClass || cls.struct) return [];
	if (
		!getClassHierarchy(classes, cls).some(
			(parent) => parent.name === "Entity",
		)
	) {
		return [];
	}

	return ["GetAll", "GetPairs"].flatMap((name) => {
		const source = findStaticFunction(classes, cls, name);
		return source === undefined ? [] : [source];
	});
}

function generateCollectionFunction(
	collection: StaticFunctionSource,
	cls: DocClass,
): string {
	const { fun, owner } = collection;
	const type =
		fun.name === "GetAll" ? `${cls.name}[]` : `EntityIterator<${cls.name}>`;

	return generateFunction(
		owner.jsonFileName ?? owner.name,
		{
			...fun,
			return: [
				{ ...fun.return?.[0], type },
				...(fun.return?.slice(1) ?? []),
			],
		},
		owner.name,
		`${cls.name}.`,
		true,
	);
}

/**
 * Redeclares `Inherit` on the class itself so it returns the class type instead
 * of the generic `table` from the parent declaration. Without this, `self` in an
 * inherited Class' methods is untyped and `self.Super` resolves to nothing.
 *
 * The return type is a subtype rather than the class itself, so that custom
 * fields and methods can still be freely added to the inherited Class table
 * without tripping the `inject-field`/`undefined-field` diagnostics.
 */
function generateInheritFunction(
	inherit: StaticFunctionSource,
	cls: DocClass,
): string {
	const { fun, owner } = inherit;
	const params = generateParams(fun.parameters);
	const inheritedType = `${cls.name}.Inherited`;

	return `

---A Class created from <code>${cls.name}.Inherit()</code> (see the <a href="${INHERITING_SYSTEM_URL}">Inheriting System</a>)
---@class ${inheritedType} : ${cls.name}
---@field [string] any @Custom values and methods declared on the inherited Class

---${generateAuthorityString(fun.authority)}
---${generateDocsLink(owner.jsonFileName ?? owner.name, owner.name, "static-function-inherit")}
---
---${generateDocstring(fun)}${params.string}
---@return ${inheritedType} @The new Class table, inheriting from ${cls.name}
function ${cls.name}.Inherit(${params.names}) end`;
}

function generateConstructorFunction(
	jsonFileName: string,
	constructors: DocConstructor[],
	cls: DocClass,
): string {
	// Extra constructors become overloads; colon-methods need an explicit `self`
	const overloads = constructors
		.slice(1)
		.map(
			(constructor) =>
				`\n---@overload fun(self: ${cls.name}, ${generateInlineParams(
					constructor.parameters,
				)})`,
		)
		.join("");

	const constructor = constructors[0];
	const params = generateParams(constructor.parameters);
	const docstring =
		generateDocstring(constructor) ||
		`Calls the original ${cls.name} Constructor. Call this from an inherited Class' <code>Constructor</code> through <code>self.Super:Constructor(...)</code>. See the <a href="${INHERITING_SYSTEM_URL}">Inheriting System</a>`;

	return `

---${generateAuthorityString(cls.authority)}
---${generateDocsLink(jsonFileName, cls.name, getConstructorAnchor(constructor))}
---
---${docstring}${params.string}${overloads}
function ${cls.name}:Constructor(${params.names}) end`;
}

function generateClassAnnotations(
	jsonFileName: string,
	classes: Record<string, DocClass>,
	cls: DocClass,
): string {
	let inheritance = "";
	if (cls.inheritance !== undefined) {
		inheritance = ` : ${cls.inheritance.join(", ")}`;
	}

	const inherit = findStaticFunction(classes, cls, "Inherit");
	const isInheritable = inherit !== undefined;
	const collections = findEntityCollections(classes, cls);

	const constructors =
		cls.constructors?.reduce(
			(prev, constructor) =>
				prev + generateConstructor(constructor, cls.name),
			"",
		) ?? "";

	let staticFunctions = "";
	if (cls.static_functions !== undefined) {
		const siblings = cls.static_functions;
		[...siblings]
			.sort((a, b) => a.name.localeCompare(b.name))
			.forEach((fun) => {
				if (
					(fun.name === "Subscribe" || fun.name === "Unsubscribe") &&
					cls.name !== "Events"
				) {
					return;
				}

				// Redeclared below with the class as its return type
				if (fun.name === "Inherit" && inherit?.owner === cls) {
					return;
				}
				if (collections.some((source) => source.fun === fun)) {
					return;
				}

				staticFunctions += generateFunction(
					jsonFileName,
					fun,
					cls.name,
					`${cls.name}.`,
					true,
					siblings,
				);
			});
	}

	let functions = "";
	if (cls.functions !== undefined) {
		const siblings = cls.functions;
		[...siblings]
			.sort((a, b) => a.name.localeCompare(b.name))
			.forEach((fun) => {
				if (
					(fun.name === "Subscribe" || fun.name === "Unsubscribe") &&
					cls.name !== "Events"
				) {
					return;
				}

				functions += generateFunction(
					jsonFileName,
					fun,
					cls.name,
					`${cls.name}:`,
					false,
					siblings,
				);
			});
	}

	let events = "";

	// An event declared by the class replaces the inherited one with the same name
	const ownEvents = cls.events ?? [];
	const inheritedEvents = (cls.inheritance ?? [])
		.flatMap((name) => classes[name].events ?? [])
		.filter((event) => !ownEvents.some((own) => own.name === event.name));
	const allEvents = [...inheritedEvents, ...ownEvents];

	if (allEvents.length > 0) {
		let subOverloadsSelf = "";
		let unsubOverloadsSelf = "";
		let subOverloads = "";
		let unsubOverloads = "";

		// LuaLS types each callback parameter from the first overload that has that position, so shorter signatures go first or they would never be used
		allEvents
			.sort(
				(a, b) =>
					a.name.localeCompare(b.name) ||
					(a.arguments?.length ?? 0) - (b.arguments?.length ?? 0),
			)
			.forEach((event) => {
				let callbackSig = "";
				if (event.arguments !== undefined) {
					callbackSig = event.arguments
						.map((param, idx) => {
							const type = generateType(param);
							return `${param.name}${type.optional ? "?" : ""}: ${
								idx !== 0 || param.name !== "self"
									? type.toString()
									: cls.name
							}`;
						})
						.join(", ");
				}
				callbackSig = `fun(${callbackSig})${generateInlineReturns(
					event.return,
					true,
				)}`;

				subOverloadsSelf += `\n---@overload fun(self: ${cls.name}, event_name: "${
					event.name
				}", callback: ${callbackSig}): ${callbackSig} ${generateInlineDocstring(
					event,
				)}`;

				subOverloads += `\n---@overload fun(event_name: "${
					event.name
				}", callback: ${callbackSig}): ${callbackSig} ${generateInlineDocstring(
					event,
				)}`;

				unsubOverloadsSelf += `\n---@overload fun(self: ${cls.name}, event_name: "${
					event.name
				}", callback: ${callbackSig}) ${generateInlineDocstring(event)}`;

				unsubOverloads += `\n---@overload fun(event_name: "${
					event.name
				}", callback: ${callbackSig}) ${generateInlineDocstring(event)}`;
			});

		events = `

${
	!cls.staticClass
		? `
---Subscribe to an event
---@param event_name string @Name of the event to subscribe to
---@param callback function @Function to call when the event is triggered
---@return function @The callback function passed${subOverloads}
function ${cls.name}.Subscribe(event_name, callback) end
`
		: ""
}

---Subscribe to an event
---@param event_name string @Name of the event to subscribe to
---@param callback function @Function to call when the event is triggered
---@return function @The callback function passed${cls.staticClass ? subOverloads : subOverloadsSelf}
function ${cls.name}${
			cls.staticClass ? "." : ":"
		}Subscribe(event_name, callback) end

---Unsubscribe from an event
---@param event_name string @Name of the event to unsubscribe from
---@param callback? function @Optional callback to unsubscribe (if no callback is passed then all callbacks in this Package will be unsubscribed from this event)${cls.staticClass ? unsubOverloads : unsubOverloadsSelf}
function ${cls.name}${
			cls.staticClass ? "." : ":"
		}Unsubscribe(event_name, callback) end

${
	!cls.staticClass
		? `
---Unsubscribe from an event
---@param event_name string @Name of the event to unsubscribe from
---@param callback? function @Optional callback to unsubscribe (if no callback is passed then all callbacks in this Package will be unsubscribed from this event)${unsubOverloads}
function ${cls.name}.Unsubscribe(event_name, callback) end
`
		: ""
}`;
	}

	let fields = !isInheritable
		? ""
		: `\n---@field Super ${cls.name} @Access to the original/native ${cls.name} methods from within an inherited Class (see the <a href="${INHERITING_SYSTEM_URL}">Inheriting System</a>)`;

	if (cls.properties !== undefined) {
		[...cls.properties]
			.sort((a, b) => a.name.localeCompare(b.name))
			.forEach((prop) => {
				fields += `\n---@field ${prop.name} ${generateType(
					prop,
				).toString()} ${generateInlineDocstring(prop)}`;
			});
	}

	const staticFields = cls.static_properties?.length
		? `\n${cls.static_properties.map((field) => `${cls.name}.${field.name} = ${field.value}`).join("\n")}`
		: "";

	let operators = "";
	if (cls.operators !== undefined) {
		[...cls.operators]
			.sort((a, b) => a.operator.localeCompare(b.operator))
			.filter((op) => op.operator in OPERATORS)
			.forEach((op) => {
				const rhs = op.rhs
					? `(${generateType({ type: op.rhs }).toString()})`
					: "";
				operators += `\n---@operator ${
					OPERATORS[op.operator as keyof typeof OPERATORS]
				}${rhs}: ${generateType({ type: op.return }).toString()}`;
			});
	}

	const constructorFunction =
		!isInheritable || !cls.constructors?.length
			? ""
			: generateConstructorFunction(jsonFileName, cls.constructors, cls);

	const inheritFunction = !isInheritable
		? ""
		: generateInheritFunction(inherit, cls);
	const collectionFunctions = collections
		.map((source) => generateCollectionFunction(source, cls))
		.join("");

	return `

---${generateAuthorityString(cls.authority)}
---${generateDocsLink(jsonFileName, cls.name)}${generateConstructorLinks(jsonFileName, cls)}
---
---${generateDocstring(cls)}
---@class ${cls.name}${inheritance}${fields}${operators}${constructors}
${cls.name} = {}${staticFields}${constructorFunction}${inheritFunction}${collectionFunctions}${staticFunctions}${functions}${events}`;
}

// LuaLS already declares the native Lua functions, only the ones added by nanos world are missing
function generateStandardLibraryAnnotations(
	jsonFileName: string,
	library: DocClass,
): string {
	return (library.functions ?? [])
		.filter((fun) => !fun.is_native)
		.sort((a, b) => a.name.localeCompare(b.name))
		.map((fun) => {
			// LuaLS types an implicit self as stringlib and warns on every call, so it is declared as a parameter like in the native functions
			const self = { name: "self", type: library.name };
			return generateFunction(
				jsonFileName,
				{ ...fun, parameters: [self, ...(fun.parameters ?? [])] },
				library.name,
				`${library.name}.`,
			);
		})
		.join("");
}

function generateEnum(name: string, values: DocEnumValue[]): string {
	let valuesString = "";
	values.forEach((value) => {
		valuesString += `\n    ${value.key} = ${value.value},${value.description ? ` -- ${value.description}` : ""}`;
	});

	return `

---${generateDocsLink(ENUMS_FILE, "enums", name.toLowerCase())}
---@enum ${name}
${name} = {${valuesString}
}`;
}

export function loadDocs(directory: string): Docs {
	const read = (file: string) =>
		JSON.parse(readFileSync(join(directory, file), "utf8"));
	const manifest = read("APIFiles.json");
	const docs: Docs = { classes: {}, enums: read(ENUMS_FILE) };

	for (const category of Object.values(PATH_CATEGORIES)) {
		for (const [name, file] of Object.entries<string>(manifest[category])) {
			const jsonFileName = `${category}/${file}`;
			const cls: DocClass = read(jsonFileName);
			if (cls.name !== name || docs.classes[name]) {
				throw new Error(
					`Invalid or duplicate class ${name} in ${jsonFileName}`,
				);
			}
			cls.jsonFileName = jsonFileName;
			cls.staticClass =
				category === PATH_CATEGORIES.STATIC_CLASSES ||
				category === PATH_CATEGORIES.UTILITY_CLASSES;
			cls.struct = category === PATH_CATEGORIES.STRUCTS;
			cls.standardLibrary =
				category === PATH_CATEGORIES.STANDARD_LIBRARIES;
			docs.classes[name] = cls;
		}
	}

	return docs;
}

export function generateAnnotations(docs: Docs): string {
	let output = `---@meta

---Models the values yielded by pairs(Class.GetPairs()).
---The engine returns a pairs-compatible proxy, not a copy of the entities table.
---@class EntityIterator<T>: { [any]: T }`;

	Object.entries(docs.classes)
		.sort(([aName], [bName]) => aName.localeCompare(bName))
		.forEach(([name, cls]) => {
			const jsonFileName = cls.jsonFileName ?? name;
			output += cls.standardLibrary
				? generateStandardLibraryAnnotations(jsonFileName, cls)
				: generateClassAnnotations(jsonFileName, docs.classes, cls);
		});

	Object.entries(docs.enums)
		.sort(([aName], [bName]) => aName.localeCompare(bName))
		.forEach(([name, { enums: values }]) => {
			if (!values || values.length === 0) return;
			const sortedValues = [...values].sort((a, b) =>
				a.key.localeCompare(b.key),
			);
			output += generateEnum(name, sortedValues);
		});

	return output;
}
