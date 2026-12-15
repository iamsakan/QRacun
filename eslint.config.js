// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Strežnik ima svoj projekt, nativni mapi nastaneta pri gradnji.
    ignores: ['node_modules/*', 'server/*', 'android/*', 'ios/*', 'dist/*'],
  },
  {
    // Funkcije, ki jih Jest v testih da na voljo brez uvoza.
    files: ['__tests__/**/*.js'],
    languageOptions: {
      globals: {
        describe: 'readonly',
        test: 'readonly',
        expect: 'readonly',
        jest: 'readonly',
        beforeAll: 'readonly',
        beforeEach: 'readonly',
        afterAll: 'readonly',
        afterEach: 'readonly',
      },
    },
  },
]);
