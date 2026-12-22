import { defineFunction, secret } from '@aws-amplify/backend';

export const api = defineFunction({
  name: 'api',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 10,
  memoryMB: 512,
  environment: {
    ENTRY_CODE: secret('ENTRY_CODE'),
    SESSION_SECRET: secret('SESSION_SECRET'),
    KAKAO_REST_API_KEY: secret('KAKAO_REST_API_KEY'),
  },
});
