'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, PlayCircle, ClipboardCheck } from 'lucide-react';
import { api } from '@/lib/api';

interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex?: number;
}

const DEMO_QUIZ: QuizQuestion[] = [
  { id: 'q1', question: '3/4 + 1/4 nechiga teng?', options: ['1', '1/2', '4/8', '2'], correctIndex: 0 },
  { id: 'q2', question: '12 * 5 = ?', options: ['50', '55', '60', '65'], correctIndex: 2 },
  { id: 'q3', question: 'x + 7 = 15 tenglamadan x ni toping:', options: ['6', '7', '8', '9'], correctIndex: 2 },
];

interface LmsMaterialDto {
  id: string;
  title: string;
  type: 'VIDEO' | 'PDF' | 'LINK' | 'QUIZ';
  content: string | null;
  fileUrl: string | null;
  _count: { quizAttempts: number };
}

interface LmsCourseDto {
  id: string;
  title: string;
  description: string;
  materials: LmsMaterialDto[];
}

export function LmsTab({ isLive }: { isLive: boolean }) {
  const [courses, setCourses] = useState<LmsCourseDto[]>([
    {
      id: 'c1',
      title: 'Matematika · 5-A (2-chorak)',
      description: "Kasrlar, o'nli kasrlar va tenglamalar bo'yicha video darslar va onlayn testlar.",
      materials: [
        { id: 'm1', title: "Kasrlarni qo'shish (Video dars)", type: 'VIDEO', content: null, fileUrl: 'https://www.youtube.com/embed/52ZlXsFJULI', _count: { quizAttempts: 0 } },
        { id: 'm2', title: 'Mavzu konspekti va mashqlar (PDF)', type: 'PDF', content: "Darslik 45–48-betlar: bir xil maxrajli kasrlarni qo'shish va ayirish qoidalari.", fileUrl: null, _count: { quizAttempts: 0 } },
        { id: 'm3', title: 'Onlayn nazorat testi (Kasrlar)', type: 'QUIZ', content: JSON.stringify(DEMO_QUIZ), fileUrl: null, _count: { quizAttempts: 3 } },
      ],
    },
  ]);

  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>(DEMO_QUIZ);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<{ score: number; maxScore: number; percent: number; fivePointGrade: number } | null>(null);

  useEffect(() => {
    if (!isLive) return;
    api.lms.courses().then((res) => {
      if (res.length > 0) {
        setCourses(res.map((c) => ({ id: c.id, title: c.title, description: c.description || '', materials: c.materials })));
      }
    }).catch(() => {});
  }, [isLive]);

  const openQuiz = (mat: { id: string; content: string | null }) => {
    try {
      setQuizQuestions(JSON.parse(mat.content || '[]') as QuizQuestion[]);
    } catch {
      setQuizQuestions(DEMO_QUIZ);
    }
    setAnswers({});
    setQuizResult(null);
    setActiveQuizId(mat.id);
  };

  const handleSubmitQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuizId) return;
    if (isLive) {
      const res = await api.lms.submitQuiz(activeQuizId, answers, false);
      setQuizResult(res);
    } else {
      let score = 0;
      for (const q of quizQuestions) {
        if (answers[q.id] === q.correctIndex) score++;
      }
      const percent = Math.round((score / Math.max(1, quizQuestions.length)) * 100);
      const fivePointGrade = percent >= 86 ? 5 : percent >= 71 ? 4 : percent >= 55 ? 3 : 2;
      setQuizResult({ score, maxScore: quizQuestions.length, percent, fivePointGrade });
    }
  };

  return (
    <section className="card">
      <h2 style={{ fontSize: '1.15rem', marginBottom: 4 }}>LMS — Kurslar, Materiallar va Onlayn Testlar</h2>
      <p className="field-hint" style={{ marginBottom: 14 }}>Avtomatik tekshiriladigan testlar natijasini 5 ballik shkalaga o&apos;tkazadi.</p>

      <div className="two-col">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {courses.map((c) => (
            <div key={c.id} className="lesson-pill" style={{ gap: 10 }}>
              <div>
                <strong>{c.title}</strong>
                <div className="field-hint">{c.description}</div>
              </div>
              {c.materials.map((m) => (
                <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, background: 'var(--surface)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {m.type === 'VIDEO' ? <PlayCircle size={16} color="#2563eb" /> : m.type === 'QUIZ' ? <ClipboardCheck size={16} color="#f97316" /> : <FileText size={16} color="#10b981" />}
                    <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>{m.title}</span>
                  </div>
                  {m.type === 'QUIZ' ? (
                    <button type="button" className="btn-primary" style={{ padding: '4px 10px', fontSize: '0.8rem' }} onClick={() => openQuiz(m)}>
                      Testni boshlash
                    </button>
                  ) : m.fileUrl ? (
                    <a href={m.fileUrl} target="_blank" rel="noreferrer" className="badge badge-blue" style={{ textDecoration: 'none' }}>Ochish</a>
                  ) : (
                    <span className="badge badge-green">PDF</span>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="lesson-pill" style={{ gap: 12 }}>
          {activeQuizId ? (
            <form onSubmit={handleSubmitQuiz} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <strong>Onlayn Test</strong>
              {quizQuestions.map((q, qi) => (
                <div key={q.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{qi + 1}. {q.question}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    {q.options.map((opt, oi) => (
                      <button
                        key={oi}
                        type="button"
                        className={`btn-secondary ${answers[q.id] === oi ? 'active' : ''}`}
                        style={{ textAlign: 'left', padding: '6px 10px', fontSize: '0.84rem' }}
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <button type="submit" className="btn-primary">Testni yakunlash</button>

              {quizResult && (
                <div className="alert-box alert-success" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CheckCircle2 size={18} />
                  <span>
                    Natija: <strong>{quizResult.score}/{quizResult.maxScore}</strong> ({quizResult.percent}%) — Baho: <strong>{quizResult.fivePointGrade}</strong>
                  </span>
                </div>
              )}
            </form>
          ) : (
            <div className="field-hint">Chapdagi ro&apos;yxatdan onlayn testni tanlang.</div>
          )}
        </div>
      </div>
    </section>
  );
}
