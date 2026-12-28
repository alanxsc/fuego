import { defineConfig, devices } from '@playwright/test';

const PUERTO = Number(process.env.PUERTO) || 4173;
// Chrome instalado: el Chromium propio de Playwright pesa cientos de MB y no aporta nada distinto acá.
const CANAL = process.env.CANAL ?? 'chrome';
const celular = { viewport: { width: 390, height: 660 }, hasTouch: true, isMobile: true };
const escritorio = { viewport: { width: 1440, height: 900 } };

export default defineConfig({
  testDir: 'pruebas/pantalla',
  // Una carpeta por puerto: Playwright la vacía y puede haber varias corridas a la vez.
  outputDir: `resultados/playwright-${PUERTO}`,
  fullyParallel: true,
  use: { baseURL: `http://localhost:${PUERTO}` },
  webServer: {
    command: 'node herramientas/servir.mjs',
    url: `http://localhost:${PUERTO}`,
    env: { PUERTO: String(PUERTO) },
    reuseExistingServer: true,
  },
  projects: [
    { name: 'celular', use: { ...devices['Desktop Chrome'], channel: CANAL, ...celular } },
    { name: 'escritorio', use: { ...devices['Desktop Chrome'], channel: CANAL, ...escritorio } },
    ...(process.env.TODOS === '1' ? [
      { name: 'webkit-celular', use: { ...devices['iPhone 13'], ...celular } },
      { name: 'webkit-escritorio', use: { ...devices['Desktop Safari'], ...escritorio } },
    ] : []),
  ],
});
