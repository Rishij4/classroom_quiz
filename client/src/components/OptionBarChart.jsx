export default function OptionBarChart({
  optionCounts = { A: 0, B: 0, C: 0, D: 0 },
  options = {},
  correctAnswer = null,
}) {
  const keys = ['A', 'B', 'C', 'D'];
  const totalResponses = keys.reduce((sum, k) => sum + (optionCounts[k] || 0), 0);
  const maxCount = Math.max(1, ...keys.map((k) => optionCounts[k] || 0));

  return (
    <div className="bar-chart">
      {keys.map((key) => {
        const count = optionCounts[key] || 0;
        const pctOfResponses =
          totalResponses > 0 ? Math.round((count / totalResponses) * 100) : 0;
        const barWidth = count > 0 ? Math.max(8, Math.round((count / maxCount) * 100)) : 0;
        const isCorrect = correctAnswer === key;

        return (
          <div key={key} className="bar-row">
            <div className="bar-label-row">
              <span className="bar-option-name">
                <strong>{key}.</strong> {options?.[key] || `Option ${key}`}
                {isCorrect && <span className="badge badge-published" style={{ marginLeft: '0.45rem' }}>Correct</span>}
              </span>
              <span className="bar-count">
                {count} ({pctOfResponses}%)
              </span>
            </div>
            <div className="bar-track" aria-label={`Option ${key}: ${count} responses`}>
              <div
                className={`bar-fill ${isCorrect ? 'bar-fill-correct' : ''}`}
                style={{ width: `${barWidth}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
