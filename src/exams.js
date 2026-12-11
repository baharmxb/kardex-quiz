import { gradeExam } from './scoring.mjs';

export function assetUrl(path) {
  return import.meta.env.BASE_URL + path;
}

async function request(path, options) {
  const response = await fetch(assetUrl(path), options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

export function loadExam(exam) {
  return import.meta.env.MODE === 'pages'
    ? request(`quiz-data/${exam}.json`)
    : request(`api/exams/${exam}`);
}

export async function submitExam({ exam, questions, answers }) {
  if (import.meta.env.MODE === 'pages') {
    const key = await request(`quiz-data/${exam}-answers.json`);
    if (!Array.isArray(key) || key.length !== questions.length ||
        !key.every((answer) => Number.isInteger(answer) && answer >= 0 && answer <= 3)) {
      throw new Error('کلید آزمون قابل خواندن نیست.');
    }
    return gradeExam(exam, questions.map((question, index) => ({
      ...question, correct: key[index],
    })), answers);
  }
  return request(`api/exams/${exam}/grade`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers }),
  });
}
