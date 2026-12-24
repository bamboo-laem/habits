import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['server', 'dist', 'dev-dist', 'playwright-report', 'test-results', '**/.wrangler'] },
  js.configs.recommended,
  { files: ['scripts/**'], languageOptions: { globals: { Buffer: 'readonly' } } },
  {
    files: ['prototypes/**'],
    languageOptions: {
      globals: Object.fromEntries(
        ['document', 'location', 'matchMedia', 'addEventListener', 'setTimeout', 'clearTimeout',
          'requestAnimationFrame', 'getComputedStyle', 'ResizeObserver', 'performance'].map((name) => [name, 'readonly']),
      ),
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeChecked, reactHooks.configs.flat['recommended-latest']],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
      'no-restricted-syntax': ['error', {
        selector: 'Literal[value=/^#[0-9a-f]{3,8}$/i]',
        message: 'Put colors in src/theme/tokens.css and use the variable.',
      }],
    },
  },
  { files: ['*.config.ts', 'tests/**', 'e2e/**', 'src/theme/palettes.ts'], rules: { 'no-restricted-syntax': 'off' } },
);
