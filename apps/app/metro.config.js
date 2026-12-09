const http = require('http');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// expo-sqlite on web: load the wa-sqlite .wasm and enable SharedArrayBuffer (needs cross-origin isolation).
// Same COOP/COEP values as vercel.json, so dev catches a cross-origin resource that production would block.
config.resolver.assetExts.push('wasm');
// drizzle-kit migrations import .sql files (inlined by babel-plugin-inline-import).
config.resolver.sourceExts.push('sql');

// ponytail: Expo's dev server answers the HTML document before `server.enhanceMiddleware` runs, so the documented
// hook never isolates the page. Stamp the headers on every dev-server response instead; drop this if Expo fixes it.
const writeHead = http.ServerResponse.prototype.writeHead;
http.ServerResponse.prototype.writeHead = function (...args) {
  if (!this.headersSent) {
    this.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    this.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  }
  return writeHead.apply(this, args);
};

module.exports = config;
