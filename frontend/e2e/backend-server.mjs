/**
 * Starts Django for the E2E run (used by playwright.config.js → webServer):
 *   1. prepare_e2e: create/migrate/seed the separate "aurobotix_e2e" database
 *   2. runserver on port 8001 with test settings (emails captured for /api/v1/test/outbox/)
 * Works on Windows and Linux/macOS.
 */
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const backend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../backend');
const python =
  process.env.E2E_PYTHON ||
  path.join(backend, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');

const env = {
  ...process.env,
  DJANGO_SETTINGS_MODULE: 'config.settings.test',
  DB_NAME: 'aurobotix_e2e',
  FRONTEND_URL: 'http://localhost:5174',
  CORS_ALLOWED_ORIGINS: 'http://localhost:5174',
  DJANGO_DEBUG: 'True', // serve uploaded photos from /media/
};

const prep = spawnSync(python, ['manage.py', 'prepare_e2e'], { cwd: backend, env, stdio: 'inherit' });
if (prep.status !== 0) process.exit(prep.status ?? 1);

const server = spawn(python, ['manage.py', 'runserver', '8001', '--noreload'], { cwd: backend, env, stdio: 'inherit' });
const stop = () => server.kill();
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('exit', (code) => process.exit(code ?? 0));
