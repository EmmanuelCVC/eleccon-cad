#!/usr/bin/env node
/**
 * ELECCON CAD — Servidor local en http://localhost:8080/
 * Uso: node iniciar.js
 * Opciones:
 *   --no-open    Inicia el servidor sin abrir el navegador automáticamente
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 8080;
const HOST = '127.0.0.1';
const URL_HOME = `http://localhost:${PORT}/`;
const SHOULD_OPEN = !process.argv.includes('--no-open');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ple': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.dxf': 'application/dxf',
  '.dwg': 'application/acad',
  '.wasm': 'application/wasm'
};

function openInBrowser(url) {
  if (!SHOULD_OPEN) return;
  const cmd = process.platform === 'win32'
    ? `start "" "${url}"`
    : (process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`);
  exec(cmd, () => { });
}

const server = http.createServer((req, res) => {
  let reqPath = '/';
  try {
    const parsed = new URL(req.url || '/', URL_HOME);
    reqPath = decodeURIComponent(parsed.pathname);
  } catch (e) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Solicitud inválida');
    return;
  }

  if (reqPath === '/' || reqPath === '') reqPath = '/index.html';
  const filePath = path.resolve(ROOT, '.' + reqPath);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Acceso denegado');
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Archivo no encontrado');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.on('error', err => {
  if (err && err.code === 'EADDRINUSE') {
    console.log(`ELECCON CAD ya está corriendo en ${URL_HOME}`);
    openInBrowser(URL_HOME);
    process.exit(0);
  }
  console.error('Error iniciando servidor:', err.message);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log('===============================================');
  console.log(`  ELECCON CAD corriendo en: ${URL_HOME}`);
  console.log(`  Carpeta: ${ROOT}`);
  console.log('  Pulsa Ctrl+C para detener el servidor.');
  console.log('===============================================');
  //openInBrowser(URL_HOME);
});

process.on('SIGINT', () => {
  console.log('\nServidor detenido.');
  server.close(() => process.exit(0));
});
