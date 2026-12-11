import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { assetUrl, checkAnswer, loadExam, submitExam } from './exams.js';
import './styles.css';

const fa = new Intl.NumberFormat('fa-IR');
const dateFormat = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' });
const total = 30;
const examIds = Array.from({ length: 20 }, (_, i) => i + 1);
const freshAnswers = () => Array(total).fill(null);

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

function QuestionCard({ question, selected, onSelect, feedback, retryFeedback, reviewing = false }) {
  const imageOptions = question.options.every((option) => option.image);
  return <article className="paper">
    <div className="paper-number">سؤال {fa.format(question.number)} از {fa.format(total)}</div>
    <h2 className="question-text">{question.text}</h2>
    <Figures images={question.figures} />
    <div className={`options ${imageOptions ? 'picture-options' : ''}`}
      role={reviewing ? undefined : 'group'} aria-label="گزینه‌ها">
      {question.options.map((option, index) => {
        const outcome = reviewing && (index === question.correct ? 'correct' : index === selected ? 'incorrect' : '');
        const children = <>
          <span className="option-number">{fa.format(index + 1)}</span>
          {option.image ? <img src={assetUrl(option.image)} alt={`تصویر گزینهٔ ${fa.format(index + 1)}`} />
            : <span className="option-text">{option.text}</span>}
          {outcome && <span className={`option-badge ${outcome}`}>
            {outcome === 'correct' ? 'پاسخ درست' : 'انتخاب شما'}
          </span>}
        </>;
        return reviewing
          ? <div className={`option ${outcome || ''}`} key={index}>{children}</div>
          : <button className={`option ${index === selected ? feedback || 'selected' : ''}`}
            type="button" key={index} disabled={selected !== null}
            aria-pressed={index === selected} onClick={() => onSelect(index)}>{children}</button>;
      })}
    </div>
    {!reviewing && <div role="status" aria-atomic="true">
      {selected !== null && <div className={`answer-feedback ${feedback || ''}`}>
        {feedback === 'correct' && 'پاسخ شما درست است.'}
        {feedback === 'incorrect' && 'پاسخ شما اشتباه است و در کارنامه ثبت می‌شود.'}
        {feedback === 'error' && <>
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
        <div><h2>آزمون {fa.format(attempt.exam)}</h2><p>{dateFormat.format(new Date(attempt.date))}</p></div>
        <strong className="report-score">{fa.format(attempt.score)} <small>از ۳۰</small></strong>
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
      <p className="hero-label">نتیجهٔ آزمون {fa.format(attempt.exam)}</p>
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
      <div><p>آزمون {fa.format(attempt.exam)}</p><h1>مرور اشتباه‌ها</h1></div>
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
      {visible.map((question) => <div key={question.number}>
        <div className="review-label">{question.selected === null ? 'بی‌پاسخ' : 'پاسخ اشتباه'}</div>
        <QuestionCard question={question} selected={question.selected} reviewing />
      </div>)}
      {!visible.length && <div className="empty">سؤالی در این دسته وجود ندارد.</div>}
    </div>
  </section>;
}

function Exam({ run, change, finish, busy }) {
  const [confirm, setConfirm] = useState(false);
  const [results, setResults] = useState({});
  const confirmation = useRef(null);
  const answered = run.answers.filter((answer) => answer !== null).length;
  const last = run.index === total - 1;
  const question = run.questions[run.index];
  const selected = run.answers[run.index];
  const feedback = results[question.number];
  useEffect(() => {
    if (confirm && !confirmation.current.open) confirmation.current.showModal();
  }, [confirm]);
  useEffect(() => {
    if (selected === null || feedback) return;
    let active = true;
    function save(outcome) {
      if (active) setResults((previous) => ({ ...previous, [question.number]: outcome }));
    }
    checkAnswer(run.exam, question.number, selected, run.questions.length)
      .then((correct) => save(correct ? 'correct' : 'incorrect'))
      .catch(() => save('error'));
    return () => { active = false; };
  }, [run.exam, run.questions.length, question.number, selected, feedback]);

  function retryFeedback() {
    setResults((previous) => ({ ...previous, [question.number]: undefined }));
  }

  function navigate(index) {
    change({ ...run, index });
    window.scrollTo({ top: 0 });
  }
  return <section className="exam-page">
    <div className="exam-heading">
      <h1>آزمون {fa.format(run.exam)}</h1>
      <span>{fa.format(answered)} از ۳۰ پاسخ داده‌شده</span>
    </div>
    <progress max={total} value={answered} aria-label="پیشرفت پاسخ‌دهی" />
    <QuestionCard key={run.index} question={question} selected={selected}
      feedback={feedback} retryFeedback={retryFeedback}
      onSelect={(value) => change({ ...run, answers: run.answers.map((answer, index) => index === run.index ? value : answer) })} />
    <div className="exam-controls">
      <button type="button" className="button outline" disabled={!run.index || busy}
        onClick={() => navigate(run.index - 1)}>سؤال قبل</button>
      {last
        ? <button type="button" className="button primary" disabled={busy}
          onClick={() => answered === total ? finish() : setConfirm(true)}>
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
      <h2>{fa.format(total - answered)} سؤال بی‌پاسخ مانده است</h2>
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
  const [drafts, setDrafts] = useState(() => readStorage('kardex-drafts-v1', {}));
  const [run, setRun] = useState(null);
  const [active, setActive] = useState(null);
  const [saved, setSaved] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);
  const notice = useRef(null);

  function open(next) {
    setView(next); setError(''); window.scrollTo({ top: 0 });
  }

  function change(nextRun) {
    setRun(nextRun);
    const next = { ...drafts, [nextRun.exam]: { index: nextRun.index, answers: nextRun.answers } };
    setDrafts(next);
    store('kardex-drafts-v1', next);
  }

  async function start(id, restart = false) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true); setError('');
    try {
      const questions = await loadExam(id);
      const draft = !restart && drafts[id];
      change({ exam: id, questions, index: draft?.index ?? 0, answers: draft?.answers ?? freshAnswers() });
      open('exam');
    } catch { setError('بارگیری آزمون انجام نشد. دوباره تلاش کنید.'); }
    finally { setBusy(false); operation.current = false; }
  }

  async function finish() {
    if (operation.current) return;
    operation.current = true;
    setBusy(true); setError('');
    try {
      const result = await submitExam(run);
      const updated = [result, ...attempts];
      setSaved(store('kardex-attempts-v1', updated));
      setAttempts(updated);
      const next = { ...drafts };
      delete next[run.exam];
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
        <button type="button" aria-current={['home', 'exam'].includes(view) ? 'page' : undefined}
          disabled={busy} onClick={() => open('home')}>آزمون‌ها</button>
        <button type="button" aria-current={['reports', 'review', 'result'].includes(view) ? 'page' : undefined}
          disabled={busy} onClick={() => open('reports')}>کارنامه</button>
      </nav>
    </div></header>
    <main className="shell main">
      {error && <div className="notice" role="alert" ref={notice}>{error}</div>}
      {busy && view !== 'exam' && <div className="notice" role="status">در حال بارگیری آزمون…</div>}
      {view === 'home' && <Home attempts={attempts} drafts={drafts} start={start} />}
      {view === 'exam' && <Exam key={run.exam} run={run} change={change} finish={finish} busy={busy} />}
      {view === 'reports' && <Reports attempts={attempts} goHome={() => open('home')}
        showResult={(attempt) => show(attempt, 'result')} showReview={(attempt) => show(attempt, 'review')} />}
      {view === 'result' && <Result attempt={active} saved={saved} review={() => open('review')}
        reports={() => open('reports')} retry={() => start(active.exam, true)} />}
      {view === 'review' && <Review key={active.id} attempt={active} back={() => open('reports')} />}
    </main>
    <footer className="shell footer"><span>خط تمرین</span><span>منبع سؤال‌ها <bdi>kardexorg20.pdf</bdi></span></footer>
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
