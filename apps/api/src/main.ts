// Entry point: node apps/api/src/main.ts (systemd: lol-gold-value-api.service).

import { ConfigError, loadConfig, type Config } from './config.ts';
import { createLogger, createRedactor } from './log.ts';
import { createApi } from './server.ts';

const EX_CONFIG = 78;

let config: Config;
try {
  config = loadConfig();
} catch (e) {
  // Config errors never contain the key (they name variables, not values).
  process.stderr.write(`gold-value-api: configuration error: ${e instanceof ConfigError ? e.message : 'unexpected'}\n`);
  process.exit(EX_CONFIG);
}

const redact = createRedactor([config.riotApiKey, config.basicAuthPassHash]);
const log = createLogger({ redact, level: config.logLevel });

process.on('unhandledRejection', (e) => log.error('unhandled rejection', { error: e }));
process.on('uncaughtException', (e) => {
  log.error('uncaught exception', { error: e });
  process.exit(1);
});

const api = createApi(config, log);
try {
  const { port } = await api.listen();
  log.info('listening', {
    host: config.host,
    port,
    keyConfigured: Boolean(config.riotApiKey),
    keyType: config.keyType,
    accessMode: config.accessMode,
    cacheDir: config.cacheDir,
    retentionDays: config.retentionDays,
    riotRateLimit: config.riotRateLimit.map((w) => `${w.limit}:${w.seconds}`).join(','),
  });
} catch (e) {
  log.error('cannot start', { error: e });
  process.exit(1);
}
api.startTimers();

let stopping = false;
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    log.info('shutting down', { signal });
    const force = setTimeout(() => process.exit(1), 15_000);
    force.unref();
    api.close(10_000).then(
      () => {
        log.info('stopped');
        process.exit(0);
      },
      () => process.exit(1),
    );
  });
}
