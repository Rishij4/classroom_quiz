// Neutralize spreadsheet formula injection characters (=, +, -, @, tab, CR)
const DANGEROUS_PREFIX_RE = /^[\s]*[=+\-@\t\r]/;

export function escapeCsvCell(rawValue) {
  if (rawValue === null || rawValue === undefined) {
    return '""';
  }

  let str = String(rawValue);

  // Prefix with single quote if raw or trimmed value starts with a formula trigger
  if (DANGEROUS_PREFIX_RE.test(str) || /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  // Standard RFC 4180 CSV escaping
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildResultsCsv(report) {
  const { questionAnalytics = [], studentResults = [] } = report;

  const baseHeaders = [
    'Roll Number',
    'Student Name',
    'Status',
    'Score',
    'Total Marks',
    'Percentage (%)',
    'Answered',
    'Skipped',
    'Submission Time',
  ];

  const questionHeaders = [];
  questionAnalytics.forEach((_, idx) => {
    const qNum = idx + 1;
    questionHeaders.push(`Q${qNum} Answer`, `Q${qNum} Outcome`);
  });

  const lines = [];
  lines.push([...baseHeaders, ...questionHeaders].map(escapeCsvCell).join(','));

  for (const student of studentResults) {
    const submissionTime = student.lastSubmittedAt
      ? new Date(student.lastSubmittedAt).toISOString()
      : 'Not submitted';

    const baseRow = [
      student.rollNumber,
      student.studentName,
      student.status,
      student.score,
      student.totalMarks,
      student.percentage,
      student.answeredCount,
      student.skippedCount,
      submissionTime,
    ];

    const answerByIndex = new Map(
      (student.answersSummary || []).map((a) => [a.questionIndex, a])
    );

    const questionCells = [];
    questionAnalytics.forEach((q, idx) => {
      const entry = answerByIndex.get(idx);
      if (!entry || entry.isSkipped || !entry.selectedOption) {
        questionCells.push('Skipped', `0/${q.marks}`);
      } else {
        const outcome = entry.isCorrect
          ? `Correct (+${entry.marksAwarded})`
          : `Incorrect (0/${q.marks})`;
        questionCells.push(entry.selectedOption, outcome);
      }
    });

    lines.push([...baseRow, ...questionCells].map(escapeCsvCell).join(','));
  }

  // Prepend UTF-8 BOM for clean Excel opening
  return `\uFEFF${lines.join('\r\n')}`;
}
