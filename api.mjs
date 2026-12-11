import { readFileSync } from 'node:fs';
import { gradeExam } from './src/scoring.mjs';

const exams = JSON.parse(readFileSync(new URL('./data/exams.json', import.meta.url), 'utf8'));

function respond(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

export async function quizApi(request, response, next) {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (!path.startsWith('/api/')) return next();
  const match = /^\/api\/exams\/(\d{1,2})(\/(?:grade|check))?$/.exec(path);
  const questions = match && exams[match[1]];
  if (!questions) return respond(response, 404, { error: 'آزمون پیدا نشد.' });
  if (!match[2] && request.method === 'GET') {
    return respond(response, 200, questions.map(({ correct, ...question }) => question));
  }
  if (!match[2] || request.method !== 'POST') {
    return respond(response, 405, { error: 'درخواست نامعتبر است.' });
  }

  try {
    let body = '';
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 4096) return respond(response, 413, { error: 'حجم پاسخ‌ها بیش از حد مجاز است.' });
    }
    const data = JSON.parse(body);
    if (match[2] === '/check') {
      const { number, answer } = data;
      if (!Number.isInteger(number) || number < 1 || number > questions.length ||
          !Number.isInteger(answer) || answer < 0 || answer > 3) {
        return respond(response, 400, { error: 'سؤال یا گزینه معتبر نیست.' });
      }
      const correctOption = questions[number - 1].correct;
      return respond(response, 200, { correct: correctOption === answer, correctOption });
    }

    const { answers } = data;
    if (!Array.isArray(answers) || answers.length !== questions.length ||
        !answers.every((value) => value === null || (Number.isInteger(value) && value >= 0 && value <= 3))) {
      return respond(response, 400, { error: 'پاسخ‌های آزمون کامل دریافت نشد.' });
    }
    return respond(response, 200, gradeExam(Number(match[1]), questions, answers));
  } catch {
    return respond(response, 400, { error: 'پاسخ‌ها قابل پردازش نیستند.' });
  }
}
