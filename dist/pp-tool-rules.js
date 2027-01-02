// Explicit list for the exam series in the current question bank. Unlisted
// subjects get paper only. A question-specific restriction takes precedence.
const allowed = new Set(['P1','P2','P3','P4','M1','S1','edexcel-further',
  'cambridge-maths','physics','biology','chemistry','economics']);
const banned = /\b(?:without (?:the use of |using )?(?:a |your )?calculator|(?:do not|must not|may not) use (?:a |your )?calculator|calculators? (?:are |is )?(?:not (?:allowed|permitted)|must not be used)|non[- ]calculator)\b/i;
export function calculatorAllowed(subject, paper={}, text='') {
  if (text && banned.test(String(text).replace(/\s+/g,' '))) return false;
  if (subject !== 'addmaths') return allowed.has(subject);
  // Cambridge 0606 introduced non-calculator Paper 1 in 2025 (syllabus p.9).
  const year = Number(paper?.year), component = String(paper?.paper);
  return Number.isInteger(year) && year >= 2019 && year <= 2027 &&
    /^[12][123]?$/.test(component) && (year < 2025 || component[0] === '2');
}
