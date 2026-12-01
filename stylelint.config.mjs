/** @type {import('stylelint').Config} */
export default {
  extends: ['stylelint-config-standard'],
  ignoreFiles: [
    '**/node_modules/**',
    '**/.next/**',
    'artifacts/**',
    'docs/marketing-site-variants-*/**',
    // Token sources may define raw palette values.
    'docs/brand/tokens.css',
    'apps/web/src/app/globals.css',
  ],
  rules: {
    // Scatta: product CSS must use --sc-* tokens, not raw paints.
    'color-no-hex': true,
    'color-hex-length': null,
    'function-disallowed-list': ['rgb', 'rgba', 'hsl', 'hsla'],
    // Keep noise down for an existing Tailwind/CSS-modules codebase.
    'selector-class-pattern': null,
    'custom-property-pattern': null,
    'keyframes-name-pattern': null,
    'selector-pseudo-class-no-unknown': [
      true,
      { ignorePseudoClasses: ['global', 'local'] },
    ],
    'import-notation': null,
    'at-rule-no-unknown': [
      true,
      {
        ignoreAtRules: [
          'tailwind',
          'apply',
          'layer',
          'config',
          'theme',
          'custom-variant',
          'plugin',
          'source',
        ],
      },
    ],
    'declaration-property-value-no-unknown': null,
    'no-descending-specificity': null,
    'media-feature-range-notation': null,
    'alpha-value-notation': null,
    'color-function-alias-notation': null,
    'color-function-notation': null,
    'hue-degree-notation': null,
    'lightness-notation': null,
    'import-notation': null,
    'property-no-vendor-prefix': null,
    'value-no-vendor-prefix': null,
  },
}
