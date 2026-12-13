import base from '../eslint.config.mjs';
import globals from 'globals';
export default [
  ...base,
  {
    files: ['**/*.js'],
    languageOptions: { globals: globals.node },
    rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_' }] },
  },
];
