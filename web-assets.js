import { readFile, readdir } from 'node:fs/promises';
import { extname } from 'node:path';

const output = new URL('./dist/client/', import.meta.url);
const assetTypes = new Map([['.css', 'text/css'], ['.js', 'text/javascript']]);

export async function loadWebAssets() {
  const files = await readdir(new URL('assets/', output));
  const generated = files.flatMap(name => {
    const type = assetTypes.get(extname(name));
    return type ? [[`/assets/${name}`, `assets/${name}`, type]] : [];
  });
  return new Map(await Promise.all([
    ['/', 'index.html', 'text/html'],
    ...generated,
  ].map(async ([route, filename, type]) =>
    [route, { type, body: await readFile(new URL(filename, output), 'utf8') }],
  )));
}
