import { useState } from 'react';
import type { Act } from './App';
import type { Member } from './types';
import { Avatar } from './ui';

/** 사진을 가운데 기준 정사각형으로 잘라 작은 JPEG으로 줄인다. */
async function shrink(file: File): Promise<string> {
  const size = 96;
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.85);
}

export function Profile({ me, members, act, onLeave }: { me: Member; members: Member[]; act: Act; onLeave: () => void }) {
  const [name, setName] = useState(me.name);
  const [photo, setPhoto] = useState(me.photo);
  const [message, setMessage] = useState('');

  return (
    <>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setMessage((await act('updateProfile', { name, photo })) ? '저장했어요' : '');
        }}
      >
        <div className="photo">
          <Avatar member={{ name: name || me.name, photo }} size={88} />
          <label className="link">
            사진 바꾸기
            <input
              type="file"
              accept="image/*"
              className="visually-hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  setPhoto(await shrink(file));
                  setMessage('');
                } catch {
                  setMessage('이 사진은 열 수 없어요');
                }
              }}
            />
          </label>
          {photo && <button type="button" className="link" onClick={() => setPhoto(null)}>사진 지우기</button>}
        </div>
        <label htmlFor="name">이름</label>
        <input id="name" value={name} maxLength={10} onChange={(e) => setName(e.target.value)} />
        <button className="primary" disabled={!name.trim()}>저장</button>
        <p className="hint" role="status">{message}</p>
      </form>

      {me.isHost && (
        <section>
          <h3>PIN 초기화</h3>
          {members.filter((m) => !m.isHost).map((m) => (
            <div className="member-row" key={m.id}>
              <Avatar member={m} />
              <span>{m.name}</span>
              <button
                className="secondary"
                disabled={!m.hasPin}
                onClick={() => {
                  if (confirm(`${m.name}의 PIN을 초기화할까요? 다시 들어올 때 새 PIN을 정하게 돼요.`)) {
                    void act('resetPin', { memberId: m.id });
                  }
                }}
              >
                {m.hasPin ? '초기화' : 'PIN 없음'}
              </button>
            </div>
          ))}
        </section>
      )}

      <button className="link leave" onClick={onLeave}>이 기기에서 나가기</button>
    </>
  );
}
