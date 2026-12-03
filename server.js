import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { prepareUsage, buildDashboard } from './usage.js';

const usage = prepareUsage(JSON.parse(await readFile(new URL('./service-usage.json', import.meta.url))));
const assets = new Map(await Promise.all([
  ['/', 'index.html', 'text/html'],
  ['/app.js', 'app.js', 'text/javascript'],
  ['/style.css', 'style.css', 'text/css'],
].map(async ([route, filename, type]) =>
  [route, { type, body: await readFile(new URL(`./public/${filename}`, import.meta.url)) }])));

function send(response, status, type, body) {
  response.writeHead(status, { 'Content-Type': `${type}; charset=utf-8` });
  response.end(body);
}

const server = createServer((request, response) => {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    send(response, 405, 'application/json', JSON.stringify({ error: 'Use GET.' }));
    return;
  }

  const { pathname, searchParams } = new URL(request.url, 'http://localhost');
  if (pathname === '/api/usage') {
    try {
      const result = buildDashboard(usage, Object.fromEntries(searchParams));
      send(response, 200, 'application/json', JSON.stringify(result));
    } catch (error) {
      if (!(error instanceof RangeError)) console.error(error);
      send(response, error instanceof RangeError ? 400 : 500, 'application/json',
        JSON.stringify({ error: error instanceof RangeError ? error.message : 'Unable to load usage.' }));
    }
    return;
  }

  const asset = assets.get(pathname);
  if (asset) {
    send(response, 200, asset.type, asset.body);
    return;
  }
  send(response, 404, 'text/plain', 'Page not found.');
});

server.listen(Number(process.env.PORT ?? 3000), '127.0.0.1', () => {
  console.log(`Service Pulse is running at http://127.0.0.1:${server.address().port}`);
});
