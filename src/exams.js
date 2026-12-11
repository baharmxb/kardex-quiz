import { gradeExam } from './scoring.mjs';

const answerKeys = new Map();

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

function loadAnswerKey(exam, total) {
  if (!answerKeys.has(exam)) {
    answerKeys.set(exam, request(`quiz-data/${exam}-answers.json`).then((key) => {
      if (!Array.isArray(key) || key.length !== total ||
          !key.every((answer) => Number.isInteger(answer) && answer >= 0 && answer <= 3)) {
        throw new Error('کلید آزمون قابل خواندن نیست.');
      }
      return key;
    }).catch((error) => {
      answerKeys.delete(exam);
      throw error;
    }));
  }
  return answerKeys.get(exam);
}

function postExam(exam, action, data) {
  return request(`api/exams/${exam}/${action}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

export async function checkAnswer(exam, number, answer) {
  if (import.meta.env.MODE === 'pages') {
    const key = await loadAnswerKey(exam, 30);
    return key[number - 1];
  }
  const result = await postExam(exam, 'check', { number, answer });
  return result.correctOption;
}

export async function submitExam({ exam, questions, answers, topic, batch, title }) {
  if (topic) {
    const graded = await Promise.all(questions.map(async (question, index) => ({
      ...question,
      correct: await checkAnswer(question.exam, question.number, answers[index] ?? 0),
    })));
    return { ...gradeExam(null, graded, answers), topic, batch, title };
  }
  if (import.meta.env.MODE === 'pages') {
    const key = await loadAnswerKey(exam, questions.length);
    return gradeExam(exam, questions.map((question, index) => ({
      ...question, correct: key[index],
    })), answers);
  }
  return postExam(exam, 'grade', { answers });
}
