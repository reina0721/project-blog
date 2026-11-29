import { spawnSync } from 'node:child_process';
import { copyFile, cp, mkdir, readFile, readdir, realpath, symlink, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = await realpath(fileURLToPath(new URL('../../', import.meta.url)));
const [targetPath, phase = 'initial'] = process.argv.slice(2);
if (!targetPath || !['baseline', 'initial', 'expanded'].includes(phase)) {
  throw new Error('Usage: node research/backdrop/gallery-fixture.mjs <directory> [baseline|initial|expanded]');
}

const fixture = resolve(targetPath);
const marker = join(fixture, '.gallery-backdrop-fixture');
const imageDirectory = join(fixture, 'public/images/gallery-fixture');
const photos = [
  '03-sea-breeze-bicycle.webp', '04-glass-wind-chime.webp', '07-first-snow.webp',
  '01-wind-at-the-platform.webp', '02-petal-on-sleeve.webp',
  '05-ginkgo-bookmark.webp', '06-last-train.webp', '08-letter-by-the-window.webp',
];
const initialCount = 3;
const additionalCount = 100;
const baselineVersion = 'gallery-backdrop-fixture-v1-baseline\n';
const fixtureVersion = 'gallery-backdrop-fixture-v1\n';

function assertOutsideProject(path) {
  const fromProject = relative(project, path);
  if (!fromProject || (!isAbsolute(fromProject) && fromProject !== '..' && !fromProject.startsWith(`..${sep}`))) {
    throw new Error('Choose an isolated fixture directory outside this project.');
  }
}

const galleryView = `---
import { readdir } from 'node:fs/promises';
import Shell from '../layouts/Shell.astro';
import { getMessages, type Locale } from '../config/i18n';
import '../styles/pages.css';

interface Props { locale: Locale }
const { locale } = Astro.props;
const title = getMessages(locale).nav.gallery;
const pictures = (await readdir('public/images/gallery-fixture')).filter(file => file.endsWith('.webp')).sort();
---
<Shell locale={locale} title={title}>
  <section class="inner-page gallery-fixture" aria-labelledby="gallery-fixture-title">
    <h1 id="gallery-fixture-title">{title}</h1>
    <div class="pictures">
      {pictures.map((file, index) => <figure>
        <img src={\`/images/gallery-fixture/\${file}\`} alt={\`\${title} \${index + 1}\`} width="640" height="480" loading={index < 3 ? 'eager' : 'lazy'} decoding="async" />
      </figure>)}
    </div>
  </section>
</Shell>
<style>
  .gallery-fixture { width: min(100%, 1120px); margin-inline: auto; }
  .pictures { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 235px), 1fr)); gap: clamp(12px, 2vw, 24px); }
  figure { display: block; margin: 0; }
  img { display: block; width: 100%; height: auto; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 12px; }
</style>
`;

async function prepare() {
  if ((await readdir(fixture)).length) throw new Error('Use an empty directory or an existing baseline fixture.');

  for (const name of ['astro.config.mts', 'package.json', 'pnpm-lock.yaml', 'tsconfig.json']) {
    await copyFile(join(project, name), join(fixture, name));
  }
  for (const name of ['src', 'public']) await cp(join(project, name), join(fixture, name), { recursive: true });
  await symlink(join(project, 'node_modules'), join(fixture, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  await writeFile(marker, baselineVersion);
}

async function installGallery() {
  const catalog = join(fixture, 'src/config/site/page-templates.mjs');
  const content = await readFile(catalog, 'utf8');
  const entry = "  { id: 'gallery', view: 'Gallery', name: { 'zh-CN': '图集', 'en-US': 'Gallery' }, nav: { href: '/gallery/', icon: 'book' } },";
  if (!content.includes(entry)) {
    const extended = content.replace(/^\]\);$/mu, `${entry}\n]);`);
    if (extended === content) throw new Error('Could not locate the template registry in the fixture copy.');
    await writeFile(catalog, extended);
  }
  await writeFile(join(fixture, 'src/views/Gallery.astro'), galleryView);
  await mkdir(imageDirectory, { recursive: true });
  await addPhotos(initialCount, '01-initial');
}

async function addPhotos(count, label) {
  for (let index = 0; index < count; index++) {
    const file = photos[index % photos.length];
    const sequence = String(index + 1).padStart(3, '0');
    await copyFile(join(fixture, 'public/images/four-seasons-letters', file), join(imageDirectory, `${label}-${sequence}-${file}`));
  }
}

assertOutsideProject(fixture);
if (phase !== 'expanded') await mkdir(fixture, { recursive: true });
assertOutsideProject(await realpath(fixture));

let state = await readFile(marker, 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error;
});
if (!state && phase !== 'expanded') {
  await prepare();
  state = baselineVersion;
}
if (phase === 'baseline' || phase === 'initial') {
  if (state !== baselineVersion) throw new Error('Use an empty directory or an existing baseline fixture.');
  if (phase === 'initial') await installGallery();
} else {
  if (state !== fixtureVersion) throw new Error('Create the initial gallery fixture first.');
  await addPhotos(additionalCount, '02-extra');
}

const astro = join(project, 'node_modules/astro/bin/astro.mjs');
const build = spawnSync(process.execPath, [astro, 'build'], { cwd: fixture, stdio: 'inherit' });
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

const dist = join(fixture, 'dist');
if (phase === 'baseline') {
  const ids = new Set();
  for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
    const html = await readFile(join(entry.parentPath, entry.name), 'utf8');
    const id = html.match(/<body\b[^>]*\bdata-page-template="([^"]+)"/u)?.[1];
    if (id) ids.add(id);
  }
  if ([...ids].sort().join(',') !== 'about,archive,article,blog,home,links,missing') {
    throw new Error('Baseline build did not render the seven original templates.');
  }
  console.log('Baseline has seven templates.');
} else {
  const expected = phase === 'initial' ? initialCount : initialCount + additionalCount;
  for (const route of ['gallery', 'us/gallery']) {
    const html = await readFile(join(dist, route, 'index.html'), 'utf8');
    const total = [...html.matchAll(/src="\/images\/gallery-fixture\/[^"]+"/gu)].length;
    if (!html.includes('data-page-template="gallery"') || total !== expected) {
      throw new Error(`Expected ${expected} built gallery photos at /${route}/, found ${total}.`);
    }
    console.log(`/${route}/ has ${total} images.`);
  }
  if (phase === 'initial') await writeFile(marker, fixtureVersion);
}
console.log(fixture);
