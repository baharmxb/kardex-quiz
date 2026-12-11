import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { assetUrl, checkAnswer, loadExam, submitExam } from './exams.js';
import topics from '../data/topics.json';
import './styles.css';

const fa = new Intl.NumberFormat('fa-IR');
const dateFormat = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' });
const total = 30;
const examIds = Array.from({ length: 20 }, (_, i) => i + 1);
const batchSize = 10;
const mistakeStorage = 'kardex-mistakes-v1';
const topicByQuestion = new Map(topics.flatMap((topic) =>
  topic.questions.map(([exam, number]) => [`${exam}:${number}`, topic.id])));
const questionKey = ({ exam, number }) => `${exam}:${number}`;
const attemptTitle = (attempt) => attempt.title ?? `آزمون ${fa.format(attempt.exam)}`;
const draftKey = (run) => run.topic ? `topic-${run.topic}-${run.batch}` : run.exam;

function readStorage(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

function Figures({ images }) {
  return images.length ? <div className="figures">
    {images.map((image, index) => <img key={image} src={assetUrl(image)} alt={`شکل سؤال ${fa.format(index + 1)}`} />)}
  </div> : null;
}

function QuestionCard({ question, selected, onSelect, feedback, retryFeedback, position, reviewing = false }) {
  const imageOptions = question.options.every((option) => option.image);
  const outcome = feedback?.outcome;
  const reveal = reviewing || outcome === 'incorrect' || outcome === 'correct';
  const correct = reviewing ? question.correct : feedback?.correct;
  return <article className="paper">
    <div className="paper-number">{position ?? `سؤال ${fa.format(question.number)} از ${fa.format(total)}`}</div>
    <h2 className="question-text">{question.text}</h2>
    <Figures images={question.figures} />
    <div className={`options ${imageOptions ? 'picture-options' : ''}`}
      role={reviewing ? undefined : 'group'} aria-label="گزینه‌ها">
      {question.options.map((option, index) => {
        const indicator = reveal && (index === correct ? 'correct' : index === selected ? 'incorrect' : '');
        const children = <>
          <span className="option-number">{fa.format(index + 1)}</span>
          {option.image ? <img src={assetUrl(option.image)} alt={`تصویر گزینهٔ ${fa.format(index + 1)}`} />
            : <span className="option-text">{option.text}</span>}
          {indicator && (reviewing || outcome === 'incorrect') && <span className={`option-badge ${indicator}`}>
            {indicator === 'correct' ? 'پاسخ درست' : 'انتخاب شما'}
          </span>}
        </>;
        return reviewing
          ? <div className={`option ${indicator || ''}`} key={index}>{children}</div>
          : <button className={`option ${indicator || (index === selected ? 'selected' : '')}`}
            type="button" key={index} disabled={selected !== null}
            aria-pressed={index === selected} onClick={() => onSelect(index)}>{children}</button>;
      })}
    </div>
    {!reviewing && <div role="status" aria-atomic="true">
      {selected !== null && <div className={`answer-feedback ${outcome || ''}`}>
        {outcome === 'correct' && 'پاسخ شما درست است.'}
        {outcome === 'incorrect' && `پاسخ شما اشتباه است. گزینهٔ ${fa.format(correct + 1)} درست است.`}
        {outcome === 'error' && <>
          <span>بررسی پاسخ انجام نشد.</span>
          <button type="button" className="button outline" onClick={retryFeedback}>تلاش دوباره</button>
        </>}
        {!feedback && 'در حال بررسی پاسخ…'}
      </div>}
    </div>}
  </article>;
}

function Home({ attempts, drafts, start }) {
  const count = new Set(attempts.map((attempt) => attempt.exam)).size;
  const latest = new Map();
  attempts.forEach((attempt) => { if (!latest.has(attempt.exam)) latest.set(attempt.exam, attempt); });
  return <>
    <section className="hero">
      <div className="hero-copy">
        <p className="hero-label">شبیه‌ساز آزمون آیین‌نامه</p>
        <h1>آماده‌اید آزمون بدهید؟</h1>
        <p>یکی از ۲۰ کاردکس را انتخاب کنید. بعد از هر آزمون، نمره و سؤال‌های نیازمند مرور را در کارنامه ببینید.</p>
        <a className="button accent" href="#exam-list">انتخاب آزمون</a>
      </div>
      <div className="road-art" aria-hidden="true">
        <div className="road-lane lane-one" /><div className="road-lane lane-two" />
        <div className="sign-circle"><span></span></div>
        <div className="sign-stop"><span>ایست</span></div>
        <div className="sign-pole" />
      </div>
    </section>
    <section className="exam-section" id="exam-list">
      <div className="section-title">
        <div><h2>آزمون‌ها</h2><p>هر آزمون ۳۰ سؤال دارد.</p></div>
        <span className="summary-pill">{fa.format(count)} از ۲۰ آزمون انجام‌شده</span>
      </div>
      <div className="exam-grid">
        {examIds.map((id) => {
          const previous = latest.get(id);
          const draft = drafts[id];
          return <button className="exam-tile" type="button" key={id} onClick={() => start(id)}
            aria-label={`آزمون ${fa.format(id)}، ${draft ? 'ادامهٔ آزمون' : 'شروع آزمون'}`}>
            <span className="exam-tile-number">{fa.format(id)}</span>
            <span><strong>آزمون {fa.format(id)}</strong>
              <small>{draft ? 'ادامهٔ آزمون' : previous ? `آخرین نمره ${fa.format(previous.score)} از ۳۰` : 'شروع آزمون'}</small>
            </span>
          </button>;
        })}
      </div>
    </section>
  </>;
}

function Reports({ attempts, showResult, showReview, goHome }) {
  return <section className="report-page">
    <div className="section-title"><div><h1>کارنامهٔ آزمون‌ها</h1><p>نمره و اشتباه‌های هر بار شرکت در آزمون</p></div></div>
    {attempts.length ? <div className="report-list">
      {attempts.map((attempt) => <article className="report-row" key={attempt.id}>
        <div><h2>{attemptTitle(attempt)}</h2><p>{dateFormat.format(new Date(attempt.date))}</p></div>
        <strong className="report-score">{fa.format(attempt.score)} <small>از {fa.format(attempt.total)}</small></strong>
        <div className="report-actions">
          <button type="button" className="button subtle" onClick={() => showResult(attempt)}>جزئیات</button>
          {!!attempt.missed.length &&
            <button type="button" className="button outline" onClick={() => showReview(attempt)}>مرور اشتباه‌ها</button>}
        </div>
      </article>)}
    </div> : <div className="empty">
      <h2>هنوز آزمونی ثبت نشده است</h2><p>پس از ثبت اولین آزمون، نمرهٔ آن اینجا نمایش داده می‌شود.</p>
      <button className="button primary" onClick={goHome}>انتخاب آزمون</button>
    </div>}
  </section>;
}

function Result({ attempt, review, reports, retry, saved }) {
  return <section className="result-page">
    <div className="result-panel">
      <p className="hero-label">نتیجهٔ {attemptTitle(attempt)}</p>
      <h1>نمرهٔ شما</h1>
      <div className="score-orbit" style={{ '--percent': `${attempt.score / attempt.total * 100}%` }}>
        <div><strong>{fa.format(attempt.score)}</strong><span>از {fa.format(attempt.total)}</span></div>
      </div>
      <div className="metrics">
        <div><strong>{fa.format(attempt.score)}</strong><span>درست</span></div>
        <div><strong>{fa.format(attempt.missed.length - attempt.blank)}</strong><span>اشتباه</span></div>
        <div><strong>{fa.format(attempt.blank)}</strong><span>بی‌پاسخ</span></div>
      </div>
      {!saved && <p role="status">فضای ذخیرهٔ مرورگر در دسترس نبود. این کارنامه در همین جلسه قابل مشاهده است.</p>}
      <div className="result-actions">
        {attempt.missed.length > 0 && <button className="button accent" onClick={review}>مرور اشتباه‌ها</button>}
        <button className="button light-outline" onClick={reports}>مشاهدهٔ کارنامه</button>
      </div>
    </div>
    <button className="button subtle retry" onClick={retry}>شروع دوبارهٔ همین آزمون</button>
  </section>;
}

function Review({ attempt, back }) {
  const [filter, setFilter] = useState('all');
  const visible = attempt.missed.filter((question) => filter === 'all' ||
    (filter === 'blank' ? question.selected === null : question.selected !== null));
  return <section className="review-page">
    <div className="section-title">
      <div><p>{attemptTitle(attempt)}</p><h1>مرور اشتباه‌ها</h1></div>
      <button className="button outline" onClick={back}>بازگشت به کارنامه</button>
    </div>
    <div className="filters" aria-label="فیلتر سؤال‌ها">
      {[['all', 'همه', attempt.missed.length], ['wrong', 'اشتباه', attempt.missed.length - attempt.blank],
        ['blank', 'بی‌پاسخ', attempt.blank]].map(([key, title, count]) =>
        <button aria-pressed={key === filter} type="button" key={key} onClick={() => setFilter(key)}>
          {title} <span>{fa.format(count)}</span>
        </button>)}
    </div>
    <div className="review-list">
      {visible.map((question) => <div key={questionKey(question)}>
        <div className="review-label">{question.selected === null ? 'بی‌پاسخ' : 'پاسخ اشتباه'}</div>
        <QuestionCard question={question} selected={question.selected}
          position={question.exam ? `آزمون ${fa.format(question.exam)} · سؤال ${fa.format(question.number)}` : undefined}
          reviewing />
      </div>)}
      {!visible.length && <div className="empty">سؤالی در این دسته وجود ندارد.</div>}
    </div>
  </section>;
}

function Topics({ start, drafts }) {
  const [selected, setSelected] = useState(null);
  const topic = topics.find(({ id }) => id === selected);
  return <section className="topics-page">
    <header className="study-header">
      <h1>آزمون موضوعی</h1>
      <p>موضوعی را انتخاب کن و هر بار تا ۱۰ سؤال همان موضوع را تمرین کن.</p>
    </header>
    {topic ? <section className="topic-detail" style={{ '--topic-color': topic.color }}>
      <button className="button outline" onClick={() => setSelected(null)}>همهٔ موضوع‌ها</button>
      <h2>{topic.title}</h2><p>{topic.cue}</p>
      <div className="topic-grid">
        {Array.from({ length: Math.ceil(topic.questions.length / batchSize) }, (_, batch) =>
          <button type="button" className="topic-tile" key={batch} onClick={() => start(topic.id, batch)}>
            <strong>نوبت {fa.format(batch + 1)}</strong>
            <span>{drafts[draftKey({ topic: topic.id, batch })] ? 'ادامهٔ آزمون' :
              `${fa.format(Math.min(batchSize, topic.questions.length - batch * batchSize))} سؤال`}</span>
          </button>)}
      </div>
    </section> : <div className="topic-grid">
      {topics.map(({ id, title, color, questions }) =>
        <button type="button" key={id} className="topic-tile" style={{ '--topic-color': color }} onClick={() => setSelected(id)}>
          <strong>{title}</strong><span>{fa.format(questions.length)} سؤال</span>
        </button>)}
    </div>}
  </section>;
}

function Mistakes({ mistakes, goHome }) {
  const [topic, setTopic] = useState('');
  const all = Object.values(mistakes).reverse();
  const visible = all.filter((question) => !topic || topicByQuestion.get(questionKey(question)) === topic);
  return <section className="review-page mistakes-page">
    <header className="study-header">
      <h1>دفتر اشتباه‌ها</h1>
      <p>سؤال‌هایی که دست‌کم یک‌بار غلط جواب داده‌ای، با پاسخ درستشان اینجا می‌مانند.</p>
    </header>
    {all.length ? <>
      <div className="mistake-filter">
        <label htmlFor="mistake-topic">موضوع</label>
        <select id="mistake-topic" value={topic} onChange={(event) => setTopic(event.target.value)}>
          <option value="">همهٔ موضوع‌ها</option>
          {topics.filter(({ id }) => all.some((q) => topicByQuestion.get(questionKey(q)) === id))
            .map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
        </select>
        <span>{fa.format(visible.length)} سؤال</span>
      </div>
      <div className="review-list">
        {visible.map((question) => <details className="mistake-card" key={questionKey(question)}>
          <summary><small>آزمون {fa.format(question.exam)} · سؤال {fa.format(question.number)}</small>
            <span>{question.text}</span></summary>
          <QuestionCard question={question} selected={question.selected} reviewing
            position={`آزمون ${fa.format(question.exam)} · سؤال ${fa.format(question.number)}`} />
        </details>)}
      </div>
    </> : <div className="empty">
      <h2>هنوز اشتباهی ثبت نشده است</h2>
      <button type="button" className="button primary" onClick={goHome}>انتخاب آزمون</button>
    </div>}
  </section>;
}

function Exam({ run, change, finish, busy, recordMistake }) {
  const [confirm, setConfirm] = useState(false);
  const [results, setResults] = useState({});
  const confirmation = useRef(null);
  const answered = run.answers.filter((answer) => answer !== null).length;
  const count = run.questions.length;
  const last = run.index === count - 1;
  const question = run.questions[run.index];
  const selected = run.answers[run.index];
  const exam = question.exam ?? run.exam;
  const key = questionKey({ exam, number: question.number });
  const feedback = results[key];
  useEffect(() => {
    if (confirm && !confirmation.current.open) confirmation.current.showModal();
  }, [confirm]);
  useEffect(() => {
    if (selected === null || feedback) return;
    let active = true;
    function save(result) {
      if (active) setResults((previous) => ({ ...previous, [key]: result }));
    }
    checkAnswer(exam, question.number, selected)
      .then((correct) => {
        if (correct !== selected) recordMistake({ ...question, exam, correct, selected });
        save({ correct, outcome: correct === selected ? 'correct' : 'incorrect' });
      })
      .catch(() => save({ outcome: 'error' }));
    return () => { active = false; };
  }, [exam, key, question, selected, feedback, recordMistake]);

  function retryFeedback() {
    setResults((previous) => ({ ...previous, [key]: undefined }));
  }

  function navigate(index) {
    change({ ...run, index });
    window.scrollTo({ top: 0 });
  }
  return <section className={`exam-page ${run.topic ? 'topic-exam' : ''}`}>
    <div className="exam-heading">
      <h1>{attemptTitle(run)}</h1>
      <span>{fa.format(answered)} از {fa.format(count)} پاسخ داده‌شده</span>
    </div>
    <progress max={count} value={answered} aria-label="پیشرفت پاسخ‌دهی" />
    <QuestionCard key={run.index} question={question} selected={selected}
      position={`سؤال ${fa.format(run.index + 1)} از ${fa.format(count)}`}
      feedback={feedback} retryFeedback={retryFeedback}
      onSelect={(value) => change({ ...run, answers: run.answers.map((answer, index) => index === run.index ? value : answer) })} />
    <div className="exam-controls">
      <button type="button" className="button outline" disabled={!run.index || busy}
        onClick={() => navigate(run.index - 1)}>سؤال قبل</button>
      {last
        ? <button type="button" className="button primary" disabled={busy}
          onClick={() => answered === count ? finish() : setConfirm(true)}>
          {busy ? 'در حال ثبت…' : 'ثبت آزمون و دریافت نمره'}
        </button>
        : <button type="button" className="button primary" onClick={() => navigate(run.index + 1)}>سؤال بعد</button>}
    </div>
    <details className="navigator">
      <summary>رفتن به شمارهٔ سؤال</summary>
      <div className="question-grid">{run.answers.map((answer, index) =>
        <button type="button" aria-current={index === run.index ? 'step' : undefined}
          aria-label={`سؤال ${fa.format(index + 1)}، ${answer === null ? 'بی‌پاسخ' : 'پاسخ داده‌شده'}`}
          className={answer === null ? '' : 'answered'} key={index} onClick={() => navigate(index)}>
          {fa.format(index + 1)}
        </button>)}</div>
    </details>
    <dialog ref={confirmation} onClose={() => setConfirm(false)}>
      <h2>{fa.format(count - answered)} سؤال بی‌پاسخ مانده است</h2>
      <p>پس از ثبت، نمره و پاسخ درست سؤال‌های بی‌پاسخ را در کارنامه می‌بینید.</p>
      <form method="dialog" className="dialog-buttons">
        <button className="button outline">ادامهٔ آزمون</button>
        <button className="button primary" onClick={() => void finish()}>ثبت آزمون</button>
      </form>
    </dialog>
  </section>;
}

function App() {
  const [view, setView] = useState('home');
  const [attempts, setAttempts] = useState(() => readStorage('kardex-attempts-v1', []));
  const [mistakes, setMistakes] = useState(() => ({
    ...Object.fromEntries([...attempts].reverse().flatMap((attempt) => attempt.missed
      .filter((question) => question.selected !== null)
      .map((question) => {
        const entry = { ...question, exam: question.exam ?? attempt.exam };
        return [questionKey(entry), entry];
      }))),
    ...readStorage(mistakeStorage, {}),
  }));
  const mistakeEntries = useRef(mistakes);
  const [drafts, setDrafts] = useState(() => readStorage('kardex-drafts-v1', {}));
  const [run, setRun] = useState(null);
  const [active, setActive] = useState(null);
  const [saved, setSaved] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);
  const notice = useRef(null);

  const recordMistake = useCallback((question) => {
    const key = questionKey(question);
    if (mistakeEntries.current[key]?.selected === question.selected) return;
    const next = { ...mistakeEntries.current, [key]: question };
    mistakeEntries.current = next;
    setMistakes(next);
    store(mistakeStorage, next);
  }, []);

  function open(next) {
    setView(next); setError(''); window.scrollTo({ top: 0 });
  }

  function change(nextRun) {
    setRun(nextRun);
    const next = { ...drafts, [draftKey(nextRun)]: { index: nextRun.index, answers: nextRun.answers } };
    setDrafts(next);
    store('kardex-drafts-v1', next);
  }

  async function loadRun(identity, loadQuestions, restart) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true); setError('');
    try {
      const questions = await loadQuestions();
      const stored = drafts[draftKey(identity)];
      const draft = !restart && stored?.answers.length === questions.length ? stored : null;
      change({ ...identity, questions, index: draft?.index ?? 0, answers: draft?.answers ?? Array(questions.length).fill(null) });
      open('exam');
    } catch { setError('بارگیری آزمون انجام نشد. دوباره تلاش کنید.'); }
    finally { setBusy(false); operation.current = false; }
  }

  function start(exam, restart = false) {
    return loadRun({ exam }, () => loadExam(exam), restart);
  }

  function startTopic(topic, batch, restart = false) {
    const group = topics.find(({ id }) => id === topic);
    const refs = group.questions.slice(batch * batchSize, (batch + 1) * batchSize);
    const title = `${group.title} · نوبت ${fa.format(batch + 1)}`;
    return loadRun({ topic, batch, title }, async () => {
      const sets = new Map(await Promise.all([...new Set(refs.map(([exam]) => exam))]
        .map(async (exam) => [exam, await loadExam(exam)])));
      return refs.map(([exam, number]) => ({ ...sets.get(exam)[number - 1], exam }));
    }, restart);
  }

  async function finish() {
    if (operation.current) return;
    operation.current = true;
    setBusy(true); setError('');
    try {
      const result = await submitExam(run);
      for (const question of result.missed) {
        if (question.selected !== null) recordMistake({ ...question, exam: question.exam ?? run.exam });
      }
      const updated = [result, ...attempts];
      setSaved(store('kardex-attempts-v1', updated));
      setAttempts(updated);
      const next = { ...drafts };
      delete next[draftKey(run)];
      setDrafts(next);
      store('kardex-drafts-v1', next);
      setActive(result);
      open('result');
    } catch { setError('ثبت آزمون انجام نشد. پاسخ‌های خود را دارید و می‌توانید دوباره ثبت کنید.'); }
    finally { setBusy(false); operation.current = false; }
  }

  useEffect(() => { if (error) notice.current?.scrollIntoView({ block: 'center' }); }, [error]);

  function show(attempt, next) { setActive(attempt); open(next); }
  return <>
    <header className="topbar"><div className="shell topbar-inner">
      <button className="brand" type="button" onClick={() => open('home')} disabled={busy}>
        <span className="brand-icon" aria-hidden="true"><i></i><i></i><i></i></span>
        <span>خط تمرین<small>آیین‌نامهٔ رانندگی</small></span>
      </button>
      <nav aria-label="ناوبری اصلی">
        <button type="button" aria-current={view === 'home' || (view === 'exam' && !run.topic) ? 'page' : undefined}
          disabled={busy} onClick={() => open('home')}>آزمون‌ها</button>
        <button type="button" aria-current={view === 'topics' || (view === 'exam' && run.topic) ? 'page' : undefined}
          disabled={busy} onClick={() => open('topics')}>موضوعی</button>
        <button type="button" aria-current={view === 'mistakes' ? 'page' : undefined}
          disabled={busy} onClick={() => open('mistakes')}>دفتر اشتباه‌ها</button>
        <button type="button" aria-current={['reports', 'review', 'result'].includes(view) ? 'page' : undefined}
          disabled={busy} onClick={() => open('reports')}>کارنامه</button>
      </nav>
    </div></header>
    <main className="shell main">
      {error && <div className="notice" role="alert" ref={notice}>{error}</div>}
      {busy && view !== 'exam' && <div className="notice" role="status">در حال بارگیری آزمون…</div>}
      {view === 'home' && <Home attempts={attempts.filter((attempt) => !attempt.topic)} drafts={drafts} start={start} />}
      {view === 'topics' && <Topics start={startTopic} drafts={drafts} />}
      {view === 'mistakes' && <Mistakes mistakes={mistakes} goHome={() => open('home')} />}
      {view === 'exam' && <Exam key={draftKey(run)} run={run} change={change} finish={finish}
        recordMistake={recordMistake} busy={busy} />}
      {view === 'reports' && <Reports attempts={attempts} goHome={() => open('home')}
        showResult={(attempt) => show(attempt, 'result')} showReview={(attempt) => show(attempt, 'review')} />}
      {view === 'result' && <Result attempt={active} saved={saved} review={() => open('review')}
        reports={() => open('reports')} retry={() => active.topic ? startTopic(active.topic, active.batch, true) : start(active.exam, true)} />}
      {view === 'review' && <Review key={active.id} attempt={active} back={() => open('reports')} />}
    </main>
    <footer className="shell footer"><span>خط تمرین</span><span>منبع سؤال‌ها <bdi>kardexorg20.pdf</bdi></span></footer>
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
