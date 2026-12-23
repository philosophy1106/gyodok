# 실행과 배포

프로젝트 소개는 [README](../README.md)에 있다.

## 로컬에서 실행

```sh
npm install
npm run dev
```

AWS 없이 바로 실행된다. 로컬 입장 코드는 `local-dev`이고, 데이터는 `.local-data.json`에 저장된다. 이 파일을 지우고 다시 실행하면 처음 상태가 된다.
입장 코드나 카카오 키를 바꾸려면 `.env.example`을 `.env.local`로 복사해서 고친다.

PowerShell에서 `npm.ps1`을 실행할 수 없다는 오류가 나면 `npm.cmd run dev`로 실행한다.

```sh
npm test            # 권한 규칙 테스트
npm run typecheck
```

## 배포 (AWS Amplify)

`main`에 푸시하면 자동으로 배포된다. 처음 한 번만 아래 설정이 필요하다.

1. AWS Amplify 콘솔에서 이 GitHub 저장소의 `main`을 연결한다. 빌드 설정은 `amplify.yml`을 쓴다.
2. **Hosting → Secrets**에 아래 세 값을 넣는다. 환경 변수(Environment variables)에 넣으면 서버가 읽지 못한다.

   | 이름 | 값 |
   | --- | --- |
   | `ENTRY_CODE` | 친구들에게 알려 줄 입장 코드. 추측하기 어려운 새 값으로 정한다. 저장소의 어떤 파일에도 적지 않는다 |
   | `SESSION_SECRET` | 긴 무작위 문자열. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
   | `KAKAO_REST_API_KEY` | [카카오 디벨로퍼스](https://developers.kakao.com)의 REST API 키. 아직 없으면 `none` |

3. 다시 배포한다.
4. **친구들에게 코드를 알려 주기 전에 먼저 들어가서 "호스트" 자리의 PIN을 정한다.** 비어 있는 자리는 코드를 아는 사람이 먼저 차지할 수 있다.

## 호스트가 PIN을 잊었을 때

DynamoDB 표에서 `MEMBER#m1` 항목의 `pinHash`를 지우고, 다시 들어가 새로 정한다.
