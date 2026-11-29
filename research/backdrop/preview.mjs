import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildIndex } from './build-index.mjs';
import { buildRevision } from '../build-revision.mjs';

const host = '127.0.0.1';
const port = Number(process.argv[2] ?? '4326');
const root = resolve(process.env.BACKDROP_PROJECT_ROOT || fileURLToPath(new URL('../../', import.meta.url)));
const dist = join(root, 'dist');
const stateFile = resolve(process.env.BACKDROP_LAYOUT_PATH || join(root, 'research/backdrop/layout-state.json'));
const modules = ['motion.css', 'motion.js', 'lens.js', 'solid.js', 'prints.js', 'themes.js'];
const assets = new Map(modules.map(name => ['/__backdrop/' + name, new URL(name, import.meta.url)]));
const contentTypes = {
  '.avif': 'image/avif', '.css': 'text/css; charset=utf-8', '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8', '.ico': 'image/x-icon', '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.md': 'text/plain; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.woff': 'font/woff', '.woff2': 'font/woff2',
};

async function findFile(path) {
  try {
    const entry = await stat(path);
    return entry.isDirectory() ? findFile(join(path, 'index.html')) : path;
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes(error.code)) return null;
    throw error;
  }
}

let current;
let pending;
async function index() {
  const revision = await buildRevision(dist,current?.scene.revision);
  if (current?.scene.revision === revision) return current;
  if (pending) {
    await pending;
    return index();
  }
  pending = buildIndex({ root, dist, revision, stateFile });
  try {
    current = await pending;
    return current;
  } finally { pending = null; }
}

function send(request, response, status, type, content) {
  response.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': type });
  response.end(request.method === 'HEAD' ? undefined : content);
}

await index();
createServer(async (request, response) => {
  const reply = (code, text) => send(request, response, code, contentTypes['.txt'], text);
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.setHeader('Allow', 'GET, HEAD');
    return reply(405, 'Use GET or HEAD.');
  }
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url ?? '/', `http://${host}`).pathname); }
  catch { return reply(400, 'Invalid request path.'); }
  const segments = pathname.split('/').filter(Boolean);
  if (/[\\:\u0000]/u.test(pathname) || segments.some(segment => /[. ]$/u.test(segment))) {
    return reply(400, 'Invalid request path.');
  }
  try {
    const asset = assets.get(pathname);
    if (asset) return send(request, response, 200, contentTypes[extname(pathname)], await readFile(asset));
    if (pathname === '/__backdrop/scene.json') {
      return send(request, response, 200, contentTypes['.json'], JSON.stringify((await index()).scene));
    }
    const requested = await findFile(join(dist, ...segments));
    let file = requested;
    if (!file) {
      const { missingFiles } = await index();
      file = missingFiles.get(segments[0]) ?? missingFiles.get('') ?? join(dist, '404.html');
    }
    const extension = extname(file);
    const type = contentTypes[extension] ?? 'application/octet-stream';
    if (extension !== '.html') return send(request, response, 200, type, await readFile(file));
    const { byFile, scene } = await index();
    const template = byFile.get(file);
    const html = await readFile(file, 'utf8');
    const head = `<link rel="stylesheet" href="/__backdrop/motion.css"><script type="module" src="/__backdrop/motion.js" data-backdrop-scene="/__backdrop/scene.json?v=${encodeURIComponent(scene.revision)}"></script>`;
    return send(request, response, !requested || template === 'missing' ? 404 : 200, type,
      template ? html.replace('</head>', () => head + '</head>') : html);
  } catch (error) {
    console.error(error);
    return reply(500, 'Could not load the backdrop preview.');
  }
}).listen(port, host, () => console.log(`Backdrop preview: http://${host}:${port}/`));
