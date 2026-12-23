import type { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { respond } from './core';
import { dynamoStore } from './dynamoStore';
import { readSecret } from './secrets';

const store = dynamoStore(process.env.TABLE_NAME!);

export const handler: APIGatewayProxyHandlerV2 = async (event) => {
  let body: Record<string, unknown> = {};
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body;
    body = Object(JSON.parse(raw ?? '{}'));
  } catch {
    // 잘못된 JSON은 빈 요청으로 넘겨서 "알 수 없는 요청"으로 응답한다.
  }
  const kakaoKey = readSecret(process.env.KAKAO_REST_API_KEY);
  const { status, json } = await respond(
    {
      body,
      token: event.headers.authorization?.replace(/^Bearer /, ''),
      ip: event.requestContext.http.sourceIp,
    },
    store,
    {
      entryCode: readSecret(process.env.ENTRY_CODE),
      sessionSecret: readSecret(process.env.SESSION_SECRET),
      // 키를 아직 발급받지 않았으면 비밀값에 none을 넣는다.
      kakaoKey: kakaoKey === 'none' ? undefined : kakaoKey,
    },
  );
  return {
    statusCode: status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: json,
  };
};
