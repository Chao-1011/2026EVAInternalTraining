'use strict';
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const storageKey = 'eva-404055113-' + version;
// 按固定题目 ID 顺序存储，调整显示顺序时答案和标记仍对应原题。
const storageOrder = [...questions].sort((a, b) => a.id - b.id);
const total = questions.length;
const num = index => String(index + 1).padStart(2, '0');
const icon = name => `<svg aria-hidden="true"><use href="icons.svg#icon-${name}"/></svg>`;
const escapeText = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const profile = $('#profile');
const student = $('#student');
const sheet = $('#sheet');
const drawer = $('#drawer');
const modal = $('#modal');
let filter = 'all';
let current = 0;
let state = restore();
let results;

function fresh() {
  return {name: '', answers: questions.map(q => q.type === '多选题' ? [] : ''), flags: [], done: false};
}
function reorderAttempt(attempt, from, to) {
  return {
    ...attempt,
    answers: to.map(q => attempt.answers[from.indexOf(q)]),
    flags: attempt.flags.map(i => to.indexOf(from[i]))
  };
}
function restore() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (saved?.answers.length === total && Array.isArray(saved.flags)) {
      return reorderAttempt(saved, storageOrder, questions);
    }
  } catch { /* Storage is optional when opening an offline file. */ }
  return fresh();
}
function save() {
  try {
    const saved = reorderAttempt(state, questions, storageOrder);
    sessionStorage.setItem(storageKey, JSON.stringify(saved));
  } catch { /* Keep this attempt in memory. */ }
}
function typeClass(q) {
  if (q.type === '多选题') return 'multi';
  if (q.type === '判断题') return 'judge';
  return '';
}
function showPrompt(q, i) {
  const [title, ...steps] = q.id === 25 ? q.text.split(' ') : [q.text];
  const heading = `<h3 id="title${i}">${escapeText(title)}</h3>`;
  if (!steps.length) return heading;
  return heading + '<div class="steps">' + steps.map(step => {
    const [id, task] = step.split('-');
    return `<span><b>${id}</b>${escapeText(task)}</span>`;
  }).join('') + '</div>';
}
function optionRow(q, i, key, j) {
  const chosen = state.answers[i].includes(key);
  const text = escapeText(q.options[j]);
  const letter = `<span class="letter">${key}</span>`;
  if (state.done) {
    const right = q.key.includes(key);
    const color = right ? 'pass' : chosen ? 'miss' : '';
    const mark = color ? `<span class="choice-mark">${icon(right ? 'check' : 'x')}</span>` : '';
    return `<div class="option graded ${color}">${letter}<span>${text}</span>${mark}</div>`;
  }
  const inputType = q.type === '多选题' ? 'checkbox' : 'radio';
  return `<label class="option">
    <input type="${inputType}" name="item${i}" value="${key}" data-item="${i}" ${chosen ? 'checked' : ''}>
    ${letter}<span>${text}</span><span class="choice-mark">${icon('check')}</span>
  </label>`;
}
function questionCard(q, i) {
  const style = typeClass(q);
  const flagged = state.flags.includes(i);
  const type = `<span class="kind ${style}">${q.type}</span><span class="points">${points[q.type]} 分</span>`;
  const flag = `<button class="bookmark" data-flag="${i}" aria-pressed="${flagged}" aria-label="标记第 ${i+1} 题">
    ${icon('bookmark')}<span>${flagged ? '已标记' : '标记'}</span></button>`;
  const short = q.options.length > 4 || q.type === '判断题' || q.id === 25;
  const choices = q.type === '填空题' ?
    (state.done ? '' : `<input type="text" data-item="${i}" aria-labelledby="title${i}" maxlength="120" placeholder="请输入答案" autocomplete="off">`) :
    `<div role="group" aria-labelledby="title${i}" class="choices ${style} ${short ? 'short' : ''}">
      ${letters(q).map((key,j) => optionRow(q,i,key,j)).join('')}</div>`;
  let side = flag;
  let summary = '';
  if (state.done) {
    const {status,earned} = results.items[i];
    const symbol = { pass: 'circle-check', partial: 'circle-alert', miss: 'circle-x' }[status];
    side = `<span class="verdict ${status}">${icon(symbol)}${labels[status]} · ${earned} 分</span>`;
    summary = `<div class="explain">
      <span>你的答案<b>${escapeText(formatAnswer(q,state.answers[i]))}</b></span>
      <span>正确答案<b>${escapeText(formatAnswer(q,q.key))}</b></span>
    </div>`;
  }
  return `<article class="card question" id="q${i}" tabindex="-1" aria-labelledby="title${i}">
    <div class="q-head"><span class="number">${num(i)}</span>${type}${side}</div>
    ${showPrompt(q,i)}
    ${choices}${summary}
  </article>`;
}
function renderSheet() {
  const count = state.done ? results.score : state.answers.filter(answered).length;
  const max = state.done ? 100 : total;
  $('#counter').innerHTML = `<b>${count}</b><span>/ ${max}</span>`;
  $('#counter').setAttribute('aria-label', state.done ? `得分 ${count} 分` : `已答 ${count} 题，共 ${total} 题`);
  $('#bar').style.width = count / max * 100 + '%';
  $('#mini').textContent = state.done ? '' : count + '/' + total;
  all('.tile').forEach((tile, i) => {
    const filled = answered(state.answers[i]);
    const tagged = state.flags.includes(i);
    let status;
    if (state.done) {
      const item = results.items[i];
      tile.className = 'tile ' + item.status;
      status = labels[item.status] + '，得 ' + item.earned + ' 分';
    } else {
      tile.className = 'tile';
      tile.classList.toggle('active', i === current);
      tile.classList.toggle('filled', filled);
      tile.classList.toggle('flagged', tagged);
      status = (filled ? '已答' : '未答') + (tagged ? '，已标记' : '');
    }
    tile.setAttribute('aria-label', `第 ${i+1} 题，${status}`);
  });
}
function renderResults() {
  const section = $('#results');
  section.hidden = !state.done;
  if (!state.done) {
    section.replaceChildren();
    return;
  }
  const {pass,partial,miss} = results.counts;
  section.innerHTML = `<div class="summary">
    <div class="ring" style="--score:${results.score}%">
      <div><b>${results.score}</b>成绩 / 100</div>
    </div>
    <div class="result-label">
      <h2>${escapeText(state.name)}的成绩</h2>
      <p>答对 ${pass} 题　部分得分 ${partial} 题　答错 ${miss} 题</p>
    </div>
  </div>
  <div class="review-tools">
    <button data-filter="all" aria-pressed="true">全部 ${total}</button>
    <button data-filter="partial" aria-pressed="false" ${partial ? '' : 'disabled'}>部分得分 ${partial}</button>
    <button data-filter="miss" aria-pressed="false" ${miss ? '' : 'disabled'}>错题 ${miss}</button>
    <button class="print" aria-label="打印当前结果或另存为 PDF" title="打印当前结果或另存为 PDF">${icon('printer')}<span>打印</span></button>
  </div>`;
}
function render() {
  filter = 'all';
  results = state.done ? grade(questions,state.answers) : null;
  profile.hidden = state.done;
  student.value = state.name;
  renderResults();
  $('#questions').innerHTML = questions.map(questionCard).join('');
  if (!state.done) {
    for (const field of all('.question input[type=text]')) field.value = state.answers[+field.dataset.item];
  }
  $('#navTitle').innerHTML = icon('layout-grid') + (state.done ? '答题结果' : '答题卡');
  const legend = state.done ? Object.entries(labels) : [['filled','已答'],['empty','未答'],['flagged','已标记']];
  $('#legend').innerHTML = legend.map(([cls,text]) => `<span><i class="${cls}"></i>${text}</span>`).join('');
  $('#sheetAction').innerHTML = state.done ?
    `<button class="primary" data-retry>${icon('rotate-ccw')}再答一次</button>` :
    `<button class="primary" data-submit>${icon('send')}提交答卷</button>`;
  const dockAction = $('#dock .primary');
  dockAction.textContent = state.done ? '再答一次' : '提交答卷';
  dockAction.toggleAttribute('data-submit', !state.done);
  dockAction.toggleAttribute('data-retry', state.done);
  $('#openSheet').innerHTML = icon('layout-grid') + (state.done ? '答题结果' : '答题卡') + '<span id="mini"></span>';
  $('.end-submit').hidden = state.done;
  $('#backScore').hidden = !state.done;
  $('#reset').innerHTML = icon('rotate-ccw') + (state.done ? '再答一次' : '重新开始');
  renderSheet();
}
function setFilter(next) {
  filter = next;
  for (const tab of all('[data-filter]')) tab.setAttribute('aria-pressed', tab.dataset.filter === next);
  all('.question').forEach((card,i) => {
    card.hidden = filter !== 'all' && results.items[i].status !== filter;
  });
}
function reveal(el) {
  el.focus({preventScroll:true});
  el.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth'});
}
function go(i) {
  drawer.close();
  const card = $('#q'+i);
  if (card.hidden) setFilter('all');
  current = i;
  renderSheet();
  card.classList.remove('target');
  requestAnimationFrame(() => card.classList.add('target'));
  reveal(card);
}
function openDialog(title, html, action, callback, cancel = '取消') {
  if (drawer.open) drawer.close();
  $('#modalTitle').textContent = title;
  $('#modalText').innerHTML = html;
  $('#cancel').hidden = !cancel;
  $('#cancel').textContent = cancel || '';
  $('#ok').textContent = action;
  $('#ok').onclick = () => { modal.close(); callback?.(); };
  modal.showModal();
}
function submit() {
  if (state.done) return;
  state.name = student.value.trim();
  const missing = state.answers.findIndex(a => !answered(a));
  const count = state.answers.filter(a => !answered(a)).length;
  if (!state.name || missing >= 0) {
    const needInfo = !state.name;
    const msg = (needInfo ? '请先填写姓名。' : '') +
      (count ? `还有 <b>${count}</b> 道题未答，第一道是第 ${missing+1} 题。` : '');
    return openDialog('还有内容未完成','<p>'+msg+'</p>',needInfo ? '补全信息' : '去答题',() => {
      if (needInfo) {
        profile.scrollIntoView({block:'center'});
        student.focus({preventScroll:true});
      } else go(missing);
    },'继续检查');
  }
  const flagged = state.flags.length ? `其中 ${state.flags.length} 题已标记。` : '';
  openDialog('确认交卷？',`<p>已完成全部 ${total} 题。${flagged}交卷后立即显示成绩和逐题结果。</p>`,'确认交卷',() => {
    state.done = true;
    save();
    render();
    window.scrollTo(0,0);
    $('#results').focus({preventScroll:true});
  },'返回检查');
}
function reset() {
  const done = state.done;
  openDialog(done ? '再答一次？' : '重新开始？',
    done ? '本次成绩和答题记录将清空。' : '本次填写的个人信息、答案和标记将清空。',
    done ? '再答一次' : '重新开始',() => {
      state = fresh();
      current = 0;
      save();
      render();
      window.scrollTo(0,0);
    });
}
function rules() {
  openDialog('答题须知', `<p>请填写姓名并完成全部 ${total} 题，满分 100 分。</p>
    <p>单选 12 题，每题 3 分。判断 11 题，每题 2 分。多选 9 题，每题 4 分。填空 1 题，6 分。</p>
    <p><b>多选题</b>全部选对得 ${points.多选题} 分，少选且无错项得 ${multiPartialPoints} 分，选错任何一项得 0 分。</p>
    <p>点击题号可以跳题。标记方便稍后检查，不影响成绩。</p>
    <p>答题记录保存在当前标签页，刷新后可继续。交卷后可查看错题或打印结果。姓名和答卷不会上传。</p>`, '知道了', null, null);
}
for (const el of all('[data-icon]')) el.outerHTML = icon(el.dataset.icon);
$('#tiles').innerHTML = questions.map((_,i) => `<button class="tile" data-go="${i}">${i+1}</button>`).join('');
$('#rules').onclick = rules;
$('#reset').onclick = reset;
$('#backScore').onclick = () => reveal($('#results'));
$('#cancel').onclick = $('#closeModal').onclick = () => modal.close();
$('#openSheet').onclick = () => { drawer.append(sheet); drawer.showModal(); };
$('.sheet-close').onclick = () => drawer.close();
drawer.onclose = () => $('#rail').append(sheet);
matchMedia('(max-width:890px)').addEventListener('change',() => drawer.close());
for (const d of [drawer,modal]) d.addEventListener('click', e => {
  if (e.target !== d) return;
  const box = d.getBoundingClientRect();
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) d.close();
});
document.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  if ('submit' in data) submit();
  if ('retry' in data) reset();
  if ('go' in data) go(+data.go);
  if ('filter' in data) setFilter(data.filter);
  if (button.matches('.print')) window.print();
  if ('flag' in data && !state.done) {
    const i = +data.flag;
    const active = !state.flags.includes(i);
    state.flags = active ? [...state.flags, i] : state.flags.filter(n => n !== i);
    current = i;
    button.setAttribute('aria-pressed', active);
    button.querySelector('span').textContent = active ? '已标记' : '标记';
    save();
    renderSheet();
  }
});
student.oninput = () => { state.name = student.value; save(); };
$('#questions').addEventListener('input', e => {
  const input = e.target;
  if (state.done || !input.hasAttribute('data-item')) return;
  const i = +input.dataset.item;
  current = i;
  state.answers[i] = input.type === 'checkbox' ?
    all(`#q${i} input:checked`).map(el => el.value) : input.value;
  save();
  renderSheet();
});
render();
