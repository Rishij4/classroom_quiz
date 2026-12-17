import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getErrorMessage } from '../../api/axios.js';
import { fetchStudentState, joinSessionApi } from '../../api/sessionApi.js';
import StatusBanner from '../../components/StatusBanner.jsx';
import {
  clearStudentSession,
  getStudentSession,
  setStudentSession,
} from '../../utils/storage.js';

export default function JoinPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [joinCode, setJoinCode] = useState((searchParams.get('code') || '').toUpperCase());
  const [name, setName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [existingSession, setExistingSession] = useState(null);

  useEffect(() => {
    const saved = getStudentSession();
    if (!saved?.participantToken) return;

    let cancelled = false;
    fetchStudentState(saved.participantToken)
      .then((state) => {
        if (!cancelled) {
          setExistingSession(state);
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearStudentSession();
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const data = await joinSessionApi({
        joinCode: joinCode.trim().toUpperCase(),
        name: name.trim(),
        rollNumber: rollNumber.trim(),
      });

      setStudentSession({
        participantToken: data.participantToken,
        sessionId: data.session.id,
        joinCode: data.session.joinCode,
      });

      navigate('/play', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to join this quiz session.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-wrapper">
      <div className="card auth-card student-join-card">
        <h1 className="card-title">Join Live Quiz</h1>
        <p className="card-subtitle">
          Enter the room code shared by your teacher along with your name and roll number.
        </p>

        {existingSession && (
          <div className="banner banner-info" style={{ marginBottom: '1.1rem' }}>
            <div style={{ fontWeight: 600, marginBottom: '0.4rem' }}>
              Active session found: {existingSession.quiz?.title} ({existingSession.session.joinCode})
            </div>
            <div className="header-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => navigate('/play')}
              >
                Resume Session
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  clearStudentSession();
                  setExistingSession(null);
                }}
              >
                Join Different Quiz
              </button>
            </div>
          </div>
        )}

        <StatusBanner type="error" message={error} />

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="join-code" className="form-label">
              Join Code
            </label>
            <input
              id="join-code"
              type="text"
              className="form-input join-code-input"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="e.g. A7K9P2"
              maxLength={12}
              autoCapitalize="characters"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="student-name" className="form-label">
              Full Name
            </label>
            <input
              id="student-name"
              type="text"
              className="form-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your full name"
              maxLength={80}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="student-roll" className="form-label">
              Roll Number
            </label>
            <input
              id="student-roll"
              type="text"
              className="form-input"
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value)}
              placeholder="e.g. 22CS045"
              maxLength={40}
              required
            />
            <span className="form-help">Roll number must be unique within this session.</span>
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? 'Joining...' : 'Join Waiting Room'}
          </button>
        </form>
      </div>
    </div>
  );
}
