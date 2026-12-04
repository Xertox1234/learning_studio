import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import tseslint from 'typescript-eslint'

// Rule carried over from the old .eslintrc.json: keep secrets out of console.log.
const noSensitiveLogging = [
  'error',
  {
    selector:
      "CallExpression[callee.object.name='console'][callee.property.name='log'] Literal[value=/token|auth|password|secret/i]",
    message: 'Avoid logging sensitive information like tokens, auth data, passwords, or secrets',
  },
  {
    selector:
      "CallExpression[callee.object.name='console'][callee.property.name='log'] BinaryExpression[left.name=/token|auth|password|secret/i]",
    message: 'Avoid logging sensitive information like tokens, auth data, passwords, or secrets',
  },
]

export default defineConfig([
  globalIgnores(['dist', 'coverage', 'playwright-report', 'test-results']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // JSX component names and _prefixed names count as used.
      'no-unused-vars': ['warn', { varsIgnorePattern: '^[A-Z_]', argsIgnorePattern: '^_' }],
      // Existing debt, never linted before this config. Warnings for now; fix, then raise to error.
      'no-case-declarations': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-refresh/only-export-components': 'warn',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-restricted-syntax': noSensitiveLogging,
    },
  },
  // TypeScript. typescript-eslint 8.x supports ESLint 10 and TypeScript up to
  // 6.0.x; TypeScript is pinned to ~6.0 in package.json for that reason.
  // Type errors are tsc's job (`npm run type-check`); these rules are the
  // lint-only ones, so no tsconfig is loaded here.
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
    },
    rules: {
      // TypeScript resolves names itself; the base rules misfire on types.
      'no-undef': 'off',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { varsIgnorePattern: '^_', argsIgnorePattern: '^_' },
      ],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-restricted-syntax': noSensitiveLogging,
    },
  },
  // The forum UI is carried over from plant_id_community's web app and keeps
  // that project's lint settings, so it can be updated from its source.
  {
    files: ['src/forum/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { varsIgnorePattern: '^[A-Z_]', argsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      // Fetching inside an effect is that codebase's deliberate pattern.
      'react-hooks/set-state-in-effect': 'off',
      'no-console': 'error',
    },
  },
  // Config files, tests and e2e specs run in Node.
  {
    files: [
      '*.config.js',
      '**/*.test.{js,jsx,ts,tsx}',
      '**/*.spec.{js,jsx,ts,tsx}',
      'tests/**/*.{js,jsx}',
      'e2e-tests/**/*.{js,jsx}',
    ],
    languageOptions: { globals: { ...globals.browser, ...globals.node, ...globals.vitest } },
    rules: { 'no-console': 'off' },
  },
])
