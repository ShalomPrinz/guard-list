import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

// Bug-catching only, never style: .claude/hooks/lint.sh runs this on every turn, so type-aware rules
// stay off (tsc owns types and undefined names). A load-bearing unused name takes a `_` prefix.
const unusedVars = {
  args: 'after-used',
  argsIgnorePattern: '^_',
  varsIgnorePattern: '^_',
  caughtErrorsIgnorePattern: '^_',
  destructuredArrayIgnorePattern: '^_',
}

export default [
  { ignores: ['**/node_modules/**', 'dist/**', 'coverage/**', '.vercel/**'] },

  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'no-undef': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
      '@typescript-eslint/no-unused-vars': ['error', unusedVars],
      'no-unused-private-class-members': 'error',
      'no-useless-assignment': 'error',
      'preserve-caught-error': 'off',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  // Only src/services/ talks to the KV client; everything else calls a domain service. Tests may mock it.
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/services/**',
      'src/**/*.test.{ts,tsx}',
      'src/test-setup.ts',
      'src/shared/testing/**',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/cloudStorage', '**/cloudStorage.ts'],
              message:
                'Only src/services/ may import the KV client; call a function in src/services/ instead.',
            },
          ],
        },
      ],
    },
  },
  // Playwright fixtures hand their value to a callback named `use`, which is not React's `use`.
  { files: ['e2e/**'], rules: { 'react-hooks/rules-of-hooks': 'off' } },
]
