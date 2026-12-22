import { useState } from 'react';
import icon from '../assets/icon.svg';
import { request, storage } from './api';
import type { Session } from './App';
import type { Member } from './types';
import { Avatar } from './ui';

interface Props {
  members: Member[] | null;
  onGuest: () => void;
  onLogin: (session: Session) => void;
}

export function Entry({ members, onGuest, onLogin }: Props) {
  const [code, setCode] = useState(storage.get('code') ?? '');
  const [checked, setChecked] = useState(false);
  const [memberId, setMemberId] = useState('');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  if (!checked) {
    return (
      <form
        className="entry"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(async () => {
            await request('checkCode', { code });
            storage.set('code', code);
            setChecked(true);
          });
        }}
      >
        <img src={icon} width="72" height="72" alt="" />
        <h1>교환독서</h1>
        <p>친구에게 받은 입장 코드를 넣어 주세요</p>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="입장 코드"
          aria-label="입장 코드"
          autoCapitalize="none"
          autoComplete="off"
        />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy || !code.trim()}>입장</button>
        <button type="button" className="link" onClick={onGuest}>코드 없이 구경만 하기</button>
      </form>
    );
  }

  const selected = members?.find((m) => m.id === memberId);
  const isNew = selected && !selected.hasPin;

  return (
    <form
      className="entry"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(async () => onLogin(await request<Session>('login', { code, memberId, name, pin })));
      }}
    >
      <h1>나는 누구?</h1>
      <div className="pick">
        {members?.map((m) => (
          <button
            type="button"
            key={m.id}
            aria-pressed={m.id === memberId}
            onClick={() => {
              setMemberId(m.id);
              setPin('');
              setError('');
            }}
          >
            <Avatar member={m} size={44} />
            <span>{m.name}</span>
          </button>
        ))}
      </div>
      {selected && (
        <>
          {isNew && (
            <>
              <p>처음이네요. 이름과 PIN을 정해 주세요</p>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="이름" aria-label="이름" maxLength={10} />
            </>
          )}
          <input
            className="pin"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            placeholder="PIN 4자리"
            aria-label="PIN 4자리"
          />
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy || !selected || pin.length !== 4 || (isNew && !name.trim())}>
        {isNew ? '이 PIN으로 시작' : '들어가기'}
      </button>
      {selected && !isNew && <p className="hint">PIN을 잊었으면 호스트에게 초기화를 부탁하세요</p>}
    </form>
  );
}
