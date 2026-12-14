// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Strežnik ima svoj projekt, nativni mapi nastaneta pri gradnji.
    ignores: ['node_modules/*', 'server/*', 'android/*', 'ios/*', 'dist/*'],
  },
]);
