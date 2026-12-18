import 'server-only';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

export class NotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotConfiguredError';
  }
}

let client: NeonQueryFunction<false, false> | null = null;

function getClient(): NeonQueryFunction<false, false> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new NotConfiguredError('DATABASE_URL');
  client ??= neon(url);
  return client;
}

// Параметризованный запрос. Строка подключения читается только на сервере.
export async function query<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const rows = await getClient().query(text, params);
  return rows as unknown as T[];
}
