// 서버 규칙 전체. 저장소(Store)만 바꿔 끼우면 Lambda와 로컬 개발 서버가 같은 코드를 쓴다.
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import type { AppState, Book, Member, Round } from '../../../src/types';

export type Item = { pk: string } & Record<string, unknown>;

export interface Store {
  get(pk: string): Promise<Item | undefined>;
  list(): Promise<Item[]>;
  put(item: Item): Promise<void>;
  delete(pk: string): Promise<void>;
  /** count를 원자적으로 1 올리고 올린 뒤의 값을 돌려준다. */
  increment(pk: string, ttl: number): Promise<number>;
}

export interface Config {
  entryCode: string;
  sessionSecret: string;
  kakaoKey?: string;
}

export interface Request {
  body: Record<string, unknown>;
  token?: string;
  ip: string;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

interface MemberItem extends Item {
  name: string;
  photo?: string;
  pinHash?: string;
  pinSalt?: string;
  /** PIN이 초기화되면 올라가서 이전 로그인을 모두 무효로 만든다. */
  session: number;
}

const HOST_ID = 'm1';
const MEMBER_IDS = [HOST_ID, 'm2', 'm3', 'm4', 'm5'];
const BOOKS_PER_ROUND = 5;
const MAX_ATTEMPTS = 5;
const LOCK_SECONDS = 10 * 60;
const SESSION_SECONDS = 180 * 24 * 60 * 60;

const nowSeconds = () => Math.floor(Date.now() / 1000);

// ---------- 입력 검사 ----------

function text(value: unknown, label: string, max: number): string {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) throw new ApiError(400, `${label} 입력해 주세요.`);
  if (s.length > max) throw new ApiError(400, `${label} ${max}자 이내로 입력해 주세요.`);
  return s;
}

function date(value: unknown, label: string): string {
  const s = typeof value === 'string' ? value : '';
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : undefined;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== s) {
    throw new ApiError(400, `${label} 확인해 주세요.`);
  }
  return s;
}

function photo(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' || value.length > 40_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value)) {
    throw new ApiError(400, '사용할 수 없는 사진이에요.');
  }
  return value;
}

function httpsUrl(value: unknown): string {
  if (typeof value !== 'string' || !value || value.length > 1000) return '';
  try {
    const url = new URL(value);
    if (url.protocol === 'http:') url.protocol = 'https:';
    return url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

function book(value: unknown): Book {
  const b = (value ?? {}) as Record<string, unknown>;
  return {
    title: text(b.title, '책 제목을', 200),
    author: typeof b.author === 'string' ? b.author.trim().slice(0, 200) : '',
    coverUrl: httpsUrl(b.coverUrl),
    isbn: typeof b.isbn === 'string' ? b.isbn.slice(0, 40) : '',
  };
}

// ---------- 인증 ----------

function same(a: string, b: string): boolean {
  const key = randomBytes(32);
  const digest = (s: string) => createHmac('sha256', key).update(s).digest();
  return timingSafeEqual(digest(a), digest(b));
}

const hashPin = (pin: string, salt: string) => scryptSync(pin, salt, 32).toString('hex');
const sign = (payload: string, secret: string) => createHmac('sha256', secret).update(payload).digest('base64url');

function createToken(member: MemberItem, secret: string): string {
  const id = member.pk.slice('MEMBER#'.length);
  const payload = `${id}.${member.session}.${nowSeconds() + SESSION_SECONDS}`;
  return `${payload}.${sign(payload, secret)}`;
}

async function loadMember(store: Store, id: unknown): Promise<MemberItem> {
  if (typeof id !== 'string' || !MEMBER_IDS.includes(id)) throw new ApiError(400, '이름을 선택해 주세요.');
  const saved = await store.get(`MEMBER#${id}`);
  return (saved as MemberItem | undefined) ?? { pk: `MEMBER#${id}`, name: '', session: 0 };
}

async function requireMember(req: Request, store: Store, config: Config): Promise<{ id: string; item: MemberItem }> {
  const expired = new ApiError(401, '다시 입장해 주세요.');
  const parts = (req.token ?? '').split('.');
  if (parts.length !== 4) throw expired;
  const [id, session, exp, signature] = parts;
  if (!same(signature, sign(`${id}.${session}.${exp}`, config.sessionSecret))) throw expired;
  if (Number(exp) < nowSeconds()) throw expired;
  const item = await loadMember(store, id);
  if (!item.pinHash || item.session !== Number(session)) throw expired;
  return { id, item };
}

async function requireHost(req: Request, store: Store, config: Config) {
  const member = await requireMember(req, store, config);
  if (member.id !== HOST_ID) throw new ApiError(403, '호스트만 할 수 있어요.');
}

/** 확인하기 전에 횟수를 먼저 올려서, 동시에 여러 번 시도해도 제한을 넘지 못한다. */
async function limitAttempts<T>(store: Store, key: string, check: () => T | Promise<T>): Promise<T> {
  const pk = `ATTEMPT#${key}#${Math.floor(nowSeconds() / LOCK_SECONDS)}`;
  const count = await store.increment(pk, nowSeconds() + LOCK_SECONDS * 2);
  if (count > MAX_ATTEMPTS) throw new ApiError(429, '여러 번 틀렸어요. 10분 뒤에 다시 시도해 주세요.');
  const result = await check();
  await store.delete(pk);
  return result;
}

async function checkEntryCode(req: Request, store: Store, config: Config) {
  await limitAttempts(store, `CODE#${req.ip}`, () => {
    if (!same(String(req.body.code ?? '').trim(), config.entryCode)) {
      throw new ApiError(401, '입장 코드가 맞지 않아요.');
    }
  });
}

// ---------- 조회 ----------

const progressKey = (roundId: string, memberId: string, bookIndex: number) =>
  `PROGRESS#${roundId}#${memberId}#${bookIndex}`;

function toRound(item: Item): Round {
  return {
    id: item.pk.slice('ROUND#'.length),
    number: item.number as number,
    books: item.books as Book[],
    startDate: item.startDate as string,
    endDate: (item.endDate as string | undefined) ?? null,
  };
}

async function readState(store: Store): Promise<AppState> {
  const items = new Map((await store.list()).map((item) => [item.pk, item]));
  const members: Member[] = MEMBER_IDS.map((id, i) => {
    const item = items.get(`MEMBER#${id}`) as MemberItem | undefined;
    return {
      id,
      name: item?.name || (id === HOST_ID ? '호스트' : `친구 ${i}`),
      photo: item?.photo ?? null,
      hasPin: Boolean(item?.pinHash),
      isHost: id === HOST_ID,
    };
  });
  const rounds = [...items.values()]
    .filter((item) => item.pk.startsWith('ROUND#'))
    .map(toRound)
    .sort((a, b) => b.number - a.number);
  const active = rounds.find((r) => !r.endDate) ?? null;
  const progress: AppState['progress'] = {};
  for (const id of MEMBER_IDS) {
    progress[id] = Array.from({ length: BOOKS_PER_ROUND }, (_, i) =>
      active ? ((items.get(progressKey(active.id, id, i))?.value as number | undefined) ?? 0) : 0,
    );
  }
  return { members, active, archive: rounds.filter((r) => r.endDate), progress };
}

async function searchBooks(query: string, key: string): Promise<Book[]> {
  const res = await fetch(`https://dapi.kakao.com/v3/search/book?size=10&query=${encodeURIComponent(query)}`, {
    headers: { Authorization: `KakaoAK ${key}` },
    signal: AbortSignal.timeout(5000),
  }).catch(() => undefined);
  if (!res?.ok) throw new ApiError(502, '책 검색에 실패했어요. 잠시 뒤에 다시 시도하거나 직접 입력해 주세요.');
  const data = (await res.json()) as {
    documents: { title: string; authors: string[]; thumbnail: string; isbn: string }[];
  };
  return data.documents.map((d) => ({
    title: d.title,
    author: d.authors.join(', '),
    coverUrl: httpsUrl(d.thumbnail),
    isbn: d.isbn.trim().split(' ').pop() ?? '',
  }));
}

// ---------- 요청 처리 ----------

export async function handle(req: Request, store: Store, config: Config): Promise<unknown> {
  if (!config.entryCode || !config.sessionSecret) throw new ApiError(500, '서버 설정이 끝나지 않았어요.');
  const { body } = req;

  switch (body.action) {
    case 'state':
      return readState(store);

    case 'checkCode':
      await checkEntryCode(req, store, config);
      return { ok: true };

    case 'login': {
      await checkEntryCode(req, store, config);
      const member = await loadMember(store, body.memberId);
      const pin = String(body.pin ?? '');
      if (!/^\d{4}$/.test(pin)) throw new ApiError(400, 'PIN은 숫자 4자리예요.');
      if (!member.pinHash) {
        member.name = text(body.name, '이름을', 10);
        member.pinSalt = randomBytes(16).toString('hex');
        member.pinHash = hashPin(pin, member.pinSalt);
        await store.put(member);
      } else {
        await limitAttempts(store, member.pk, () => {
          if (!same(hashPin(pin, member.pinSalt!), member.pinHash!)) throw new ApiError(401, 'PIN이 맞지 않아요.');
        });
      }
      return { token: createToken(member, config.sessionSecret), memberId: body.memberId };
    }

    case 'updateProfile': {
      const { item } = await requireMember(req, store, config);
      await store.put({ ...item, name: text(body.name, '이름을', 10), photo: photo(body.photo) });
      return readState(store);
    }

    case 'setProgress': {
      // 누구 것인지는 요청이 아니라 로그인 정보에서만 가져온다. 남의 진행률은 바꿀 방법이 없다.
      const { id } = await requireMember(req, store, config);
      const value = body.value as number;
      const index = body.bookIndex as number;
      if (![0, 20, 40, 60, 80, 100].includes(value)) throw new ApiError(400, '진행률 값이 올바르지 않아요.');
      if (!Number.isInteger(index) || index < 0 || index >= BOOKS_PER_ROUND) {
        throw new ApiError(400, '책을 다시 선택해 주세요.');
      }
      const round = await store.get(`ROUND#${String(body.roundId)}`);
      if (!round || round.endDate) throw new ApiError(409, '이미 끝난 회차예요.');
      await store.put({ pk: progressKey(String(body.roundId), id, index), value });
      return readState(store);
    }

    case 'searchBooks': {
      await requireHost(req, store, config);
      const query = text(body.query, '검색어를', 100);
      if (!config.kakaoKey) throw new ApiError(503, '책 검색 키가 아직 없어요. 아래에서 직접 입력해 주세요.');
      return searchBooks(query, config.kakaoKey);
    }

    case 'startRound': {
      await requireHost(req, store, config);
      const books = Array.isArray(body.books) ? body.books.map(book) : [];
      if (books.length !== BOOKS_PER_ROUND) throw new ApiError(400, '책 5권을 모두 골라 주세요.');
      const startDate = date(body.startDate, '시작일을');
      const state = await readState(store);
      if (state.active) throw new ApiError(409, '진행 중인 회차를 먼저 완료해 주세요.');
      const number = (state.archive[0]?.number ?? 0) + 1;
      await store.put({ pk: `ROUND#${randomUUID()}`, number, books, startDate });
      return readState(store);
    }

    case 'finishRound': {
      await requireHost(req, store, config);
      const endDate = date(body.endDate, '종료일을');
      const round = await store.get(`ROUND#${String(body.roundId)}`);
      if (!round || round.endDate) throw new ApiError(409, '이미 끝난 회차예요.');
      if (endDate < (round.startDate as string)) throw new ApiError(400, '종료일이 시작일보다 빨라요.');
      await store.put({ ...round, endDate });
      return readState(store);
    }

    case 'resetPin': {
      await requireHost(req, store, config);
      if (body.memberId === HOST_ID) throw new ApiError(400, '호스트 PIN은 여기서 초기화할 수 없어요.');
      const member = await loadMember(store, body.memberId);
      await store.put({ ...member, pinHash: undefined, pinSalt: undefined, session: member.session + 1 });
      return readState(store);
    }

    default:
      throw new ApiError(400, '알 수 없는 요청이에요.');
  }
}

/** 오류까지 포함해 HTTP 응답 형태로 바꾼다. */
export async function respond(req: Request, store: Store, config: Config): Promise<{ status: number; json: string }> {
  try {
    return { status: 200, json: JSON.stringify(await handle(req, store, config)) };
  } catch (error) {
    if (error instanceof ApiError) return { status: error.status, json: JSON.stringify({ error: error.message }) };
    console.error(error);
    return { status: 500, json: JSON.stringify({ error: '서버에 문제가 생겼어요.' }) };
  }
}
