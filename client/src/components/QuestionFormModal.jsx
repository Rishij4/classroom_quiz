import { useEffect, useState } from 'react';
import StatusBanner from './StatusBanner.jsx';

const EMPTY_FORM = {
  text: '',
  options: { A: '', B: '', C: '', D: '' },
  correctAnswer: 'A',
  marks: 1,
  difficulty: 'medium',
  explanation: '',
};

export default function QuestionFormModal({
  isOpen,
  initialQuestion = null,
  saving = false,
  serverError = '',
  onSave,
  onClose,
}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialQuestion) {
      setForm({
        text: initialQuestion.text || '',
        options: {
          A: initialQuestion.options?.A || '',
          B: initialQuestion.options?.B || '',
          C: initialQuestion.options?.C || '',
          D: initialQuestion.options?.D || '',
        },
        correctAnswer: initialQuestion.correctAnswer || 'A',
        marks: initialQuestion.marks ?? 1,
        difficulty: initialQuestion.difficulty || 'medium',
        explanation: initialQuestion.explanation || '',
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setLocalError('');
  }, [isOpen, initialQuestion]);

  if (!isOpen) return null;

  function updateOption(key, value) {
    setForm((prev) => ({
      ...prev,
      options: { ...prev.options, [key]: value },
    }));
  }

  function handleSubmit(e) {
    e.preventDefault();
    setLocalError('');

    const text = form.text.trim();
    if (text.length < 3) {
      setLocalError('Question text must be at least 3 characters.');
      return;
    }

    const keys = ['A', 'B', 'C', 'D'];
    const trimmedOptions = {};
    for (const key of keys) {
      const val = form.options[key].trim();
      if (!val) {
        setLocalError(`Option ${key} cannot be empty.`);
        return;
      }
      trimmedOptions[key] = val;
    }

    const unique = new Set(keys.map((k) => trimmedOptions[k].toLowerCase()));
    if (unique.size !== 4) {
      setLocalError('All four options (A, B, C, D) must be unique.');
      return;
    }

    const marks = Number(form.marks);
    if (!Number.isInteger(marks) || marks < 1 || marks > 100) {
      setLocalError('Marks must be a whole number between 1 and 100.');
      return;
    }

    onSave({
      text,
      options: trimmedOptions,
      correctAnswer: form.correctAnswer,
      marks,
      difficulty: form.difficulty,
      explanation: form.explanation.trim(),
      source: initialQuestion?.source || 'manual',
    });
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="q-modal-title">
      <div className="modal-card modal-lg">
        <div className="modal-header">
          <h3 id="q-modal-title" className="modal-title">
            {initialQuestion ? 'Edit Question' : 'Add Question'}
          </h3>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            disabled={saving}
          >
            Close
          </button>
        </div>

        <StatusBanner type="error" message={localError || serverError} />

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="q-text" className="form-label">
              Question Text
            </label>
            <textarea
              id="q-text"
              className="form-textarea"
              rows={3}
              value={form.text}
              onChange={(e) => setForm((prev) => ({ ...prev, text: e.target.value }))}
              placeholder="Enter the multiple-choice question..."
              required
            />
          </div>

          <div className="options-form-grid">
            {['A', 'B', 'C', 'D'].map((key) => (
              <div className="form-group" key={key}>
                <label htmlFor={`q-opt-${key}`} className="form-label">
                  Option {key}
                </label>
                <input
                  id={`q-opt-${key}`}
                  type="text"
                  className="form-input"
                  value={form.options[key]}
                  onChange={(e) => updateOption(key, e.target.value)}
                  placeholder={`Choice ${key}`}
                  required
                />
              </div>
            ))}
          </div>

          <div className="form-row-3">
            <div className="form-group">
              <label htmlFor="q-correct" className="form-label">
                Correct Answer
              </label>
              <select
                id="q-correct"
                className="form-select"
                value={form.correctAnswer}
                onChange={(e) => setForm((prev) => ({ ...prev, correctAnswer: e.target.value }))}
              >
                <option value="A">Option A</option>
                <option value="B">Option B</option>
                <option value="C">Option C</option>
                <option value="D">Option D</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="q-marks" className="form-label">
                Marks
              </label>
              <input
                id="q-marks"
                type="number"
                min={1}
                max={100}
                className="form-input"
                value={form.marks}
                onChange={(e) => setForm((prev) => ({ ...prev, marks: e.target.value }))}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="q-difficulty" className="form-label">
                Difficulty
              </label>
              <select
                id="q-difficulty"
                className="form-select"
                value={form.difficulty}
                onChange={(e) => setForm((prev) => ({ ...prev, difficulty: e.target.value }))}
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="q-explanation" className="form-label">
              Explanation (optional, teacher reference)
            </label>
            <textarea
              id="q-explanation"
              className="form-textarea"
              rows={2}
              value={form.explanation}
              onChange={(e) => setForm((prev) => ({ ...prev, explanation: e.target.value }))}
              placeholder="Why is this option correct?"
            />
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : initialQuestion ? 'Save Changes' : 'Add Question'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
