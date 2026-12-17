import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../api/axios.js';
import { fetchStudentState, submitStudentAnswerApi } from '../../api/sessionApi.js';
import StatusBanner from '../../components/StatusBanner.jsx';
import { useSocket } from '../../hooks/useSocket.js';
import { clearStudentSession, getStudentSession } from '../../utils/storage.js';

export default function StudentQuizPage() {
  const navigate = useNavigate();
  const savedSession = getStudentSession();
  const participantToken = savedSession?.participantToken || '';

  const [state, setState] = useState(null);
  const [selectedOption, setSelectedOption] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [removedMessage, setRemovedMessage] = useState('');

  const loadState = useCallback(async () => {
    if (!participantToken) {
      navigate('/join', { replace: true });
      return;
    }

    try {
      const data = await fetchStudentState(participantToken);
      setState(data);
      setSelectedOption(data.submission?.selectedOption || '');
      setError('');
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401 || status === 403 || status === 404) {
        clearStudentSession();
      }
      setError(getErrorMessage(err, 'Unable to load your quiz session.'));
    } finally {
      setLoading(false);
    }
  }, [navigate, participantToken]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const socketAuth = useMemo(
    () => ({
      role: 'student',
      participantToken,
    }),
    [participantToken]
  );

  const { connectionState } = useSocket({
    enabled: Boolean(participantToken && !removedMessage),
    auth: socketAuth,
    handlers: {
      'student:state_update': (snapshot) => {
        setState(snapshot);
        setSelectedOption(snapshot.submission?.selectedOption || '');
        setLoading(false);
        setError('');
      },
      'student:question_changed': (payload) => {
        setState((prev) =>
          prev
            ? {
                ...prev,
                session: payload.session,
                currentQuestion: payload.currentQuestion,
                submission: payload.submission,
              }
            : prev
        );
        setSelectedOption('');
        setError('');
      },
      'student:question_skipped': (payload) => {
        setState((prev) =>
          prev
            ? {
                ...prev,
                submission: payload.submission,
              }
            : prev
        );
      },
      'student:session_completed': (payload) => {
        setState((prev) =>
          prev
            ? {
                ...prev,
                session: payload.session,
                currentQuestion: null,
                studentResult: payload.studentResult || null,
              }
            : prev
        );
        if (!payload?.studentResult) {
          loadState();
        }
      },
      'student:removed': (payload) => {
        clearStudentSession();
        setRemovedMessage(
          payload?.message || 'You were removed from this quiz session by the teacher.'
        );
      },
    },
  });

  async function handleSubmitAnswer(e) {
    e.preventDefault();
    if (!selectedOption || !state?.currentQuestion || submitting) return;

    setError('');
    setSubmitting(true);
    try {
      const data = await submitStudentAnswerApi(participantToken, {
        questionId: state.currentQuestion.id,
        selectedOption,
      });
      setState((prev) =>
        prev
          ? {
              ...prev,
              submission: data.submission,
            }
          : prev
      );
    } catch (err) {
      setError(getErrorMessage(err, 'Could not submit your answer.'));
      await loadState();
    } finally {
      setSubmitting(false);
    }
  }

  function handleLeave() {
    clearStudentSession();
    navigate('/join', { replace: true });
  }

  if (loading) {
    return (
      <div className="auth-wrapper">
        <div className="card auth-card">
          <div className="loading-box">
            <div className="spinner" aria-hidden="true" />
            <span>Connecting to session...</span>
          </div>
        </div>
      </div>
    );
  }

  if (removedMessage || (error && !state)) {
    return (
      <div className="auth-wrapper">
        <div className="card auth-card">
          <h1 className="card-title">Session Unavailable</h1>
          <StatusBanner
            type="error"
            message={removedMessage || error || 'No active session found.'}
          />
          <button type="button" className="btn btn-primary btn-block" onClick={handleLeave}>
            Back to Join Page
          </button>
        </div>
      </div>
    );
  }

  const { participant, session, quiz, currentQuestion, submission, studentResult } = state;

  const winnerLabels = {
    1: '🥇 Congratulations! 1st Place Winner!',
    2: '🥈 Congratulations! 2nd Place Winner!',
    3: '🥉 Congratulations! 3rd Place Winner!',
    4: '🏅 Congratulations! 4th Place (Top 5 Winner)!',
    5: '🏅 Congratulations! 5th Place (Top 5 Winner)!',
  };

  return (
    <div className="auth-wrapper">
      <div
        className={`card auth-card ${
          session.status === 'completed' && studentResult
            ? 'student-results-card'
            : 'student-room-card'
        }`}
      >
        <div className="student-meta-bar">
          <div>
            <div className="participant-name">{participant.name}</div>
            <div className="text-muted-sm">Roll No: {participant.rollNumber}</div>
          </div>
          <div className="badge-row">
            <span
              className={`badge ${
                connectionState === 'connected' ? 'badge-published' : 'badge-draft'
              }`}
            >
              {connectionState === 'connected' ? 'Connected' : 'Reconnecting...'}
            </span>
            <code className="join-code-pill">{session.joinCode}</code>
          </div>
        </div>

        {connectionState === 'reconnecting' && session.status !== 'completed' && (
          <StatusBanner type="warning" message="Connection lost. Reconnecting to quiz room..." />
        )}

        <StatusBanner type="error" message={error} />

        {session.status === 'waiting' && (
          <>
            <h1 className="card-title">{quiz?.title}</h1>
            <p className="card-subtitle">
              {quiz?.subject} &bull; {session.totalQuestions}{' '}
              {session.totalQuestions === 1 ? 'question' : 'questions'}
            </p>
            <div className="waiting-box">
              <div className="spinner" aria-hidden="true" />
              <h2>Waiting for your teacher to start</h2>
              <p>
                Keep this page open. Refreshing will keep your place in the room until the quiz
                begins.
              </p>
            </div>
          </>
        )}

        {session.status === 'live' && currentQuestion && (
          <div>
            <div className="student-q-progress">
              Question {session.currentQuestionIndex + 1} of {session.totalQuestions}
            </div>

            {submission?.submitted ? (
              <div className="waiting-box">
                <div className="spinner" aria-hidden="true" />
                {submission.isSkipped ? (
                  <>
                    <h2>Question Skipped by Teacher</h2>
                    <p>Waiting for your teacher to advance to the next question...</p>
                  </>
                ) : (
                  <>
                    <h2>Answer Submitted (Option {submission.selectedOption})</h2>
                    <p>
                      Your answer is saved and locked. Waiting for your teacher to move to the next
                      question...
                    </p>
                  </>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmitAnswer}>
                <h1 className="student-q-text">{currentQuestion.text}</h1>

                <div className="student-options-list" role="radiogroup" aria-label="Answer choices">
                  {['A', 'B', 'C', 'D'].map((key) => {
                    const isSelected = selectedOption === key;
                    return (
                      <label
                        key={key}
                        className={`student-option-btn ${isSelected ? 'selected' : ''}`}
                      >
                        <input
                          type="radio"
                          name="selectedOption"
                          value={key}
                          checked={isSelected}
                          onChange={() => setSelectedOption(key)}
                          className="sr-only-radio"
                        />
                        <span className="student-option-key">{key}</span>
                        <span className="student-option-label">{currentQuestion.options?.[key]}</span>
                      </label>
                    );
                  })}
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-block student-submit-btn"
                  disabled={!selectedOption || submitting}
                >
                  {submitting ? 'Submitting...' : 'Submit Answer'}
                </button>
              </form>
            )}
          </div>
        )}

        {session.status === 'completed' && (
          <div>
            <h1 className="card-title">{quiz?.title} — Results</h1>
            <p className="card-subtitle">
              Quiz completed! Here is your personal performance and answer review.
            </p>

            {studentResult ? (
              <>
                {studentResult.winnerPlace && (
                  <div className="banner banner-success" style={{ fontWeight: 700, textAlign: 'center' }}>
                    {winnerLabels[studentResult.winnerPlace]}
                  </div>
                )}

                <div className="student-score-hero">
                  <div>
                    <div className="student-score-number">
                      {studentResult.score} / {studentResult.totalMarks}
                    </div>
                    <div className="text-muted-sm">
                      Score ({studentResult.percentage}%) &bull; {studentResult.status}
                    </div>
                  </div>
                  <div className="student-rank-pill">
                    Rank #{studentResult.rank} of {studentResult.totalStudents}
                  </div>
                </div>

                <div className="student-review-list">
                  {studentResult.answers.map((item) => (
                    <article className="question-card" key={item.questionIndex}>
                      <div className="question-card-header">
                        <div className="badge-row">
                          <span className="question-number">Q{item.questionIndex + 1}</span>
                          {item.isSkipped ? (
                            <span className="badge badge-locked">Skipped</span>
                          ) : item.isCorrect ? (
                            <span className="badge badge-published">Right</span>
                          ) : (
                            <span className="badge badge-hard">Wrong</span>
                          )}
                          <span className="badge badge-locked">
                            {item.marksAwarded} / {item.maxMarks} marks
                          </span>
                        </div>
                      </div>

                      <p className="question-text">{item.questionText}</p>

                      {item.options && (
                        <div className="options-preview-grid">
                          {['A', 'B', 'C', 'D'].map((key) => {
                            const isSelected = item.selectedOption === key;
                            const isCorrectOpt = item.correctOption === key;
                            let pillClass = 'option-pill';
                            if (isCorrectOpt) {
                              pillClass += ' correct';
                            } else if (isSelected && !item.isCorrect) {
                              pillClass += ' option-wrong';
                            }

                            return (
                              <div key={key} className={pillClass}>
                                <span className="option-key">{key}.</span>
                                <span>
                                  {item.options[key]}
                                  {isSelected && ' (Your choice)'}
                                  {isCorrectOpt && ' (Correct)'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="student-review-summary">
                        <span>
                          <strong>Selected:</strong>{' '}
                          {item.isSkipped || !item.selectedOption ? 'Skipped' : item.selectedOption}
                        </span>
                        <span>
                          <strong>Correct Option:</strong> {item.correctOption}
                        </span>
                      </div>

                      {item.explanation && (
                        <div className="question-explanation">
                          <strong>Explanation:</strong> {item.explanation}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </>
            ) : (
              <div className="waiting-box">
                <h2>Quiz Completed</h2>
                <p>Thank you for participating in {quiz?.title}.</p>
              </div>
            )}

            <div style={{ marginTop: '1.25rem', textAlign: 'center' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleLeave}>
                Exit Session
              </button>
            </div>
          </div>
        )}

        {session.status === 'waiting' && (
          <div style={{ marginTop: '1.25rem', textAlign: 'center' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleLeave}>
              Leave Session
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
