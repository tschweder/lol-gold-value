// JSON-lines logger (stdout → journald) with secret redaction. Every line passes through `redact`, which
// removes the configured secrets verbatim and anything shaped like a Riot key, so a key that leaks into an
// error message (e.g. echoed by an upstream body) never reaches the log.

const RIOT_KEY_RE = /RGAPI-[0-9A-Za-z-]{8,}/g;
export const REDACTED = '[REDACTED]';

export type Redactor = (text: string) => string;

export function createRedactor(secrets: ReadonlyArray<string | null | undefined>): Redactor {
  const literals = secrets.filter((s): s is string => typeof s === 'string' && s.length >= 6);
  return (text: string) => {
    let out = text;
    for (const s of literals) if (out.includes(s)) out = out.split(s).join(REDACTED);
    return out.replace(RIOT_KEY_RE, REDACTED);
  };
}

export type Level = 'debug' | 'info' | 'warn' | 'error';
export interface Logger {
  debug(msg: string, fields?: Record<string, unknown>): void;
  info(msg: string, fields?: Record<string, unknown>): void;
  warn(msg: string, fields?: Record<string, unknown>): void;
  error(msg: string, fields?: Record<string, unknown>): void;
  redact: Redactor;
}

const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export function createLogger(opts: {
  redact: Redactor;
  sink?: (line: string) => void;
  level?: Level;
}): Logger {
  const sink = opts.sink ?? ((line: string) => process.stdout.write(line + '\n'));
  const min = ORDER[opts.level ?? 'info'];
  const emit = (level: Level, msg: string, fields?: Record<string, unknown>) => {
    if (ORDER[level] < min) return;
    let line: string;
    try {
      line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...fields }, errorReplacer);
    } catch {
      line = JSON.stringify({ ts: new Date().toISOString(), level, msg, note: 'unserialisable fields' });
    }
    sink(opts.redact(line));
  };
  return {
    debug: (m, f) => emit('debug', m, f),
    info: (m, f) => emit('info', m, f),
    warn: (m, f) => emit('warn', m, f),
    error: (m, f) => emit('error', m, f),
    redact: opts.redact,
  };
}

function errorReplacer(_key: string, value: unknown): unknown {
  if (value instanceof Error) {
    const cause = (value as Error & { cause?: unknown }).cause;
    return { name: value.name, message: value.message, ...(cause ? { cause: String(cause) } : {}) };
  }
  return value;
}
