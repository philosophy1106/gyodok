import { useRef, useState } from 'react';
import type { Book, Member } from './types';

export function Avatar({ member, size = 36 }: { member: Pick<Member, 'name' | 'photo'>; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {member.photo ? <img src={member.photo} alt="" /> : [...member.name][0]}
    </span>
  );
}

export function Cover({ book }: { book: Book }) {
  const [failed, setFailed] = useState('');
  return (
    <span className="cover" title={book.title}>
      {book.coverUrl && failed !== book.coverUrl ? (
        <img
          src={book.coverUrl}
          alt={book.title}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(book.coverUrl)}
        />
      ) : (
        <span className="cover-title">{book.title}</span>
      )}
    </span>
  );
}

const STEPS = [20, 40, 60, 80, 100];

/** 5칸 진행 바. onChange가 없으면 읽기 전용. */
export function ProgressBar({ value, label, onChange }: { value: number; label: string; onChange?: (v: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null);
  const drag = useRef<{ start: number; moved: boolean } | null>(null);
  const shown = draft ?? value;
  const cells = STEPS.map((step) => <span key={step} className={step <= shown ? 'fill' : ''} />);

  if (!onChange) {
    return (
      <div className="bar readonly" role="img" aria-label={`${label} ${value}%`}>
        {cells}
      </div>
    );
  }

  const valueAt = (e: React.PointerEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(5, Math.ceil(((e.clientX - rect.left) / rect.width) * 5))) * 20;
  };
  const commit = (next: number) => {
    if (next !== value) onChange(next);
  };
  const cancel = () => {
    drag.current = null;
    setDraft(null);
  };

  return (
    <div
      className="bar"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={shown}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const start = valueAt(e);
        drag.current = { start, moved: false };
        setDraft(start);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const next = valueAt(e);
        if (next !== drag.current.start) drag.current.moved = true;
        setDraft(next);
      }}
      onPointerUp={(e) => {
        if (!drag.current) return;
        const next = valueAt(e);
        // 끌지 않고 지금 칸을 다시 누르면 한 칸 줄인다.
        commit(!drag.current.moved && next === value ? Math.max(0, value - 20) : next);
        cancel();
      }}
      onPointerCancel={cancel}
      onKeyDown={(e) => {
        const step = { ArrowRight: 20, ArrowUp: 20, ArrowLeft: -20, ArrowDown: -20 }[e.key];
        if (!step) return;
        e.preventDefault();
        commit(Math.max(0, Math.min(100, value + step)));
      }}
    >
      {cells}
    </div>
  );
}

export const today = () => new Date().toLocaleDateString('sv-SE');
export const formatDate = (date: string) => date.replaceAll('-', '.');
