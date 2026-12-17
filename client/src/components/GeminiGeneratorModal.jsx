import { useEffect, useState } from 'react';
import { generateQuestionsApi } from '../api/aiApi.js';
import { getErrorMessage } from '../api/axios.js';
import { createQuestionsBatch } from '../api/quizApi.js';
import StatusBanner from './StatusBanner.jsx';

export default function GeminiGeneratorModal({
  isOpen,
  quizId,
  defaultTopic = '',
  defaultDifficulty = 'medium',
  onSaved,
  onClose,
}) {
  const [topic, setTopic] = useState(defaultTopic);
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState(defaultDifficulty);
  const [instructions, setInstructions] = useState('');

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [modelUsed, setModelUsed] = useState('');
  const [drafts, setDrafts] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    setTopic(defaultTopic);
    setCount(5);
    setDifficulty(defaultDifficulty || 'medium');
    setInstructions('');
    setDrafts([]);
    setModelUsed('');
    setError('');
  }, [isOpen, defaultTopic, defaultDifficulty]);

  if (!isOpen) return null;

  async function handleGenerate(e) {
    e.preventDefault();
    setError('');
    setGenerating(true);
    try {
      const data = await generateQuestionsApi({
        quizId,
        topic: topic.trim(),
        count: Number(count),
        difficulty,
        instructions: instructions.trim(),
      });
      setModelUsed(data.model || '');
      setDrafts(
        (data.questions || []).map((q, idx) => ({
          ...q,
          _localKey: `${Date.now()}_${idx}`,
          source: 'gemini',
        }))
      );
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to generate questions with Gemini.'));
    } finally {
      setGenerating(false);
    }
  }

  function updateDraft(index, patch) {
    setDrafts((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function updateDraftOption(index, key, value) {
    setDrafts((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, options: { ...item.options, [key]: value } } : item
      )
    );
  }

  function removeDraft(index) {
    setDrafts((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSaveAll() {
    setError('');
    if (drafts.length === 0) {
      setError('No questions remaining to save.');
      return;
    }

    for (let i = 0; i < drafts.length; i += 1) {
      const q = drafts[i];
      if (!q.text || q.text.trim().length < 3) {
        setError(`Question ${i + 1}: Text must be at least 3 characters.`);
        return;
      }
      const vals = ['A', 'B', 'C', 'D'].map((k) => (q.options?.[k] || '').trim());
      if (vals.some((v) => !v)) {
        setError(`Question ${i + 1}: All four options (A-D) must be non-empty.`);
        return;
      }
      if (new Set(vals.map((v) => v.toLowerCase())).size !== 4) {
        setError(`Question ${i + 1}: All four options must be unique.`);
        return;
      }
      const marks = Number(q.marks);
      if (!Number.isInteger(marks) || marks < 1 || marks > 100) {
        setError(`Question ${i + 1}: Marks must be a whole number between 1 and 100.`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload = drafts.map((q) => ({
        text: q.text.trim(),
        options: {
          A: q.options.A.trim(),
          B: q.options.B.trim(),
          C: q.options.C.trim(),
          D: q.options.D.trim(),
        },
        correctAnswer: q.correctAnswer,
        marks: Number(q.marks),
        difficulty: q.difficulty,
        explanation: (q.explanation || '').trim(),
        source: 'gemini',
      }));

      const data = await createQuestionsBatch(quizId, payload);
      onSaved(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save generated questions.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ai-modal-title">
      <div className="modal-card modal-xl">
        <div className="modal-header">
          <div>
            <h2 id="ai-modal-title" className="modal-title">
              Generate Questions with Gemini AI
            </h2>
            {modelUsed && (
              <div className="text-muted-sm">
                Generated using <code>{modelUsed}</code>. Review, edit, or remove questions before
                saving.
              </div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            disabled={generating || saving}
          >
            Close
          </button>
        </div>

        <StatusBanner type="error" message={error} />

        {drafts.length === 0 ? (
          <form onSubmit={handleGenerate}>
            <div className="form-group">
              <label htmlFor="ai-topic" className="form-label">
                Topic
              </label>
              <input
                id="ai-topic"
                type="text"
                className="form-input"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., JavaScript Promises, Async/Await, and Fetch API"
                minLength={2}
                maxLength={200}
                required
              />
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label htmlFor="ai-count" className="form-label">
                  Number of Questions (1–15)
                </label>
                <input
                  id="ai-count"
                  type="number"
                  min={1}
                  max={15}
                  className="form-input"
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="ai-difficulty" className="form-label">
                  Difficulty
                </label>
                <select
                  id="ai-difficulty"
                  className="form-select"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="ai-instructions" className="form-label">
                Optional Instructions
              </label>
              <textarea
                id="ai-instructions"
                className="form-textarea"
                rows={3}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="e.g., Focus on practical code snippets and common misconceptions."
                maxLength={500}
              />
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
                disabled={generating}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={generating}>
                {generating ? 'Generating with Gemini...' : 'Generate Draft Questions'}
              </button>
            </div>
          </form>
        ) : (
          <div>
            <div className="ai-review-list">
              {drafts.map((q, index) => (
                <div className="ai-review-card" key={q._localKey}>
                  <div className="question-card-header">
                    <span className="question-number">Draft Q{index + 1}</span>
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-sm"
                      onClick={() => removeDraft(index)}
                      disabled={saving}
                    >
                      Remove
                    </button>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Question Text</label>
                    <textarea
                      className="form-textarea"
                      rows={2}
                      value={q.text}
                      onChange={(e) => updateDraft(index, { text: e.target.value })}
                    />
                  </div>

                  <div className="options-form-grid">
                    {['A', 'B', 'C', 'D'].map((key) => (
                      <div className="form-group" key={key}>
                        <label className="form-label">Option {key}</label>
                        <input
                          type="text"
                          className="form-input"
                          value={q.options?.[key] || ''}
                          onChange={(e) => updateDraftOption(index, key, e.target.value)}
                        />
                      </div>
                    ))}
                  </div>

                  <div className="form-row-3">
                    <div className="form-group">
                      <label className="form-label">Correct Answer</label>
                      <select
                        className="form-select"
                        value={q.correctAnswer}
                        onChange={(e) => updateDraft(index, { correctAnswer: e.target.value })}
                      >
                        <option value="A">Option A</option>
                        <option value="B">Option B</option>
                        <option value="C">Option C</option>
                        <option value="D">Option D</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label className="form-label">Marks</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        className="form-input"
                        value={q.marks}
                        onChange={(e) => updateDraft(index, { marks: e.target.value })}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">Difficulty</label>
                      <select
                        className="form-select"
                        value={q.difficulty}
                        onChange={(e) => updateDraft(index, { difficulty: e.target.value })}
                      >
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Explanation</label>
                    <input
                      type="text"
                      className="form-input"
                      value={q.explanation || ''}
                      onChange={(e) => updateDraft(index, { explanation: e.target.value })}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={saving}
                onClick={() => {
                  setDrafts([]);
                  setError('');
                }}
              >
                Back to Prompt
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving || drafts.length === 0}
                onClick={handleSaveAll}
              >
                {saving
                  ? 'Saving...'
                  : `Save ${drafts.length} ${drafts.length === 1 ? 'Question' : 'Questions'} to Quiz`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
