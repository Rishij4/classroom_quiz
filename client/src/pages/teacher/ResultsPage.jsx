import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getErrorMessage } from '../../api/axios.js';
import { downloadResultsCsv, fetchSessionResults } from '../../api/resultsApi.js';
import OptionBarChart from '../../components/OptionBarChart.jsx';
import StatusBanner from '../../components/StatusBanner.jsx';

function statusBadgeClass(status) {
  if (status === 'Submitted') return 'badge-published';
  if (status === 'Partial') return 'badge-draft';
  return 'badge-hard';
}

export default function ResultsPage() {
  const { sessionId } = useParams();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [expandedStudentId, setExpandedStudentId] = useState(null);

  const loadResults = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const data = await fetchSessionResults(sessionId);
      setReport(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load session results.'));
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadResults();
  }, [loadResults]);

  async function handleExportCsv() {
    if (!report?.session) return;
    setError('');
    setExporting(true);
    try {
      await downloadResultsCsv(sessionId, report.session.joinCode);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to export CSV.'));
    } finally {
      setExporting(false);
    }
  }

  if (loading) {
    return (
      <div className="container">
        <div className="loading-box">
          <div className="spinner" aria-hidden="true" />
          <span>Loading results...</span>
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="container">
        <Link to="/teacher/sessions" className="back-link">
          &larr; All Sessions
        </Link>
        <StatusBanner type="error" message={error || 'Results unavailable.'} />
      </div>
    );
  }

  const { session, summary, winners = [], studentResults, questionAnalytics } = report;

  const placeLabels = {
    1: '1st Place',
    2: '2nd Place',
    3: '3rd Place',
    4: '4th Place',
    5: '5th Place',
  };

  const placeMedals = {
    1: '🥇',
    2: '🥈',
    3: '🥉',
    4: '🏅',
    5: '🏅',
  };

  return (
    <div className="container">
      <Link to="/teacher/sessions" className="back-link">
        &larr; All Sessions
      </Link>

      <div className="page-header">
        <div>
          <div className="badge-row" style={{ marginBottom: '0.4rem' }}>
            <span className="badge badge-session-completed">completed</span>
            <code className="join-code-pill">Code: {session.joinCode}</code>
            <span className="badge badge-locked">
              {session.totalQuestions} Questions &bull; {session.quiz?.totalMarks ?? 0} Marks
            </span>
          </div>
          <h1 className="page-title">{session.quiz?.title || 'Session Results'}</h1>
          <p className="page-subtitle">
            {session.quiz?.subject}
            {session.endedAt ? ` • Ended ${new Date(session.endedAt).toLocaleString()}` : ''}
          </p>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={exporting}
            onClick={handleExportCsv}
          >
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
        </div>
      </div>

      <StatusBanner type="error" message={error} />

      <div className="results-kpi-grid">
        <div className="card kpi-card">
          <div className="kpi-value">{summary.totalStudents}</div>
          <div className="kpi-label">Active Students</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-value">
            {summary.averageScore} / {session.quiz?.totalMarks ?? 0}
          </div>
          <div className="kpi-label">Average Score ({summary.averagePercentage}%)</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-value">{summary.submittedCount}</div>
          <div className="kpi-label">Submitted All</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-value">
            {summary.partialCount} / {summary.notSubmittedCount}
          </div>
          <div className="kpi-label">Partial / Not Submitted</div>
        </div>
      </div>

      {winners.length > 0 && (
        <section className="card winners-section" style={{ marginTop: '1.25rem' }}>
          <div className="winners-header">
            <h2 className="card-title">Congratulations to Our Top Winners!</h2>
            <p className="card-subtitle" style={{ marginBottom: 0 }}>
              Ranked by highest score (ties broken by earliest submission time).
            </p>
          </div>
          <div className="winners-grid">
            {winners.map((winner) => (
              <div
                key={winner.participantId}
                className={`winner-card winner-place-${winner.place}`}
              >
                <div className="winner-place-badge">
                  <span aria-hidden="true">{placeMedals[winner.place]}</span>{' '}
                  {placeLabels[winner.place]}
                </div>
                <div className="winner-name">{winner.studentName}</div>
                <div className="text-muted-sm">Roll No: {winner.rollNumber}</div>
                <div className="winner-score">
                  {winner.score} / {winner.totalMarks} ({winner.percentage}%)
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="section-stack" style={{ marginTop: '1.25rem' }}>
        <section className="card table-card">
          <div style={{ padding: '1.25rem 1.25rem 0.75rem' }}>
            <h2 className="card-title">Student Performance</h2>
            <p className="card-subtitle" style={{ marginBottom: 0 }}>
              Removed students are excluded. Skipped questions award 0 marks.
            </p>
          </div>

          {studentResults.length === 0 ? (
            <div className="empty-state">
              <h3>No active student results</h3>
              <p style={{ marginBottom: 0 }}>No non-removed students participated in this run.</p>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Roll No</th>
                    <th>Student Name</th>
                    <th>Status</th>
                    <th>Score</th>
                    <th>Percentage</th>
                    <th>Submission Time</th>
                    <th>Answers</th>
                  </tr>
                </thead>
                <tbody>
                  {studentResults.map((student) => {
                    const isExpanded = expandedStudentId === student.id;
                    return (
                      <Fragment key={student.id}>
                        <tr>
                          <td>
                            <strong>#{student.rank}</strong>
                          </td>
                          <td>
                            <strong>{student.rollNumber}</strong>
                          </td>
                          <td>{student.studentName}</td>
                          <td>
                            <span className={`badge ${statusBadgeClass(student.status)}`}>
                              {student.status}
                            </span>
                          </td>
                          <td>
                            <strong>{student.score}</strong> / {student.totalMarks}
                          </td>
                          <td>{student.percentage}%</td>
                          <td className="text-muted-sm">
                            {student.lastSubmittedAt
                              ? new Date(student.lastSubmittedAt).toLocaleString()
                              : '—'}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() =>
                                setExpandedStudentId(isExpanded ? null : student.id)
                              }
                            >
                              {isExpanded ? 'Hide' : 'View'}
                            </button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr>
                            <td colSpan={8} className="expanded-answers-cell">
                              <div className="student-answer-chips">
                                {student.answersSummary.map((ans) => (
                                  <div
                                    key={ans.questionId}
                                    className={`answer-chip ${
                                      ans.isSkipped
                                        ? 'answer-chip-skipped'
                                        : ans.isCorrect
                                        ? 'answer-chip-correct'
                                        : 'answer-chip-wrong'
                                    }`}
                                  >
                                    <div style={{ fontWeight: 700 }}>
                                      Q{ans.questionIndex + 1}:{' '}
                                      {ans.isSkipped
                                        ? 'Skipped'
                                        : `Selected ${ans.selectedOption} (Key: ${ans.correctOption})`}
                                    </div>
                                    <div className="text-muted-sm">
                                      {ans.marksAwarded} / {ans.maxMarks} marks
                                      {ans.submittedAt
                                        ? ` • ${new Date(ans.submittedAt).toLocaleTimeString()}`
                                        : ''}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <h2 className="card-title">Question Accuracy & Option Distribution</h2>
          <p className="card-subtitle">
            Per-question accuracy and A–D option counts across {summary.totalStudents}{' '}
            {summary.totalStudents === 1 ? 'student' : 'students'}.
          </p>

          <div className="question-list">
            {questionAnalytics.map((q) => (
              <article className="question-card" key={q.questionId}>
                <div className="question-card-header">
                  <div className="badge-row">
                    <span className="question-number">Q{q.index + 1}</span>
                    <span className="badge badge-locked">
                      {q.marks} {q.marks === 1 ? 'mark' : 'marks'}
                    </span>
                    <span className="badge badge-published">
                      Accuracy: {q.accuracy}% ({q.correctCount}/{q.totalStudents})
                    </span>
                    {q.skippedCount > 0 && (
                      <span className="badge badge-draft">{q.skippedCount} skipped</span>
                    )}
                  </div>
                </div>

                <p className="question-text">{q.text}</p>

                <OptionBarChart
                  optionCounts={q.optionCounts}
                  options={q.options}
                  correctAnswer={q.correctAnswer}
                />

                {q.explanation && (
                  <div className="question-explanation">
                    <strong>Explanation:</strong> {q.explanation}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
