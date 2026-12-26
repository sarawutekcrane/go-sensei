import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { KATAGO } from './src/ai/engine-manifest.ts';

const base = '/go-sensei/';
/** The room server's address. Without it the site is built with online rooms switched off. */
const onlineUrl = process.env.VITE_ONLINE_URL ?? '';
if (onlineUrl && new URL(onlineUrl).origin !== onlineUrl) throw new Error('VITE_ONLINE_URL must be an origin such as https://example.com');
const outDir = fileURLToPath(new URL(process.env.OUT_DIR ?? './dist', import.meta.url));

const enginePackage = createRequire(import.meta.url).resolve('xiaokuihua-engine-go/katago.js').replace(/katago\.js$/, '');

function readEngineFile(source: string, sha256: string): Buffer {
  const data = readFileSync(enginePackage + source);
  if (createHash('sha256').update(data).digest('hex') !== sha256) throw new Error(`${source} does not match its recorded hash`);
  return data;
}

/** Every shipped component's licence, linked from Settings. */
function licenseTexts(): string {
  const resolve = createRequire(import.meta.url).resolve;
  const beside = (module: string, file: string) => readFileSync(resolve(module).replace(/[^/]*$/, file), 'utf8');
  return [
    readFileSync(new URL('../../THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8'),
    `KataGo WebAssembly build\n\n${readFileSync(`${enginePackage}LICENSE.md`, 'utf8')}\n\n${readFileSync(`${enginePackage}source/THIRD-PARTY-NOTICES.txt`, 'utf8')}`,
    `React\n\n${beside('react', 'LICENSE')}`,
    `IBM Plex Sans Thai\n\n${beside('@fontsource/ibm-plex-sans-thai/package.json', 'LICENSE')}`,
  ].join(`\n\n${'='.repeat(72)}\n\n`);
}

/** Bundles KataGo's loader as a module and serves the large engine files unchanged from engine/. */
function katagoPack(): Plugin {
  const id = '\0katago-glue';
  return {
    name: 'katago-pack',
    resolveId: (source) => (source === 'virtual:katago-glue' ? id : null),
    load: (module) => (module === id
      // Everything after the factory is a CommonJS/AMD export footer, replaced here by an ES export.
      ? `${readEngineFile('katago.js', '960bcf5f4fab1392fb5c0fc4533bfcd1a1463d6206ad3a21afbfd46095819acf').toString().split('if(typeof exports===')[0]}\nexport default KataGoModule;`
      : null),
    configureServer(server) {
      for (const f of KATAGO.files) server.middlewares.use(base + f.path, (_req, res) => void res.end(readEngineFile(f.source, f.sha256)));
    },
    generateBundle() {
      if (this.environment.config.isWorker) return;
      for (const f of KATAGO.files) this.emitFile({ type: 'asset', fileName: f.path, source: readEngineFile(f.source, f.sha256) });
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: licenseTexts() });
    },
  };
}

/** Only same-origin requests and the room server are possible, so the page cannot silently reach a remote service. */
const CSP = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:", `connect-src 'self' ${onlineUrl} ${onlineUrl.replace(/^http/, 'ws')}`.trim(), "worker-src 'self'", "object-src 'none'", "base-uri 'self'",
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
        .filter((f) => !f.startsWith('engine/')) // Installed on request by engine-store.ts, not with the shell.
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
  plugins: [react(), katagoPack(), offlineShell()],
  worker: { format: 'es', plugins: () => [katagoPack()] },
  define: { __COMMIT__: JSON.stringify((process.env.GITHUB_SHA ?? 'dev').slice(0, 7)) },
  build: { outDir, emptyOutDir: true, target: ['chrome91', 'safari16.4'] },
});
