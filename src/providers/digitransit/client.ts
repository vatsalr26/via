import { print } from '@0no-co/graphql.web';
import type { TadaDocumentNode } from 'gql.tada';
import type { z } from 'zod';
import type { RouterId } from '@/domain/types';
import { env } from '@/server/env';
import { AppError } from '@/server/errors';
import { fetchJson } from '@/server/http';
import { routerUrl } from './routers';

export function requireKey(): string {
  const key = env().DIGITRANSIT_KEY;
  if (!key) throw new AppError('NO_KEY', 'The Digitransit API key is not configured on the server.');
  return key;
}

// Printed queries are cached; printing is not free.
const printed = new WeakMap<object, string>();
const text = (doc: object) => {
  let t = printed.get(doc);
  if (!t) { t = print(doc as Parameters<typeof print>[0]); printed.set(doc, t); }
  return t;
};

type WithErrors = { errors?: { message: string }[] | null };

/** Runs a typed query against one router and validates the response with Zod. */
export async function query<R, V, T extends WithErrors>(
  router: RouterId,
  doc: TadaDocumentNode<R, V>,
  variables: V,
  schema: z.ZodType<T>,
  opts: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<T> {
  const res = await fetchJson(routerUrl(router), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'digitransit-subscription-key': requireKey() },
    body: JSON.stringify({ query: text(doc), variables }),
  }, { schema, name: `digitransit/${router}`, timeoutMs: opts.timeoutMs ?? 12_000, signal: opts.signal });
  if (res.errors?.length) throw new AppError('UPSTREAM_ERROR', `Digitransit: ${res.errors[0]!.message}`);
  return res;
}
