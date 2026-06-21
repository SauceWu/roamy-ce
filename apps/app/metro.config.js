// Metro config for @roamy/app.
// Expo auto-configures Metro for npm-workspaces monorepos since SDK 52 — no manual
// watch-folder / node-modules-path tuning needed (04-RESEARCH State of the Art).
// @roamy/core ships compiled dist with a `types`-first exports map, and @roamy/api-client
// is pure TS; both resolve through the hoisted root node_modules with zero special config.
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
