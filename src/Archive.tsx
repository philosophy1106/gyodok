import { useState } from 'react';
import type { Act } from './App';
import { request } from './api';
import type { AppState, Book, Round } from './types';
import { Cover, formatDate, today } from './ui';

interface Props {
  state: AppState;
  isHost: boolean;
  token: string | null;
  act: Act;
}

export function Archive({ state, isHost, token, act }: Props) {
  const [creating, setCreating] = useState(false);

  if (creating && !state.active) {
    return <NewRound token={token} act={act} onClose={() => setCreating(false)} />;
  }

  return (
    <>
      {isHost && state.active && <FinishRound round={state.active} act={act} />}
      {isHost && !state.active && (
        <button className="primary" onClick={() => setCreating(true)}>새 회차 시작</button>
      )}
      {state.archive.length === 0 && (
        <div className="empty">
          <p>아직 마친 교환독서가 없어요</p>
          <p className="hint">회차를 완료하면 책 5권이 여기에 남아요</p>
        </div>
      )}
      {state.archive.map((round) => (
        <article className="round" key={round.id}>
          <header>
            <h2>{round.number}회차</h2>
            <span className="hint">{formatDate(round.startDate)} ~ {formatDate(round.endDate!)}</span>
          </header>
          <div className="covers">
            {round.books.map((b, i) => <Cover key={i} book={b} />)}
          </div>
        </article>
      ))}
    </>
  );
}

function FinishRound({ round, act }: { round: Round; act: Act }) {
  const [endDate, setEndDate] = useState(today);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="round active"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!confirm(`${round.number}회차를 완료할까요? 완료하면 진행률을 더 바꿀 수 없어요.`)) return;
        setBusy(true);
        await act('finishRound', { roundId: round.id, endDate });
        setBusy(false);
      }}
    >
      <header>
        <h2>{round.number}회차 진행 중</h2>
        <span className="hint">{formatDate(round.startDate)} ~</span>
      </header>
      <label htmlFor="end-date">종료일</label>
      <div className="inline">
        <input id="end-date" type="date" required min={round.startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        <button className="primary" disabled={busy}>완료</button>
      </div>
    </form>
  );
}

function NewRound({ token, act, onClose }: { token: string | null; act: Act; onClose: () => void }) {
  const [books, setBooks] = useState<Book[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Book[] | null>(null);
  const [manual, setManual] = useState({ title: '', author: '' });
  const [startDate, setStartDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const full = books.length === 5;

  const search = async () => {
    setBusy(true);
    setError('');
    try {
      setResults(await request<Book[]>('searchBooks', { query }, token));
    } catch (e) {
      setResults(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="new-round">
      <header>
        <h2>새 회차</h2>
        <button className="link" onClick={onClose}>취소</button>
      </header>

      <h3>책 {books.length} / 5</h3>
      <div className="covers slots">
        {Array.from({ length: 5 }, (_, i) =>
          books[i] ? (
            <button key={i} aria-label={`${books[i].title} 빼기`} onClick={() => setBooks(books.filter((_, j) => j !== i))}>
              <Cover book={books[i]} />
            </button>
          ) : (
            <span className="cover blank" key={i}>{i + 1}</span>
          ),
        )}
      </div>

      {full ? (
        <p className="hint">5권을 다 골랐어요. 표지를 누르면 뺄 수 있어요.</p>
      ) : (
        <>
          <form className="inline" onSubmit={(e) => { e.preventDefault(); void search(); }}>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="제목이나 저자로 검색" aria-label="책 검색" />
            <button className="secondary" disabled={busy || !query.trim()}>검색</button>
          </form>
          {error && <p className="error" role="alert">{error}</p>}
          {results?.length === 0 && <p className="hint">검색 결과가 없어요. 아래에서 직접 입력할 수 있어요.</p>}
          <ul className="results">
            {results?.map((b, i) => {
              const added = books.some((x) => x.title === b.title && x.isbn === b.isbn);
              return (
                <li key={i}>
                  <Cover book={b} />
                  <span><b>{b.title}</b><small>{b.author}</small></span>
                  <button className="secondary" disabled={added} onClick={() => setBooks([...books, b])}>
                    {added ? '추가됨' : '추가'}
                  </button>
                </li>
              );
            })}
          </ul>
          <details>
            <summary>직접 입력하기</summary>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                setBooks([...books, { title: manual.title.trim(), author: manual.author.trim(), coverUrl: '', isbn: '' }]);
                setManual({ title: '', author: '' });
              }}
            >
              <input value={manual.title} onChange={(e) => setManual({ ...manual, title: e.target.value })} placeholder="제목" aria-label="제목" />
              <input value={manual.author} onChange={(e) => setManual({ ...manual, author: e.target.value })} placeholder="저자 (선택)" aria-label="저자" />
              <button className="secondary" disabled={!manual.title.trim()}>추가</button>
            </form>
          </details>
        </>
      )}

      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await act('startRound', { books, startDate });
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <label htmlFor="start-date">시작일</label>
        <input id="start-date" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        <button className="primary" disabled={busy || !full}>회차 시작</button>
      </form>
    </div>
  );
}
