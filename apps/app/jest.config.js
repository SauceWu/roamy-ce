// Jest config for @roamy/app — uses the supported no-device Expo preset.
// Pure-TS packages (@roamy/api-client) keep using the repo-root vitest; RN components
// (Glass, screens) run here under jest-expo (04-RESEARCH Test Framework table).
module.exports = {
  preset: 'jest-expo',
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|lucide-react-native|@roamy/.*))',
  ],
};
