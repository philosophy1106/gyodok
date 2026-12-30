import { useState } from 'react';
import type { AppState, Member } from './types';
import { Avatar, Cover, ProgressBar } from './ui';

interface Props {
  state: AppState;
  me: Member | null;
  onChange: (bookIndex: number, value: number) => void;
}

function NoRound({ me }: { me: Member | null }) {
  return (
    <div className="empty">
      <p>진행 중인 교환독서가 없어요</p>
      <p className="hint">{me?.isHost ? '아카이브 탭에서 새 회차를 시작해 주세요' : '호스트가 회차를 시작하면 여기에 보여요'}</p>
    </div>
  );
}

export function MyProgress({ state, me, onChange }: Props) {
  const mine = me ? state.progress[me.id] : [];
  // 처음에는 아직 다 읽지 않은 첫 번째 책을 고른다.
  const [selected, setSelected] = useState(() => Math.max(0, mine.findIndex((v) => v < 100)));
  if (!state.active) return <NoRound me={me} />;

  const book = state.active.books[selected];
  const others = state.members.filter((m) => m.id !== me?.id);

  return (
    <>
      <div className="chips">
        {state.active.books.map((b, i) => (
          <button
            key={i}
            aria-pressed={i === selected}
            aria-label={`${b.title}${mine[i] === 100 ? ' (읽음)' : ''}`}
            className={mine[i] === 100 ? 'done' : ''}
            onClick={() => setSelected(i)}
          >
            <Cover book={b} />
          </button>
        ))}
      </div>
      <div className="book-title">
        <h2>{book.title}</h2>
        {book.author && <p className="hint">{book.author}</p>}
      </div>

      {me && (
        <section className="mine">
          <div className="progress-row">
            <Avatar member={me} />
            <span className="name">{me.name}</span>
            <ProgressBar value={mine[selected]} label="내 진행률" onChange={(v) => onChange(selected, v)} />
            <b>{mine[selected]}</b>
          </div>
          <div className="scale" aria-hidden="true">
            {[20, 40, 60, 80, 100].map((n) => <span key={n}>{n}</span>)}
          </div>
        </section>
      )}

      <section>
        <h3>{me ? '친구들' : '모두의 진행률'}</h3>
        {others.map((m) => (
          <div className="progress-row" key={m.id}>
            <Avatar member={m} />
            <span className="name">{m.name}</span>
            <ProgressBar value={state.progress[m.id][selected]} label={`${m.name} 진행률`} />
            <b>{state.progress[m.id][selected]}</b>
          </div>
        ))}
      </section>
    </>
  );
}

export function ReadGrid({ state, me, onChange }: Props) {
  if (!state.active) return <NoRound me={me} />;
  const { books } = state.active;

  return (
    <>
      <table className="grid">
        <thead>
          <tr>
            <td />
            {books.map((b, i) => <th key={i} scope="col"><Cover book={b} /></th>)}
          </tr>
        </thead>
        <tbody>
          {state.members.map((m) => (
            <tr key={m.id} className={m.id === me?.id ? 'my-row' : ''}>
              <th scope="row">
                <Avatar member={m} size={30} />
                <span>{m.name}</span>
              </th>
              {books.map((b, i) => {
                const read = state.progress[m.id][i] === 100;
                const label = `${m.name}, ${b.title}, ${read ? '읽음' : '안 읽음'}`;
                return (
                  <td key={i}>
                    {m.id === me?.id ? (
                      <button
                        className={`cell ${read ? 'on' : ''}`}
                        aria-pressed={read}
                        aria-label={label}
                        onClick={() => onChange(i, read ? 0 : 100)}
                      />
                    ) : (
                      <span className={`cell ${read ? 'on' : ''}`} role="img" aria-label={label} />
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {me && <p className="hint">내 줄을 누르면 읽음, 한 번 더 누르면 취소돼요.<br />취소하면 진행률은 0이 돼요.</p>}
    </>
  );
}
