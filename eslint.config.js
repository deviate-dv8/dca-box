// Guard rails: these rules exist to keep the code readable by someone new to it.
import eslint from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  eslint.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      // Keep functions small enough to read in one screen.
      complexity: ['error', 10],
      'max-depth': ['error', 3],
      'max-params': ['error', 4],
      'max-lines-per-function': ['error', { max: 50, skipBlankLines: true, skipComments: true }],
      // Names say what a value is: no single-letter parameters or variables.
      'id-length': ['error', { min: 2, properties: 'never' }],
      // No clever tricks.
      'no-sequences': 'error', // the comma operator: (a(), b)
      'no-void': 'error',
      'no-nested-ternary': 'error',
      'no-param-reassign': 'error',
      'no-else-return': 'error',
      eqeqeq: 'error',
      curly: ['error', 'multi-line'],
      // Types must say what they mean.
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    // Tests are allowed to be long (one test, many cases); node:test registers
    // tests without being awaited.
    files: ['**/*.test.ts'],
    rules: { 'max-lines-per-function': 'off', '@typescript-eslint/no-floating-promises': 'off' },
  },
  {
    // Config files are plain JS: no type information.
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  prettier,
);
