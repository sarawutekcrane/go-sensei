import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const base = '/go-sensei/';
const outDir = fileURLToPath(new URL('./dist', import.meta.url));

/** Only same-origin requests are possible, so offline play cannot silently reach a remote service. */
const CSP = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:", "connect-src 'self'", "worker-src 'self'", "object-src 'none'", "base-uri 'self'",
].join('; ');

/** Writes sw.js with the exact list of built files, so one successful visit makes the whole shell available offline. */
function offlineShell(): Plugin {
  return {
    name: 'offline-shell',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
    closeBundle() {
      const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'sw.js' && !f.name.endsWith('.map'))
        .map((f) => `${f.parentPath}/${f.name}`.slice(outDir.length + 1))
        .sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(`${outDir}/${f}`));
      const urls = files.map((f) => base + (f === 'index.html' ? '' : f));
      const template = readFileSync(new URL('./src/sw.template.js', import.meta.url), 'utf8');
      writeFileSync(`${outDir}/sw.js`, template
        .replace('__VERSION__', JSON.stringify(hash.digest('hex').slice(0, 12)))
        .replace('__URLS__', JSON.stringify(urls))
        .replace('__BASE__', JSON.stringify(base)));
    },
  };
}

export default defineConfig({
  base,
  plugins: [react(), offlineShell()],
  define: { __COMMIT__: JSON.stringify((process.env.GITHUB_SHA ?? 'dev').slice(0, 7)) },
  build: { outDir, emptyOutDir: true, target: ['es2022', 'safari16.4'] },
});
