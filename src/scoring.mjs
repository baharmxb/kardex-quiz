export function gradeExam(exam, questions, answers) {
  const missed = questions.flatMap((question, index) => (
    answers[index] === question.correct ? [] : [{ ...question, selected: answers[index] }]
  ));
  return {
    id: crypto.randomUUID(), exam, date: new Date().toISOString(),
    total: questions.length, score: questions.length - missed.length,
    blank: answers.filter((answer) => answer === null).length, missed,
  };
}
