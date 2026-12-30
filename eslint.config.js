import parser from "@typescript-eslint/parser";

export default [
	{
		files: ["src/**/*.ts"],
		ignores: ["**/*.d.ts"],
		languageOptions: { parser },
		rules: {
			eqeqeq: "warn",
			"no-throw-literal": "warn",
			semi: "warn",
		},
	},
];
