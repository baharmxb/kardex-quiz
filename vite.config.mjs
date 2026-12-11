import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { quizApi } from './api.mjs';

const localApi = {
  name: 'kardex-quiz-api',
  configureServer(server) {
    server.middlewares.use((request, response, next) => void quizApi(request, response, next));
  },
  configurePreviewServer(server) {
    server.middlewares.use((request, response, next) => void quizApi(request, response, next));
  },
};

const pagesData = {
  name: 'kardex-pages-data',
  generateBundle() {
    const exams = JSON.parse(readFileSync(new URL('./data/exams.json', import.meta.url), 'utf8'));
    for (const [id, questions] of Object.entries(exams)) {
      this.emitFile({
        type: 'asset', fileName: `quiz-data/${id}.json`,
        source: JSON.stringify(questions.map(({ correct, ...question }) => question)),
      });
      this.emitFile({
        type: 'asset', fileName: `quiz-data/${id}-answers.json`,
        source: JSON.stringify(questions.map(({ correct }) => correct)),
      });
    }
    this.emitFile({ type: 'asset', fileName: '.nojekyll', source: '' });
  },
};

export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? './' : '/',
  build: { outDir: mode === 'pages' ? 'dist-pages' : 'dist' },
  plugins: [mode === 'pages' ? pagesData : localApi],
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**'] } },
}));
