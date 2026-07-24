import { spawn } from 'child_process';

console.log('🚀 Starting SkipQ Backend (port 5000) & Frontend (port 3000)...');

const backend = spawn('npx', ['tsx', 'src/server.ts'], {
  stdio: 'inherit',
  shell: true,
});

const frontend = spawn('npx', ['vite', '--port', '3000'], {
  stdio: 'inherit',
  shell: true,
});

process.on('SIGINT', () => {
  backend.kill();
  frontend.kill();
  process.exit();
});
