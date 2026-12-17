import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../api/axios.js';
import {
  createQuiz,
  deleteQuiz,
  duplicateQuiz,
  fetchQuizzes,
  publishQuiz,
} from '../../api/quizApi.js';
import { createSession } from '../../api/sessionApi.js';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import StatusBanner from '../../components/StatusBanner.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

const INITIAL_NEW_QUIZ = {
  title: '',
  subject: '',
  duration: 15,
  difficulty: 'medium',
  description: '',
};

export default function DashboardPage() {
  const { teacher, logout } = useAuth();
  const navigate = useNavigate();

  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newQuiz, setNewQuiz] = useState(INITIAL_NEW_QUIZ);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const [busyQuizId, setBusyQuizId] = useState(null);
  const [quizToDelete, setQuizToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadQuizzes = useCallback(async () => {
    setError('');
    try {
      const data = await fetchQuizzes();
      setQuizzes(data.quizzes || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load your quizzes.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQuizzes();
  }, [loadQuizzes]);

  const filteredQuizzes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quizzes.filter((quiz) => {
      if (filter === 'draft' && quiz.status !== 'draft') return false;
      if (filter === 'published' && quiz.status !== 'published') return false;
      if (!q) return true;
      return (
        quiz.title.toLowerCase().includes(q) ||
        quiz.subject.toLowerCase().includes(q) ||
        (quiz.description || '').toLowerCase().includes(q)
      );
    });
  }, [quizzes, filter, search]);

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      const data = await createQuiz({
        ...newQuiz,
        duration: Number(newQuiz.duration),
      });
      setShowCreateModal(false);
      setNewQuiz(INITIAL_NEW_QUIZ);
      navigate(`/teacher/quizzes/${data.quiz.id}/edit`);
    } catch (err) {
      setCreateError(getErrorMessage(err, 'Could not create quiz.'));
    } finally {
      setCreating(false);
    }
  }

  async function handlePublish(quiz) {
    setError('');
    setNotice('');
    setBusyQuizId(quiz.id);
    try {
      const data = await publishQuiz(quiz.id);
      setQuizzes((prev) => prev.map((item) => (item.id === quiz.id ? data.quiz : item)));
      setNotice(`"${data.quiz.title}" is now published.`);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not publish quiz.'));
    } finally {
      setBusyQuizId(null);
    }
  }

  async function handleOpenLiveRoom(quiz) {
    setError('');
    setNotice('');
    setBusyQuizId(quiz.id);
    try {
      const data = await createSession(quiz.id);
      navigate(`/teacher/sessions/${data.session.id}`);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not open live room.'));
    } finally {
      setBusyQuizId(null);
    }
  }

  async function handleDuplicate(quiz) {
    setError('');
    setNotice('');
    setBusyQuizId(quiz.id);
    try {
      const data = await duplicateQuiz(quiz.id);
      setQuizzes((prev) => [data.quiz, ...prev]);
      setNotice(`Created draft copy "${data.quiz.title}".`);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not duplicate quiz.'));
    } finally {
      setBusyQuizId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!quizToDelete) return;
    setError('');
    setNotice('');
    setDeleting(true);
    try {
      await deleteQuiz(quizToDelete.id);
      setQuizzes((prev) => prev.filter((item) => item.id !== quizToDelete.id));
      setNotice(`Deleted "${quizToDelete.title}" and its associated sessions and results.`);
      setQuizToDelete(null);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not delete quiz.'));
      setQuizToDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1 className="page-title">My Quizzes</h1>
          <p className="page-subtitle">
            Welcome, {teacher?.name}. Create quizzes, manage drafts, and prepare them for live sessions.
          </p>
        </div>
        <div className="header-actions">
          <Link to="/teacher/sessions" className="btn btn-secondary">
            Past Sessions
          </Link>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setCreateError('');
              setShowCreateModal(true);
            }}
          >
            + Create Quiz
          </button>
          <button type="button" className="btn btn-secondary" onClick={logout}>
            Logout
          </button>
        </div>
      </div>

      <StatusBanner type="error" message={error} />
      <StatusBanner type="success" message={notice} />

      <div className="toolbar">
        <div className="filter-tabs" role="tablist" aria-label="Filter quizzes">
          {[
            { key: 'all', label: `All (${quizzes.length})` },
            {
              key: 'draft',
              label: `Drafts (${quizzes.filter((q) => q.status === 'draft').length})`,
            },
            {
              key: 'published',
              label: `Published (${quizzes.filter((q) => q.status === 'published').length})`,
            },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={filter === tab.key}
              className={`filter-tab ${filter === tab.key ? 'active' : ''}`}
              onClick={() => setFilter(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          className="form-input search-input"
          placeholder="Search by title or subject..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="loading-box">
          <div className="spinner" aria-hidden="true" />
          <span>Loading your quizzes...</span>
        </div>
      ) : filteredQuizzes.length === 0 ? (
        <div className="card empty-state">
          <h3>{quizzes.length === 0 ? 'No quizzes yet' : 'No matching quizzes'}</h3>
          <p>
            {quizzes.length === 0
              ? 'Create your first multiple-choice quiz to start adding questions.'
              : 'Try changing the status filter or search query.'}
          </p>
          {quizzes.length === 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setCreateError('');
                setShowCreateModal(true);
              }}
            >
              + Create Your First Quiz
            </button>
          )}
        </div>
      ) : (
        <div className="quiz-grid">
          {filteredQuizzes.map((quiz) => {
            const isBusy = busyQuizId === quiz.id;
            return (
              <article className="card quiz-card" key={quiz.id}>
                <div>
                  <div className="quiz-card-top">
                    <div>
                      <h2 className="quiz-card-title">{quiz.title}</h2>
                      <div className="quiz-card-subject">{quiz.subject}</div>
                    </div>
                    <div className="badge-row">
                      <span className={`badge badge-${quiz.status}`}>{quiz.status}</span>
                      <span className={`badge badge-${quiz.difficulty}`}>{quiz.difficulty}</span>
                    </div>
                  </div>

                  {quiz.description && <p className="quiz-card-desc">{quiz.description}</p>}
                </div>

                <div>
                  <div className="quiz-meta-strip">
                    <span>
                      <strong>{quiz.questionCount}</strong>{' '}
                      {quiz.questionCount === 1 ? 'question' : 'questions'}
                    </span>
                    <span>
                      <strong>{quiz.totalMarks}</strong> marks
                    </span>
                    <span>
                      <strong>{quiz.duration}m</strong> (info)
                    </span>
                    {quiz.isLocked && <span className="badge badge-locked">Locked (has sessions)</span>}
                  </div>
                </div>

                <div className="quiz-card-actions">
                  <Link to={`/teacher/quizzes/${quiz.id}/edit`} className="btn btn-secondary btn-sm">
                    {quiz.isLocked ? 'View Questions' : 'Edit'}
                  </Link>

                  {quiz.status === 'draft' && (
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      disabled={isBusy || quiz.questionCount < 1}
                      title={
                        quiz.questionCount < 1
                          ? 'Add at least 1 question before publishing'
                          : 'Publish quiz'
                      }
                      onClick={() => handlePublish(quiz)}
                    >
                      Publish
                    </button>
                  )}

                  {quiz.status === 'published' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={isBusy || quiz.questionCount < 1}
                      onClick={() =>
                        quiz.activeSessionId
                          ? navigate(`/teacher/sessions/${quiz.activeSessionId}`)
                          : handleOpenLiveRoom(quiz)
                      }
                    >
                      {quiz.activeSessionId
                        ? `Resume Room (${quiz.activeJoinCode})`
                        : 'Open Live Room'}
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={isBusy}
                    onClick={() => handleDuplicate(quiz)}
                  >
                    Duplicate
                  </button>

                  <button
                    type="button"
                    className="btn btn-outline-danger btn-sm"
                    disabled={isBusy || quiz.hasActiveSession}
                    title={
                      quiz.hasActiveSession
                        ? 'Cannot delete while a waiting or live session is active'
                        : 'Delete quiz'
                    }
                    onClick={() => setQuizToDelete(quiz)}
                  >
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showCreateModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="create-quiz-title">
          <div className="modal-card modal-lg">
            <div className="modal-header">
              <h2 id="create-quiz-title" className="modal-title">
                Create New Quiz
              </h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowCreateModal(false)}
                disabled={creating}
              >
                Close
              </button>
            </div>

            <StatusBanner type="error" message={createError} />

            <form onSubmit={handleCreateSubmit}>
              <div className="form-group">
                <label htmlFor="quiz-title" className="form-label">
                  Quiz Title
                </label>
                <input
                  id="quiz-title"
                  type="text"
                  className="form-input"
                  value={newQuiz.title}
                  onChange={(e) => setNewQuiz((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g., Operating Systems — Process Scheduling"
                  minLength={2}
                  maxLength={160}
                  required
                />
              </div>

              <div className="form-row-3">
                <div className="form-group">
                  <label htmlFor="quiz-subject" className="form-label">
                    Subject
                  </label>
                  <input
                    id="quiz-subject"
                    type="text"
                    className="form-input"
                    value={newQuiz.subject}
                    onChange={(e) => setNewQuiz((prev) => ({ ...prev, subject: e.target.value }))}
                    placeholder="e.g., Computer Science"
                    maxLength={100}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="quiz-difficulty" className="form-label">
                    Difficulty
                  </label>
                  <select
                    id="quiz-difficulty"
                    className="form-select"
                    value={newQuiz.difficulty}
                    onChange={(e) => setNewQuiz((prev) => ({ ...prev, difficulty: e.target.value }))}
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="quiz-duration" className="form-label">
                    Duration (minutes)
                  </label>
                  <input
                    id="quiz-duration"
                    type="number"
                    min={1}
                    max={300}
                    className="form-input"
                    value={newQuiz.duration}
                    onChange={(e) => setNewQuiz((prev) => ({ ...prev, duration: e.target.value }))}
                    required
                  />
                  <span className="form-help">Informational only (teacher-paced).</span>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="quiz-desc" className="form-label">
                  Description (optional)
                </label>
                <textarea
                  id="quiz-desc"
                  className="form-textarea"
                  rows={3}
                  value={newQuiz.description}
                  onChange={(e) => setNewQuiz((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Topics covered or instructions for your reference..."
                  maxLength={1000}
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowCreateModal(false)}
                  disabled={creating}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={creating}>
                  {creating ? 'Creating...' : 'Create & Add Questions'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(quizToDelete)}
        title="Delete Quiz?"
        message={
          quizToDelete
            ? `Are you sure you want to delete "${quizToDelete.title}"? This will permanently remove the quiz, all its questions, options, answer keys, explanations, past sessions, student responses, and results from the database.`
            : ''
        }
        confirmLabel="Delete Quiz"
        confirmVariant="danger"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setQuizToDelete(null)}
      />
    </div>
  );
}
