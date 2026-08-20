import { spawn } from 'child_process';
import process from 'process';

console.log('🚀 Starting SkipQ Backend (http://localhost:5000) & Web App (http://localhost:3000)...');

const isWin = process.platform === 'win32';
const npxCmd = isWin ? 'npx.cmd' : 'npx';

const backend = spawn(npxCmd, ['tsx', 'src/server.ts'], {
  stdio: 'inherit',
  shell: false,
});

const frontend = spawn(npxCmd, ['vite', '--port', '3000'], {
  stdio: 'inherit',
  shell: false,
});

const cleanup = () => {
  try { backend.kill(); } catch (_) {}
  try { frontend.kill(); } catch (_) {}
  process.exit();
};

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
process.on('exit', cleanup);
