import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getErrorMessage } from '../../api/axios.js';
import { cancelWaitingSessionApi, fetchTeacherSessions } from '../../api/sessionApi.js';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import StatusBanner from '../../components/StatusBanner.jsx';

export default function PastSessionsPage() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sessionToClose, setSessionToClose] = useState(null);
  const [closing, setClosing] = useState(false);

  const loadSessions = useCallback(async () => {
    setError('');
    try {
      const data = await fetchTeacherSessions();
      setSessions(data.sessions || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load sessions.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  async function handleConfirmClose() {
    if (!sessionToClose) return;
    setError('');
    setClosing(true);
    try {
      await cancelWaitingSessionApi(sessionToClose.id);
      setSessions((prev) => prev.filter((s) => s.id !== sessionToClose.id));
      setSessionToClose(null);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not close waiting room.'));
      setSessionToClose(null);
    } finally {
      setClosing(false);
    }
  }

  return (
    <div className="container">
      <Link to="/teacher/dashboard" className="back-link">
        &larr; Back to Dashboard
      </Link>

      <div className="page-header">
        <div>
          <h1 className="page-title">Sessions</h1>
          <p className="page-subtitle">
            View active and past live runs across all your published quizzes.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={loadSessions}>
          Refresh
        </button>
      </div>

      <StatusBanner type="error" message={error} />

      {loading ? (
        <div className="loading-box">
          <div className="spinner" aria-hidden="true" />
          <span>Loading sessions...</span>
        </div>
      ) : sessions.length === 0 ? (
        <div className="card empty-state">
          <h3>No sessions yet</h3>
          <p>Open a live room from any published quiz on your dashboard to create a session.</p>
          <Link to="/teacher/dashboard" className="btn btn-primary">
            Go to Dashboard
          </Link>
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Quiz</th>
                  <th>Join Code</th>
                  <th>Status</th>
                  <th>Students</th>
                  <th>Created</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((session) => (
                  <tr key={session.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{session.quiz?.title || 'Deleted Quiz'}</div>
                      <div className="text-muted-sm">{session.quiz?.subject || ''}</div>
                    </td>
                    <td>
                      <code className="join-code-pill">{session.joinCode}</code>
                    </td>
                    <td>
                      <span className={`badge badge-session-${session.status}`}>
                        {session.status}
                      </span>
                    </td>
                    <td>{session.participantCount}</td>
                    <td className="text-muted-sm">
                      {new Date(session.createdAt).toLocaleString()}
                    </td>
                    <td>
                      <div className="header-actions">
                        <Link
                          to={
                            session.status === 'completed'
                              ? `/teacher/sessions/${session.id}/results`
                              : `/teacher/sessions/${session.id}`
                          }
                          className="btn btn-secondary btn-sm"
                        >
                          {session.status === 'completed' ? 'View Results' : 'Open Lobby'}
                        </Link>
                        {session.status === 'waiting' && (
                          <button
                            type="button"
                            className="btn btn-outline-danger btn-sm"
                            onClick={() => setSessionToClose(session)}
                          >
                            Close
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(sessionToClose)}
        title="Close Waiting Room?"
        message={
          sessionToClose
            ? `Close waiting room ${sessionToClose.joinCode} for "${sessionToClose.quiz?.title}"?`
            : ''
        }
        confirmLabel="Close Room"
        confirmVariant="danger"
        busy={closing}
        onConfirm={handleConfirmClose}
        onCancel={() => setSessionToClose(null)}
      />
    </div>
  );
}
