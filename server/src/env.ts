export interface ServerEnv {
  readonly port: number;
  readonly host: string;
  readonly nodeEnv: string;
  readonly authSecret: string;
  readonly matchIntervalMs: number;
  readonly tickIntervalMs: number;
}

export function readEnv(env: NodeJS.ProcessEnv = process.env): ServerEnv {
  const parsedPort = Number.parseInt(env.PORT ?? '', 10);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;
  return {
    port,
    host: env.HOST ?? '0.0.0.0',
    nodeEnv: env.NODE_ENV ?? 'development',
    authSecret: env.AUTH_SECRET ?? 'dev-secret-change-me',
    matchIntervalMs: 1_000,
    tickIntervalMs: 1_000,
  };
}
