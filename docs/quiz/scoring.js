'use strict';
const points = { 单选题: 3, 判断题: 2, 多选题: 4, 填空题: 6 };
const multiPartialPoints = 2;
const labels = { pass: '答对', partial: '部分得分', miss: '答错' };

function normalizeText(value) {
  return String(value || '').normalize('NFKC').toLowerCase().replace(/[\s\u200b]+/gu, '');
}

function answered(value) {
  return Array.isArray(value) ? value.length > 0 : normalizeText(value).length > 0;
}

function scoreItem(q, value) {
  const max = points[q.type];
  if (!answered(value)) return 0;
  if (q.type === '填空题') {
    return q.key.some(text => normalizeText(text) === normalizeText(value)) ? max : 0;
  }
  if (q.type !== '多选题') return q.key[0] === value ? max : 0;
  const selections = new Set(value);
  for (const option of selections) {
    if (!q.key.includes(option)) return 0;
  }
  return selections.size === q.key.length ? max : multiPartialPoints;
}

function grade(questions, answers) {
  const counts = { pass: 0, partial: 0, miss: 0 };
  let sum = 0;
  const items = questions.map((q, i) => {
    const earned = scoreItem(q, answers[i]);
    const status = earned === 0 ? 'miss' : earned === points[q.type] ? 'pass' : 'partial';
    counts[status]++;
    sum += earned;
    return { earned, status };
  });
  return { score: sum, items, counts };
}

function letters(question) {
  return question.options.map((_, index) => String.fromCharCode(65 + index));
}

function formatAnswer(q, value) {
  const parts = Array.isArray(value) ? value : [value];
  if (q.type === '填空题') return parts.join(' 或 ');
  if (q.type === '判断题') return q.options[parts[0].charCodeAt(0) - 65];
  return parts.slice().sort().join('、');
}
