import { spawn } from 'node:child_process';

const tareas = ['validar', 'logica', 'pantalla'];
const codigos = await Promise.all(tareas.map((t) => new Promise((listo) => {
  spawn(`npm run ${t}`, { stdio: 'inherit', shell: true }).on('close', listo);
})));
const fallaron = tareas.filter((_, i) => codigos[i] !== 0);
if (fallaron.length) {
  console.error(`Fallaron: ${fallaron.join(', ')}`);
  process.exitCode = 1;
}
