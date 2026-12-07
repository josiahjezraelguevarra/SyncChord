export interface WorkerEnv {
  DB: D1Database;
  ROOMS: DurableObjectNamespace;
  ASSETS?: Fetcher;
}

export class RpcHttpError extends Error {
  constructor(
    message: string,
    public readonly status = 400,
  ) {
    super(message);
    this.name = 'RpcHttpError';
  }
}
