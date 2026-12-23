import { beforeEach, expect, test } from 'vitest';
import { handle, type Store } from '../amplify/functions/api/core';
import { readSecret } from '../amplify/functions/api/secrets';
import type { AppState } from '../src/types';
import { memoryStore } from './localApi';

const config = { entryCode: 'code', sessionSecret: 'secret' };
const books = [1, 2, 3, 4, 5].map((n) => ({ title: `책${n}` }));
let store: Store;

const call = (action: string, body = {}, token?: string, ip = '1.1.1.1') =>
  handle({ body: { action, ...body }, token, ip }, store, config) as Promise<any>;
const login = async (memberId: string, pin = '1234') =>
  (await call('login', { code: 'code', memberId, pin, name: memberId })).token as string;
const startRound = async (host: string) =>
  (await call('startRound', { books, startDate: '2026-12-01' }, host)) as AppState;

beforeEach(() => {
  store = memoryStore();
});

test('게스트는 읽을 수 있지만 아무것도 바꿀 수 없다', async () => {
  const { active } = await startRound(await login('m1'));
  expect((await call('state')).active.id).toBe(active!.id);
  for (const action of ['setProgress', 'updateProfile', 'startRound', 'finishRound', 'resetPin', 'searchBooks']) {
    await expect(call(action, { roundId: active!.id })).rejects.toMatchObject({ status: 401 });
  }
});

test('조회 결과에 PIN 정보가 섞이지 않는다', async () => {
  await login('m1');
  expect(JSON.stringify(await call('state'))).not.toMatch(/pinHash|pinSalt|session/);
});

test('본인 진행률만 바뀐다', async () => {
  const { active } = await startRound(await login('m1'));
  const m2 = await login('m2');
  const s = await call('setProgress', { roundId: active!.id, bookIndex: 0, value: 60, memberId: 'm3' }, m2);
  expect(s.progress.m2[0]).toBe(60);
  expect(s.progress.m3[0]).toBe(0);
  await expect(
    call('setProgress', { roundId: active!.id, bookIndex: 0, value: 55 }, m2),
  ).rejects.toMatchObject({ status: 400 });
});

test('위조한 토큰은 거부한다', async () => {
  await login('m1');
  const forged = (await login('m2')).replace(/^m2/, 'm1');
  await expect(startRound(forged)).rejects.toMatchObject({ status: 401 });
});

test('호스트만 회차를 만들고 끝낸다', async () => {
  const host = await login('m1');
  const m2 = await login('m2');
  await expect(startRound(m2)).rejects.toMatchObject({ status: 403 });
  const { active } = await startRound(host);
  await expect(startRound(host)).rejects.toMatchObject({ status: 409 });
  const roundId = active!.id;
  const finish = (endDate: string, token: string) => call('finishRound', { roundId, endDate }, token);
  await expect(finish('2026-12-20', m2)).rejects.toMatchObject({ status: 403 });
  await expect(finish('2026-11-20', host)).rejects.toMatchObject({ status: 400 });
  const done = await finish('2026-12-20', host);
  expect(done.active).toBeNull();
  expect(done.archive).toHaveLength(1);
  await expect(call('setProgress', { roundId, bookIndex: 0, value: 20 }, m2)).rejects.toMatchObject({ status: 409 });
  expect((await startRound(host)).active!.number).toBe(2);
});

test('PIN을 5번 틀리면 맞는 PIN도 잠시 막힌다', async () => {
  await login('m2');
  for (let i = 0; i < 5; i++) await expect(login('m2', '0000')).rejects.toMatchObject({ status: 401 });
  await expect(login('m2')).rejects.toMatchObject({ status: 429 });
});

test('입장 코드 시도 제한은 IP별로 걸린다', async () => {
  for (let i = 0; i < 5; i++) {
    await expect(call('checkCode', { code: 'x' })).rejects.toMatchObject({ status: 401 });
  }
  await expect(call('checkCode', { code: 'code' })).rejects.toMatchObject({ status: 429 });
  await expect(call('checkCode', { code: 'code' }, undefined, '2.2.2.2')).resolves.toEqual({ ok: true });
});

test('PIN을 초기화하면 이전 로그인이 풀리고 새 PIN을 정할 수 있다', async () => {
  const host = await login('m1');
  const old = await login('m2');
  await call('resetPin', { memberId: 'm2' }, host);
  await expect(call('updateProfile', { name: 'x' }, old)).rejects.toMatchObject({ status: 401 });
  await expect(login('m2', '9999')).resolves.toBeTruthy();
});

test('비밀값이 등록되지 않으면 로그인을 막는다', async () => {
  const missing = readSecret('<value will be resolved during runtime>');
  expect(missing).toBe('');
  const request = { body: { action: 'checkCode', code: '' }, ip: '1.1.1.1' };
  await expect(handle(request, store, { ...config, entryCode: missing })).rejects.toMatchObject({ status: 500 });
  await expect(handle(request, store, { ...config, sessionSecret: missing })).rejects.toMatchObject({ status: 500 });
});
