import js from "@eslint/js";
import ts from "@typescript-eslint/eslint-plugin";
import globals from "globals";

export default [
    { ignores: ["main.js"] },
    js.configs.recommended,
    ...ts.configs["flat/recommended"],
    {
        languageOptions: { globals: globals.node },
        rules: {
            "no-unused-vars": "off",
            "@typescript-eslint/no-unused-vars": ["error", { args: "none", caughtErrors: "none" }],
            "@typescript-eslint/no-explicit-any": "warn",
            // Error.cause is newer than the plugin's ES2018 build target.
            "preserve-caught-error": "warn",
            "@typescript-eslint/ban-ts-comment": "off",
            "no-prototype-builtins": "off",
            "@typescript-eslint/no-empty-function": "off",
        },
    },
];
