import { useCallback, useEffect, useRef, useState } from 'react';
import { RequestError, request, storage } from './api';
import { Archive } from './Archive';
import { Entry } from './Entry';
import { Profile } from './Profile';
import { MyProgress, ReadGrid } from './Reading';
import type { AppState } from './types';
import { Avatar } from './ui';

export interface Session {
  token: string;
  memberId: string;
}

/** 서버에 요청하고, 돌아온 최신 상태를 화면에 반영한다. 실패하면 false. */
export type Act = (action: string, body: object) => Promise<boolean>;

const TABS = ['내 진행', '읽은 책', '아카이브'] as const;
const POLL_MS = 5000;

function loadSession(): Session | null {
  try {
    return JSON.parse(storage.get('session') ?? 'null');
  } catch {
    return null;
  }
}

export function App() {
  const [session, setSession] = useState(loadSession);
  const [guest, setGuest] = useState(false);
  const [state, setState] = useState<AppState | null>(null);
  const [tab, setTab] = useState(0);
  const [showProfile, setShowProfile] = useState(false);
  const [error, setError] = useState('');
  // 저장하는 동안 도착한 옛 조회 결과가 화면을 되돌리지 않게 한다.
  const version = useRef(0);
  const pending = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const refresh = useCallback(async () => {
    const started = version.current;
    try {
      const next = await request<AppState>('state');
      if (started === version.current && pending.current === 0) setState(next);
      setError((e) => (e.startsWith('연결') ? '' : e));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const poll = () => {
      if (!document.hidden) void refresh();
    };
    const timer = setInterval(poll, POLL_MS);
    document.addEventListener('visibilitychange', poll);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [refresh]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(''), 4000);
    return () => clearTimeout(timer);
  }, [error]);

  const leave = useCallback(() => {
    storage.set('session', null);
    setSession(null);
    setGuest(false);
    setShowProfile(false);
  }, []);

  const act: Act = (action, body) => {
    version.current++;
    pending.current++;
    // 빠르게 여러 번 바꿔도 누른 순서대로 저장한다.
    const run = queue.current.then(async () => {
      try {
        const next = await request<AppState>(action, body, session?.token);
        pending.current--;
        if (pending.current === 0) setState(next);
        return true;
      } catch (e) {
        pending.current--;
        setError((e as Error).message);
        if (e instanceof RequestError && e.status === 401) leave();
        await refresh();
        return false;
      }
    });
    queue.current = run;
    return run;
  };

  if (!session && !guest) {
    return (
      <Entry
        members={state?.members ?? null}
        onGuest={() => setGuest(true)}
        onLogin={(next) => {
          storage.set('session', JSON.stringify(next));
          setSession(next);
          void refresh();
        }}
      />
    );
  }

  if (!state) return <div className="loading">{error || '불러오는 중…'}</div>;

  const me = state.members.find((m) => m.id === session?.memberId) ?? null;

  const setProgress = (bookIndex: number, value: number) => {
    if (!me || !state.active) return;
    const row = state.progress[me.id].map((v, i) => (i === bookIndex ? value : v));
    setState({ ...state, progress: { ...state.progress, [me.id]: row } });
    void act('setProgress', { roundId: state.active.id, bookIndex, value });
  };

  return (
    <div className="app">
      <header className="appbar">
        <h1>{showProfile ? '프로필' : ['진행 상황', '읽은 책', '아카이브'][tab]}</h1>
        {me ? (
          <button className="profile-button" onClick={() => setShowProfile(!showProfile)} aria-label="프로필">
            <Avatar member={me} />
          </button>
        ) : (
          <button className="link" onClick={leave}>
            게스트 · 입장하기
          </button>
        )}
      </header>
      <nav className="tabbar">
        {TABS.map((label, i) => (
          <button
            key={label}
            aria-current={!showProfile && tab === i ? 'page' : undefined}
            onClick={() => {
              setTab(i);
              setShowProfile(false);
            }}
          >
            <TabIcon index={i} />
            {label}
          </button>
        ))}
      </nav>
      <main>
        {showProfile && me ? (
          <Profile me={me} members={state.members} act={act} onLeave={leave} />
        ) : tab === 0 ? (
          <MyProgress key={state.active?.id} state={state} me={me} onChange={setProgress} />
        ) : tab === 1 ? (
          <ReadGrid state={state} me={me} onChange={setProgress} />
        ) : (
          <Archive state={state} isHost={me?.isHost ?? false} token={session?.token ?? null} act={act} />
        )}
      </main>
      {error && (
        <div className="toast" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

function TabIcon({ index }: { index: number }) {
  const paths = [
    'M4 9h16v6H4zM4 9h9v6H4z',
    'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    'M5 4h4v16H5zM10 4h4v16h-4zM15.5 5l3.5-1 2 15-3.5 1z',
  ];
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[index]} />
    </svg>
  );
}
