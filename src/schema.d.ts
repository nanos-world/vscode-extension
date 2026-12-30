export type Authority =
	| "server"
	| "client"
	| "authority"
	| "both"
	| "network-authority"
	| "both-net-authority-first";

export interface DocDescriptive {
	description?: string;
	description_details?: string;
}

export interface DocAuthority {
	authority: Authority;
}

export interface DocTyped {
	type: string;
	default?: string;
	table_properties?: {
		name: string;
		type: string;
	}[];
}

export interface DocParameter extends DocDescriptive, DocTyped {
	name: string;
}

export interface DocProperty extends DocDescriptive, DocTyped {
	name: string;
}

export interface DocStaticProperty extends DocDescriptive, DocTyped {
	name: string;
	value: string;
}

export interface DocReturn extends DocDescriptive, DocTyped {}

export interface DocFunction extends DocDescriptive, DocAuthority {
	name: string;
	anchor?: string;
	is_native?: boolean;
	parameters?: DocParameter[];
	return?: DocReturn[];
}

export interface DocEvent extends DocDescriptive {
	name: string;
	arguments?: DocParameter[];
	return?: DocReturn[];
}

export interface DocOperator {
	name: string;
	operator: string;
	lhs: string;
	rhs?: string;
	return: string;
}

export interface DocConstructor extends DocDescriptive {
	name?: string;
	parameters: DocParameter[];
}

export interface DocClass extends DocDescriptive, DocAuthority {
	name: string;
	inheritance?: string[];
	constructors?: DocConstructor[];
	functions?: DocFunction[];
	static_functions?: DocFunction[];
	events?: DocEvent[];
	properties?: DocProperty[];
	static_properties?: DocStaticProperty[];
	operators?: DocOperator[];
	staticClass: boolean;
	struct?: boolean;
	standardLibrary?: boolean;
	jsonFileName?: string;
}

export interface DocEnumValue {
	key: string;
	description: string;
	value: string;
}

export interface DocEnum extends DocDescriptive {
	enums: DocEnumValue[];
}

export interface Docs {
	classes: Record<string, DocClass>;
	enums: Record<string, DocEnum>;
}
