import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { localApi } from './dev/localApi';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [
      react(),
      localApi(
        {
          entryCode: env.ENTRY_CODE || 'local-dev',
          sessionSecret: 'local-development-only',
          kakaoKey: env.KAKAO_REST_API_KEY,
        },
        env.LOCAL_DATA_FILE || '.local-data.json',
      ),
    ],
    server: { watch: { ignored: ['**/.local-data.json'] } },
  };
});
