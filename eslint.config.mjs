import js from '@eslint/js'
import nextPlugin from '@next/eslint-plugin-next'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'

/**
 * Flat ESLint for Scatta (Next).
 * Full `eslint-config-next` pulls `typescript-eslint`, which currently refuses
 * TypeScript 7 — so we compose the Next/React plugins directly and keep design
 * bans here. CI enforcement for colors/native controls is `pnpm design-guard:ci`.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/.next/**',
      '**/dist/**',
      '**/coverage/**',
      'artifacts/**',
      'docs/marketing-site-variants-*/**',
    ],
  },
  js.configs.recommended,
  {
    files: ['apps/web/src/**/*.{js,jsx,ts,tsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        React: 'readonly',
      },
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      react,
      'react-hooks': reactHooks,
      '@next/next': nextPlugin,
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      ...react.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      'react/no-unescaped-entities': 'off',
      'no-undef': 'off',
      'no-unused-vars': 'off',
      'no-redeclare': 'off',
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXOpeningElement[name.name='select']",
          message: 'Use kit Select (`components/ui/select`), not native <select>.',
        },
        {
          selector: "JSXAttribute[name.name='type'][value.value=/^(date|time|datetime-local)$/]",
          message: 'Use kit DateField/TimeField, not native date/time inputs.',
        },
        {
          selector: "CallExpression[callee.object.name='window'][callee.property.name=/^(confirm|alert)$/]",
          message: 'Use kit Modal / toast flows, not window.confirm/alert.',
        },
      ],
    },
  },
]
