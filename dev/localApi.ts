// 개발용 서버. Lambda와 같은 core.ts를 쓰고 데이터만 로컬 파일에 저장한다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { respond, type Config, type Item, type Store } from '../amplify/functions/api/core';

export function memoryStore(initial: Item[] = [], onChange: (items: Item[]) => void = () => {}): Store {
  const items = new Map(initial.map((item) => [item.pk, item]));
  const save = () => onChange([...items.values()]);
  return {
    get: async (pk) => structuredClone(items.get(pk)),
    list: async () => structuredClone([...items.values()]),
    put: async (item) => {
      items.set(item.pk, structuredClone(item));
      save();
    },
    delete: async (pk) => {
      items.delete(pk);
      save();
    },
    increment: async (pk, ttl) => {
      const count = ((items.get(pk)?.count as number | undefined) ?? 0) + 1;
      items.set(pk, { pk, count, ttl });
      save();
      return count;
    },
  };
}

export function localApi(config: Config, file: string): Plugin {
  return {
    name: 'gyodok-local-api',
    configureServer(server) {
      const initial = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Item[]) : [];
      const store = memoryStore(initial, (items) => writeFileSync(file, JSON.stringify(items, null, 2)));
      server.middlewares.use('/api', async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        let body = {};
        try {
          body = Object(JSON.parse(Buffer.concat(chunks).toString()));
        } catch {
          // 빈 요청으로 처리한다.
        }
        const { status, json } = await respond(
          { body, token: req.headers.authorization?.replace(/^Bearer /, ''), ip: req.socket.remoteAddress ?? '' },
          store,
          config,
        );
        res.writeHead(status, { 'content-type': 'application/json' }).end(json);
      });
    },
  };
}
