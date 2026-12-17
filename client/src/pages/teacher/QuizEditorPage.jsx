import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getErrorMessage } from '../../api/axios.js';
import {
  createQuestion,
  deleteQuestion,
  duplicateQuiz,
  fetchQuiz,
  publishQuiz,
  reorderQuestions,
  updateQuestion,
  updateQuiz,
} from '../../api/quizApi.js';
import { createSession } from '../../api/sessionApi.js';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import GeminiGeneratorModal from '../../components/GeminiGeneratorModal.jsx';
import QuestionFormModal from '../../components/QuestionFormModal.jsx';
import StatusBanner from '../../components/StatusBanner.jsx';

export default function QuizEditorPage() {
  const { quizId } = useParams();
  const navigate = useNavigate();

  const [quiz, setQuiz] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [form, setForm] = useState({
    title: '',
    subject: '',
    duration: 15,
    difficulty: 'medium',
    description: '',
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [savingQuiz, setSavingQuiz] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [openingRoom, setOpeningRoom] = useState(false);

  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [questionError, setQuestionError] = useState('');

  const [questionToDelete, setQuestionToDelete] = useState(null);
  const [deletingQuestion, setDeletingQuestion] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);

  const loadQuiz = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const data = await fetchQuiz(quizId);
      setQuiz(data.quiz);
      setQuestions(data.questions || []);
      setForm({
        title: data.quiz.title,
        subject: data.quiz.subject,
        duration: data.quiz.duration,
        difficulty: data.quiz.difficulty,
        description: data.quiz.description || '',
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load quiz.'));
    } finally {
      setLoading(false);
    }
  }, [quizId]);

  useEffect(() => {
    loadQuiz();
  }, [loadQuiz]);

  async function handleSaveMetadata(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setSavingQuiz(true);
    try {
      const data = await updateQuiz(quizId, {
        ...form,
        duration: Number(form.duration),
      });
      setQuiz(data.quiz);
      setNotice('Quiz details saved.');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not update quiz.'));
    } finally {
      setSavingQuiz(false);
    }
  }

  async function handlePublish() {
    setError('');
    setNotice('');
    setPublishing(true);
    try {
      const data = await publishQuiz(quizId);
      setQuiz(data.quiz);
      setNotice('Quiz published! It is now ready for live classroom sessions.');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not publish quiz.'));
    } finally {
      setPublishing(false);
    }
  }

  async function handleDuplicate() {
    setError('');
    setNotice('');
    setDuplicating(true);
    try {
      const data = await duplicateQuiz(quizId);
      navigate(`/teacher/quizzes/${data.quiz.id}/edit`);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not duplicate quiz.'));
    } finally {
      setDuplicating(false);
    }
  }

  async function handleOpenLiveRoom() {
    setError('');
    setOpeningRoom(true);
    try {
      const data = await createSession(quizId);
      navigate(`/teacher/sessions/${data.session.id}`);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not open live room.'));
    } finally {
      setOpeningRoom(false);
    }
  }

  async function handleSaveQuestion(payload) {
    setQuestionError('');
    setNotice('');
    setSavingQuestion(true);
    try {
      if (editingQuestion) {
        const data = await updateQuestion(quizId, editingQuestion.id, payload);
        setQuestions((prev) => prev.map((q) => (q.id === editingQuestion.id ? data.question : q)));
        setQuiz((prev) =>
          prev
            ? { ...prev, questionCount: data.questionCount, totalMarks: data.totalMarks }
            : prev
        );
        setNotice('Question updated.');
      } else {
        const data = await createQuestion(quizId, payload);
        setQuestions((prev) => [...prev, data.question]);
        setQuiz((prev) =>
          prev
            ? { ...prev, questionCount: data.questionCount, totalMarks: data.totalMarks }
            : prev
        );
        setNotice('Question added.');
      }
      setQuestionModalOpen(false);
      setEditingQuestion(null);
    } catch (err) {
      setQuestionError(getErrorMessage(err, 'Could not save question.'));
    } finally {
      setSavingQuestion(false);
    }
  }

  async function handleConfirmDeleteQuestion() {
    if (!questionToDelete) return;
    setError('');
    setNotice('');
    setDeletingQuestion(true);
    try {
      const data = await deleteQuestion(quizId, questionToDelete.id);
      setQuestions((prev) =>
        prev
          .filter((q) => q.id !== questionToDelete.id)
          .map((q, idx) => ({ ...q, order: idx }))
      );
      setQuiz((prev) =>
        prev
          ? { ...prev, questionCount: data.questionCount, totalMarks: data.totalMarks }
          : prev
      );
      setNotice('Question removed.');
      setQuestionToDelete(null);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not delete question.'));
      setQuestionToDelete(null);
    } finally {
      setDeletingQuestion(false);
    }
  }

  async function handleMoveQuestion(index, direction) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= questions.length || reordering) return;

    const nextList = [...questions];
    const [moved] = nextList.splice(index, 1);
    nextList.splice(targetIndex, 0, moved);

    setReordering(true);
    setError('');
    try {
      const data = await reorderQuestions(
        quizId,
        nextList.map((q) => q.id)
      );
      setQuestions(data.questions || nextList);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not reorder questions.'));
    } finally {
      setReordering(false);
    }
  }

  if (loading) {
    return (
      <div className="container">
        <div className="loading-box">
          <div className="spinner" aria-hidden="true" />
          <span>Loading quiz editor...</span>
        </div>
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className="container">
        <Link to="/teacher/dashboard" className="back-link">
          &larr; Back to Dashboard
        </Link>
        <StatusBanner type="error" message={error || 'Quiz not found.'} />
      </div>
    );
  }

  const isLocked = quiz.isLocked;

  return (
    <div className="container">
      <Link to="/teacher/dashboard" className="back-link">
        &larr; Back to Dashboard
      </Link>

      <div className="page-header">
        <div>
          <div className="badge-row" style={{ marginBottom: '0.4rem' }}>
            <span className={`badge badge-${quiz.status}`}>{quiz.status}</span>
            <span className={`badge badge-${quiz.difficulty}`}>{quiz.difficulty}</span>
            <span className="badge badge-locked">
              {questions.length} {questions.length === 1 ? 'Question' : 'Questions'} &bull;{' '}
              {quiz.totalMarks} Marks
            </span>
          </div>
          <h1 className="page-title">{quiz.title}</h1>
        </div>

        <div className="header-actions">
          {quiz.status === 'draft' && (
            <button
              type="button"
              className="btn btn-success"
              disabled={publishing || questions.length < 1}
              title={questions.length < 1 ? 'Add at least 1 question to publish' : ''}
              onClick={handlePublish}
            >
              {publishing ? 'Publishing...' : 'Publish Quiz'}
            </button>
          )}
          {quiz.status === 'published' && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={openingRoom || questions.length < 1}
              onClick={() =>
                quiz.activeSessionId
                  ? navigate(`/teacher/sessions/${quiz.activeSessionId}`)
                  : handleOpenLiveRoom()
              }
            >
              {openingRoom
                ? 'Opening...'
                : quiz.activeSessionId
                ? `Resume Room (${quiz.activeJoinCode})`
                : 'Open Live Room'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            disabled={duplicating}
            onClick={handleDuplicate}
          >
            {duplicating ? 'Duplicating...' : 'Duplicate Quiz'}
          </button>
        </div>
      </div>

      {isLocked && (
        <div className="banner banner-warning">
          <strong>Editing Locked:</strong> This published quiz already has session records and cannot
          be modified. Use <strong>Duplicate Quiz</strong> to create an editable draft copy.
        </div>
      )}

      <StatusBanner type="error" message={error} />
      <StatusBanner type="success" message={notice} />

      <div className="section-stack">
        <section className="card">
          <h2 className="card-title">Quiz Details</h2>
          <p className="card-subtitle">
            Duration is informational only; live quizzes are paced manually by the teacher.
          </p>

          <form onSubmit={handleSaveMetadata}>
            <div className="form-group">
              <label htmlFor="edit-title" className="form-label">
                Title
              </label>
              <input
                id="edit-title"
                type="text"
                className="form-input"
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                disabled={isLocked}
                minLength={2}
                maxLength={160}
                required
              />
            </div>

            <div className="form-row-3">
              <div className="form-group">
                <label htmlFor="edit-subject" className="form-label">
                  Subject
                </label>
                <input
                  id="edit-subject"
                  type="text"
                  className="form-input"
                  value={form.subject}
                  onChange={(e) => setForm((prev) => ({ ...prev, subject: e.target.value }))}
                  disabled={isLocked}
                  maxLength={100}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="edit-difficulty" className="form-label">
                  Difficulty
                </label>
                <select
                  id="edit-difficulty"
                  className="form-select"
                  value={form.difficulty}
                  onChange={(e) => setForm((prev) => ({ ...prev, difficulty: e.target.value }))}
                  disabled={isLocked}
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="edit-duration" className="form-label">
                  Duration (minutes, info only)
                </label>
                <input
                  id="edit-duration"
                  type="number"
                  min={1}
                  max={300}
                  className="form-input"
                  value={form.duration}
                  onChange={(e) => setForm((prev) => ({ ...prev, duration: e.target.value }))}
                  disabled={isLocked}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="edit-desc" className="form-label">
                Description
              </label>
              <textarea
                id="edit-desc"
                className="form-textarea"
                rows={2}
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                disabled={isLocked}
                maxLength={1000}
              />
            </div>

            {!isLocked && (
              <button type="submit" className="btn btn-primary" disabled={savingQuiz}>
                {savingQuiz ? 'Saving...' : 'Save Quiz Details'}
              </button>
            )}
          </form>
        </section>

        <section className="card">
          <div className="page-header" style={{ marginBottom: '1rem' }}>
            <div>
              <h2 className="card-title">Questions ({questions.length})</h2>
              <p className="card-subtitle" style={{ marginBottom: 0 }}>
                Total Marks: {quiz.totalMarks}. Each question requires 4 unique options (A–D).
              </p>
            </div>
            {!isLocked && (
              <div className="header-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setAiModalOpen(true)}
                >
                  Generate with AI
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setEditingQuestion(null);
                    setQuestionError('');
                    setQuestionModalOpen(true);
                  }}
                >
                  + Add Question
                </button>
              </div>
            )}
          </div>

          {questions.length === 0 ? (
            <div className="empty-state">
              <h3>No questions added yet</h3>
              <p>Add at least one multiple-choice question before publishing this quiz.</p>
              {!isLocked && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setEditingQuestion(null);
                    setQuestionError('');
                    setQuestionModalOpen(true);
                  }}
                >
                  + Add First Question
                </button>
              )}
            </div>
          ) : (
            <div className="question-list">
              {questions.map((question, index) => (
                <article className="question-card" key={question.id}>
                  <div className="question-card-header">
                    <div className="badge-row">
                      <span className="question-number">Q{index + 1}</span>
                      <span className={`badge badge-${question.difficulty}`}>
                        {question.difficulty}
                      </span>
                      <span className="badge badge-locked">
                        {question.marks} {question.marks === 1 ? 'mark' : 'marks'}
                      </span>
                      <span className="badge badge-source">{question.source}</span>
                    </div>

                    {!isLocked && (
                      <div className="header-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={reordering || index === 0}
                          onClick={() => handleMoveQuestion(index, -1)}
                        >
                          Up
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={reordering || index === questions.length - 1}
                          onClick={() => handleMoveQuestion(index, 1)}
                        >
                          Down
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setEditingQuestion(question);
                            setQuestionError('');
                            setQuestionModalOpen(true);
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline-danger btn-sm"
                          disabled={quiz.status === 'published' && questions.length <= 1}
                          title={
                            quiz.status === 'published' && questions.length <= 1
                              ? 'Published quizzes must keep at least 1 question'
                              : 'Delete question'
                          }
                          onClick={() => setQuestionToDelete(question)}
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="question-text">{question.text}</p>

                  <div className="options-preview-grid">
                    {['A', 'B', 'C', 'D'].map((key) => {
                      const isCorrect = question.correctAnswer === key;
                      return (
                        <div
                          key={key}
                          className={`option-pill ${isCorrect ? 'correct' : ''}`}
                        >
                          <span className="option-key">{key}.</span>
                          <span>{question.options?.[key]}</span>
                        </div>
                      );
                    })}
                  </div>

                  {question.explanation && (
                    <div className="question-explanation">
                      <strong>Explanation:</strong> {question.explanation}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <QuestionFormModal
        isOpen={questionModalOpen}
        initialQuestion={editingQuestion}
        saving={savingQuestion}
        serverError={questionError}
        onSave={handleSaveQuestion}
        onClose={() => {
          setQuestionModalOpen(false);
          setEditingQuestion(null);
          setQuestionError('');
        }}
      />

      <ConfirmModal
        isOpen={Boolean(questionToDelete)}
        title="Delete Question?"
        message="Are you sure you want to remove this question from the quiz?"
        confirmLabel="Delete Question"
        confirmVariant="danger"
        busy={deletingQuestion}
        onConfirm={handleConfirmDeleteQuestion}
        onCancel={() => setQuestionToDelete(null)}
      />

      <GeminiGeneratorModal
        isOpen={aiModalOpen}
        quizId={quizId}
        defaultTopic={quiz.title}
        defaultDifficulty={quiz.difficulty}
        onSaved={(data) => {
          setQuestions((prev) => [...prev, ...(data.questions || [])]);
          setQuiz((prev) =>
            prev
              ? { ...prev, questionCount: data.questionCount, totalMarks: data.totalMarks }
              : prev
          );
          setAiModalOpen(false);
          setNotice(`${(data.questions || []).length} AI-generated question(s) added to quiz.`);
        }}
        onClose={() => setAiModalOpen(false)}
      />
    </div>
  );
}
