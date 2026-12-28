// @ts-check
import { defineConfig } from 'eslint/config';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default defineConfig(
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**', '.references/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['*.js', '*.ts', 'scripts/*.mjs'],
        },
        // This file is linted under the default project, which carries no Node types, so
        // import.meta.dirname types as `any` here even though it is a real Node 20.11+ API.
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // A check answers what the value is and never throws for it, and what the caller's own code
    // throws passes through: a `catch` would hide a fault of the library as an answer. The one
    // `try` of the source is `host.ts`'s `hostPropertyIfKnown`, which asks the host's regular
    // expressions whether they know a script. It runs the first time `script.ts`'s
    // `hostScripts()` is called, which a check can reach, and its answer is cached; so it catches
    // the host's `SyntaxError` alone and rethrows anything else, and is allowed by a comment at
    // the line.
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TryStatement',
          message: 'No try in a check: a check never catches (the shape, rule 3).',
        },
      ],
    },
  },
  {
    // The generator and its check run under Node and are plain JavaScript.
    files: ['scripts/**'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      globals: {
        Buffer: 'readonly',
        console: 'readonly',
        process: 'readonly',
      },
    },
  },
);
