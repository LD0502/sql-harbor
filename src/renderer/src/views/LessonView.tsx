import React from 'react';
import { CURRICULUM, EX_MAP } from '../../../shared/exercises';
import { Markdown } from '../components';

export function LessonView({
  lessonId,
  onExercise,
  onLesson
}: {
  lessonId: string;
  onExercise: (id: string) => void;
  onLesson: (id: string) => void;
}) {
  const lesson = CURRICULUM.find((l) => l.id === lessonId);
  if (!lesson) return null;
  const idx = CURRICULUM.findIndex((l) => l.id === lessonId);
  const prev = CURRICULUM[idx - 1];
  const next = CURRICULUM[idx + 1];

  return (
    <div className="view">
      <div className="lesson-head">
        <h2 className="page">{lesson.title}</h2>
        <span className="badge">
          {lesson.dialect === 'tsql' ? 'T-SQL' : lesson.dialect === 'oracle' ? 'Oracle' : 'PL/SQL'}
        </span>
      </div>
      <p className="page-sub">读完知识点，把下面的每道题在练习沙箱里做完再进入下一课。</p>

      <div className="card">
        <h3>📖 本课知识点</h3>
        <Markdown>{lesson.content}</Markdown>
      </div>

      <div className="card">
        <h3>✏️ 本课练习（{lesson.exerciseIds.length}）</h3>
        {lesson.exerciseIds.length === 0 && (
          <p style={{ color: 'var(--ink-2)' }}>本课没有沙箱练习——它是动手课，直接去「连接数据库」页签操作。</p>
        )}
        {lesson.exerciseIds.map((eid) => {
          const ex = EX_MAP[eid];
          if (!ex) return null;
          return (
            <div
              key={ex.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '9px 0',
                borderBottom: '1px dashed var(--line)'
              }}
            >
              <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink-2)' }}>Lv{ex.level}</span>
              <span style={{ flex: 1 }}>{ex.title}</span>
              <button className="btn small primary" onClick={() => onExercise(ex.id)}>
                去练习 →
              </button>
            </div>
          );
        })}
      </div>

      <div className="row" style={{ marginTop: 16 }}>
        {prev && (
          <button className="btn" onClick={() => onLesson(prev.id)}>
            ← 上：{prev.title.split('·')[0].trim()}
          </button>
        )}
        <div className="spacer" />
        {next && (
          <button className="btn" onClick={() => onLesson(next.id)}>
            下：{next.title.split('·')[0].trim()} →
          </button>
        )}
      </div>
    </div>
  );
}
