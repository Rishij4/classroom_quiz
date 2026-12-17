import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getErrorMessage } from '../../api/axios.js';
import {
  cancelWaitingSessionApi,
  endSessionApi,
  fetchTeacherSession,
  nextQuestionApi,
  removeStudentApi,
  skipWaitingApi,
  startSessionApi,
} from '../../api/sessionApi.js';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import OptionBarChart from '../../components/OptionBarChart.jsx';
import StatusBanner from '../../components/StatusBanner.jsx';
import { useSocket } from '../../hooks/useSocket.js';
import { getTeacherToken } from '../../utils/storage.js';

export default function LiveSessionPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [copied, setCopied] = useState('');

  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [confirmSkipOpen, setConfirmSkipOpen] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [studentToRemove, setStudentToRemove] = useState(null);

  const loadSession = useCallback(async () => {
    try {
      const data = await fetchTeacherSession(sessionId);
      setSnapshot(data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load session details.'));
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const token = getTeacherToken();
  const socketAuth = useMemo(
    () => ({
      role: 'teacher',
      token,
      sessionId,
    }),
    [token, sessionId]
  );

  const { connectionState } = useSocket({
    enabled: Boolean(token && sessionId),
    auth: socketAuth,
    handlers: {
      'teacher:state_update': (nextSnapshot) => {
        setSnapshot(nextSnapshot);
        setLoading(false);
      },
    },
  });

  async function handleCopy(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(''), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  async function handleStartQuiz() {
    setError('');
    setActionBusy(true);
    try {
      const data = await startSessionApi(sessionId);
      setSnapshot(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not start quiz.'));
    } finally {
      setActionBusy(false);
    }
  }

  async function handleNextQuestion() {
    if (!snapshot?.session) return;
    setError('');
    setActionBusy(true);
    try {
      const data = await nextQuestionApi(sessionId, snapshot.session.currentQuestionIndex);
      setSnapshot(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not advance to the next question.'));
    } finally {
      setActionBusy(false);
    }
  }

  async function handleConfirmEndQuiz() {
    if (!snapshot?.session) return;
    setError('');
    setActionBusy(true);
    try {
      const data = await endSessionApi(sessionId, snapshot.session.currentQuestionIndex);
      setSnapshot(data);
      setConfirmEndOpen(false);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not end quiz.'));
      setConfirmEndOpen(false);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleConfirmSkipWaiting() {
    if (!snapshot?.session) return;
    setError('');
    setActionBusy(true);
    try {
      const data = await skipWaitingApi(sessionId, snapshot.session.currentQuestionIndex);
      setSnapshot(data);
      setConfirmSkipOpen(false);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not skip waiting.'));
      setConfirmSkipOpen(false);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleConfirmRemoveStudent() {
    if (!studentToRemove) return;
    setError('');
    setActionBusy(true);
    try {
      const data = await removeStudentApi(sessionId, studentToRemove.id);
      setSnapshot(data);
      setStudentToRemove(null);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not remove student.'));
      setStudentToRemove(null);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleConfirmCloseWaiting() {
    setError('');
    setActionBusy(true);
    try {
      await cancelWaitingSessionApi(sessionId);
      setConfirmCloseOpen(false);
      navigate('/teacher/dashboard', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Could not close waiting room.'));
      setConfirmCloseOpen(false);
    } finally {
      setActionBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="container">
        <div className="loading-box">
          <div className="spinner" aria-hidden="true" />
          <span>Loading live session...</span>
        </div>
      </div>
    );
  }

  if (!snapshot?.session) {
    return (
      <div className="container">
        <Link to="/teacher/dashboard" className="back-link">
          &larr; Back to Dashboard
        </Link>
        <StatusBanner type="error" message={error || 'Session not found.'} />
      </div>
    );
  }

  const { session, currentQuestion, stats, participants } = snapshot;
  const activeParticipants = (participants || []).filter((p) => !p.removed);
  const joinUrl = `${window.location.origin}/join?code=${session.joinCode}`;
  const isLastQuestion =
    session.totalQuestions > 0 && session.currentQuestionIndex >= session.totalQuestions - 1;
  const canAdvance = (stats?.unansweredCount ?? 0) === 0;

  return (
    <div className="container">
      <Link to="/teacher/sessions" className="back-link">
        &larr; All Sessions
      </Link>

      <div className="page-header">
        <div>
          <div className="badge-row" style={{ marginBottom: '0.4rem' }}>
            <span className={`badge badge-session-${session.status}`}>{session.status}</span>
            <span className="join-code-pill">Code: {session.joinCode}</span>
            <span
              className={`badge ${
                connectionState === 'connected' ? 'badge-published' : 'badge-draft'
              }`}
            >
              {connectionState === 'connected' ? 'Live Connected' : 'Reconnecting...'}
            </span>
          </div>
          <h1 className="page-title">{session.quiz?.title || 'Live Quiz Session'}</h1>
          <p className="page-subtitle">
            {session.quiz?.subject} &bull; {session.totalQuestions} Questions &bull;{' '}
            {session.quiz?.totalMarks ?? 0} Marks
          </p>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => handleCopy(session.joinCode, 'code')}
          >
            {copied === 'code' ? 'Code Copied!' : 'Copy Code'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => handleCopy(joinUrl, 'link')}
          >
            {copied === 'link' ? 'Link Copied!' : 'Copy Join Link'}
          </button>
        </div>
      </div>

      {connectionState === 'reconnecting' && (
        <StatusBanner
          type="warning"
          message="Real-time connection interrupted. Attempting to reconnect..."
        />
      )}

      <StatusBanner type="error" message={error} />

      {session.status === 'waiting' && (
        <div className="lobby-grid">
          <section className="card join-code-card">
            <div className="text-muted-sm" style={{ fontWeight: 700, textTransform: 'uppercase' }}>
              Student Join Code
            </div>
            <div className="join-code-hero">{session.joinCode}</div>
            <p className="card-subtitle" style={{ marginBottom: '1.15rem' }}>
              Students join at <strong>{window.location.origin}/join</strong>. Joining locks
              automatically when you start.
            </p>

            <button
              type="button"
              className="btn btn-success btn-block"
              disabled={actionBusy}
              onClick={handleStartQuiz}
            >
              {actionBusy
                ? 'Starting...'
                : `Start Quiz (${activeParticipants.length} ${
                    activeParticipants.length === 1 ? 'student' : 'students'
                  })`}
            </button>

            <button
              type="button"
              className="btn btn-outline-danger btn-block"
              style={{ marginTop: '0.6rem' }}
              disabled={actionBusy}
              onClick={() => setConfirmCloseOpen(true)}
            >
              Close Waiting Room
            </button>
          </section>

          <section className="card">
            <h2 className="card-title">Waiting Room ({activeParticipants.length})</h2>
            <p className="card-subtitle">
              Participants appear in real time with their connection status.
            </p>
            <ParticipantList
              participants={activeParticipants}
              showAnswerStatus={false}
              canRemove
              onRemove={setStudentToRemove}
            />
          </section>
        </div>
      )}

      {session.status === 'live' && (
        <div className="live-grid">
          <section className="card">
            <div className="live-question-header">
              <span className="badge badge-locked">
                Question {session.currentQuestionIndex + 1} of {session.totalQuestions}
              </span>
              {currentQuestion && (
                <span className="badge badge-locked">
                  {currentQuestion.marks} {currentQuestion.marks === 1 ? 'mark' : 'marks'}
                </span>
              )}
            </div>

            {currentQuestion ? (
              <>
                <h2 className="live-question-title">{currentQuestion.text}</h2>

                <div className="stats-strip">
                  <div className="stat-box">
                    <span className="stat-value">{stats?.answeredCount ?? 0}</span>
                    <span className="stat-label">Answered</span>
                  </div>
                  <div className="stat-box">
                    <span className="stat-value">{stats?.unansweredCount ?? 0}</span>
                    <span className="stat-label">Unanswered</span>
                  </div>
                  <div className="stat-box">
                    <span className="stat-value">{stats?.totalActive ?? 0}</span>
                    <span className="stat-label">Active Students</span>
                  </div>
                </div>

                <h3 className="chart-heading">Live Response Distribution (A–D)</h3>
                <OptionBarChart
                  optionCounts={stats?.optionCounts}
                  options={currentQuestion.options}
                />

                <div className="teacher-controls-bar">
                  {!canAdvance && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={actionBusy}
                      onClick={() => setConfirmSkipOpen(true)}
                    >
                      Skip Waiting ({stats?.unansweredCount})
                    </button>
                  )}

                  {isLastQuestion ? (
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={actionBusy || !canAdvance}
                      title={
                        !canAdvance
                          ? 'Wait for all active students to answer or click Skip Waiting'
                          : 'End the quiz session'
                      }
                      onClick={() => setConfirmEndOpen(true)}
                    >
                      End Quiz
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={actionBusy || !canAdvance}
                      title={
                        !canAdvance
                          ? 'Wait for all active students to answer or click Skip Waiting'
                          : 'Advance to next question'
                      }
                      onClick={handleNextQuestion}
                    >
                      {actionBusy ? 'Advancing...' : 'Next Question'}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <p className="text-muted-sm">Loading current question...</p>
            )}
          </section>

          <section className="card">
            <h2 className="card-title">Participants ({activeParticipants.length})</h2>
            <p className="card-subtitle">
              Connection & submission status for Question {session.currentQuestionIndex + 1}.
            </p>
            <ParticipantList
              participants={activeParticipants}
              showAnswerStatus
              canRemove
              onRemove={setStudentToRemove}
            />
          </section>
        </div>
      )}

      {session.status === 'completed' && (
        <div className="card">
          <h2 className="card-title">Quiz Session Completed</h2>
          <p className="card-subtitle">
            All {session.totalQuestions} questions were completed with {activeParticipants.length}{' '}
            active {activeParticipants.length === 1 ? 'participant' : 'participants'}.
          </p>
          <div className="header-actions">
            <Link to={`/teacher/sessions/${session.id}/results`} className="btn btn-primary">
              View Results &amp; Export CSV
            </Link>
            <Link to="/teacher/sessions" className="btn btn-secondary">
              Back to Sessions
            </Link>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmSkipOpen}
        title="Skip Waiting?"
        message={`Skip waiting for ${stats?.unansweredCount ?? 0} unanswered active student(s)? Skipped students will receive 0 marks for this question.`}
        confirmLabel="Skip Waiting"
        confirmVariant="primary"
        busy={actionBusy}
        onConfirm={handleConfirmSkipWaiting}
        onCancel={() => setConfirmSkipOpen(false)}
      />

      <ConfirmModal
        isOpen={confirmEndOpen}
        title="End Quiz Session?"
        message="This will end the live quiz for all students and lock the session."
        confirmLabel="End Quiz"
        confirmVariant="danger"
        busy={actionBusy}
        onConfirm={handleConfirmEndQuiz}
        onCancel={() => setConfirmEndOpen(false)}
      />

      <ConfirmModal
        isOpen={Boolean(studentToRemove)}
        title="Remove Student?"
        message={
          studentToRemove
            ? `Remove ${studentToRemove.name} (${studentToRemove.rollNumber}) from this session? They will be disconnected and excluded from results.`
            : ''
        }
        confirmLabel="Remove Student"
        confirmVariant="danger"
        busy={actionBusy}
        onConfirm={handleConfirmRemoveStudent}
        onCancel={() => setStudentToRemove(null)}
      />

      <ConfirmModal
        isOpen={confirmCloseOpen}
        title="Close Waiting Room?"
        message={`Close waiting room ${session.joinCode}? No results will be saved and a new join code can be created next time.`}
        confirmLabel="Close Waiting Room"
        confirmVariant="danger"
        busy={actionBusy}
        onConfirm={handleConfirmCloseWaiting}
        onCancel={() => setConfirmCloseOpen(false)}
      />
    </div>
  );
}

function ParticipantList({ participants, showAnswerStatus, canRemove, onRemove }) {
  if (participants.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '1.5rem 1rem' }}>
        <h3>No active participants</h3>
        <p style={{ marginBottom: 0 }}>Students joining with the room code appear here.</p>
      </div>
    );
  }

  return (
    <ul className="participant-list">
      {participants.map((student) => (
        <li className="participant-item" key={student.id}>
          <div>
            <div className="participant-name">
              <span
                className={`conn-dot ${student.connected ? 'conn-online' : 'conn-offline'}`}
                title={student.connected ? 'Online' : 'Offline'}
              />
              {student.name}
            </div>
            <div className="text-muted-sm">
              Roll No: {student.rollNumber} &bull; {student.connected ? 'Online' : 'Offline'}
            </div>
          </div>

          <div className="badge-row">
            {showAnswerStatus && (
              <span
                className={`badge ${
                  student.currentStatus === 'answered'
                    ? 'badge-published'
                    : student.currentStatus === 'skipped'
                    ? 'badge-locked'
                    : 'badge-draft'
                }`}
              >
                {student.currentStatus}
              </span>
            )}
            {canRemove && (
              <button
                type="button"
                className="btn btn-outline-danger btn-sm"
                onClick={() => onRemove(student)}
              >
                Remove
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
