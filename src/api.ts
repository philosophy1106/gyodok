// 개발 중에는 vite.config.ts의 로컬 서버(/api)를, 배포본은 Amplify가 만든 주소를 쓴다.
const outputs = import.meta.glob<{ custom?: { apiUrl?: string } }>('../amplify_outputs.json', {
  eager: true,
  import: 'default',
});
const apiUrl = import.meta.env.DEV ? '/api' : Object.values(outputs)[0]?.custom?.apiUrl;

export class RequestError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function request<T>(action: string, body: object = {}, token?: string | null): Promise<T> {
  if (!apiUrl) throw new RequestError(0, '서버 주소가 설정되지 않았어요.');
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ ...body, action }),
  }).catch(() => {
    throw new RequestError(0, '연결할 수 없어요. 인터넷을 확인해 주세요.');
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new RequestError(res.status, data.error ?? '잠시 뒤에 다시 시도해 주세요.');
  return data as T;
}

// 시크릿 창처럼 저장이 막힌 곳에서도 앱은 동작해야 한다.
export const storage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(`gyodok.${key}`);
    } catch {
      return null;
    }
  },
  set(key: string, value: string | null) {
    try {
      if (value === null) localStorage.removeItem(`gyodok.${key}`);
      else localStorage.setItem(`gyodok.${key}`, value);
    } catch {
      // 저장하지 못하면 다음에 다시 입력하면 된다.
    }
  },
};
