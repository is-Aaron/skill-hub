#!/usr/bin/env node

const webUrl = process.env.WEB_URL ?? 'http://127.0.0.1:5173/';
const apiHealthUrl = process.env.API_HEALTH_URL ?? 'http://127.0.0.1:3101/api/health';

async function checkWeb() {
  const response = await fetch(webUrl, { method: 'HEAD' });
  if (!response.ok) {
    throw new Error(`Web check failed: ${webUrl} returned HTTP ${response.status}.`);
  }
}

async function checkApi() {
  const response = await fetch(apiHealthUrl);
  if (!response.ok) {
    throw new Error(`API health check failed: ${apiHealthUrl} returned HTTP ${response.status}.`);
  }
  const body = await response.json();
  if (body.status !== 'ok') {
    throw new Error(`API health check failed: expected status ok, got ${JSON.stringify(body)}.`);
  }
}

async function main() {
  try {
    await checkWeb();
    await checkApi();
    console.log(`local dev smoke passed: web=${webUrl} api=${apiHealthUrl}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error('Start the local stack with `npm run dev`, then rerun this smoke check.');
    process.exit(1);
  }
}

void main();
