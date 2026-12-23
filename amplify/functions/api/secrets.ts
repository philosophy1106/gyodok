/** 비밀값이 등록되지 않으면 Amplify는 이 안내 문구를 값 자리에 그대로 남긴다. */
const UNRESOLVED = '<value will be resolved during runtime>';

/** 등록되지 않은 비밀값은 빈 값으로 본다. 공개된 문구가 입장 코드나 서명 키로 쓰이면 안 된다. */
export function readSecret(value: string | undefined): string {
  return !value || value === UNRESOLVED ? '' : value.trim();
}
