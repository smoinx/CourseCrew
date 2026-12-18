import { safe } from './ui.js';

const labels = { open: 'Open', 'in-progress': 'In progress', completed: 'Completed' };
const dateLabel = value => new Intl.DateTimeFormat('en', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
}).format(new Date(value));

function heading(title, description, action = '') {
  return `<div class="page-heading"><div><h1>${title}</h1><p>${description}</p></div>${action}</div>`;
}

function assignmentPicker(state) {
  if (!state.assignments.length) return '';
  const options = state.assignments.map(assignment =>
    `<option value="${safe(assignment._id)}" ${assignment._id === state.assignmentId ? 'selected' : ''}>${safe(assignment.title)}</option>`
  ).join('');
  return `<label>Assignment<select id="assignment-select">${options}</select></label>`;
}

function table(state, data, mine, teacher, editable) {
  const { items, total, page, pageSize } = data;
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const start = total ? (page - 1) * pageSize + 1 : 0;
  const end = start ? start + items.length - 1 : 0;
  const rows = items.map(task => {
    let action = '';
    if (teacher && editable) action = '<button data-task-action="edit">Edit</button>';
    if (!teacher && task.status === 'open') action = '<button data-task-action="claim">Claim</button>';
    if (!teacher && task.status === 'in-progress' && task.assignedTo === state.user._id) {
      action = '<button data-task-action="complete">Complete</button>';
    }
    const assignment = state.assignments.find(item => item._id === task.assignmentId);
    return `<tr data-task-id="${safe(task._id)}"><td>${safe(task.title)}${mine && assignment ? '<br><small>' + safe(assignment.title) + '</small>' : ''}</td>
      <td><span class="pill ${safe(task.status)}">${safe(labels[task.status])}</span></td>
      <td>${dateLabel(task.dueDate)}</td><td>${safe(task.estimatedHours)} h</td><td>${action}</td></tr>`;
  }).join('');
  return `<section class="panel">
    <div class="panel-head"><h2>${mine ? 'Assigned to me' : 'Assignment tasks'}</h2><small>${total.toLocaleString()} total</small></div>
    ${items.length ? `<div class="table-scroll"><table><thead><tr><th>Task</th><th>Status</th><th>Due date</th><th>Estimate</th><th aria-label="Actions"></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="empty">No tasks on this page.</p>'}
    <div class="pager"><small>Showing ${start}–${end} of ${total.toLocaleString()}</small>
    <div class="actions"><button id="prev" ${page <= 1 ? 'disabled' : ''}>Previous</button><button id="next" ${page >= lastPage ? 'disabled' : ''}>Next</button></div></div>
  </section>`;
}

function taskSummary({ items, total }) {
  const counts = { open: 0, 'in-progress': 0, completed: 0 };
  for (const task of items) counts[task.status] += 1;
  const icons = { open: '○', 'in-progress': '◐', completed: '✓' };
  const scope = total > items.length ? '<small class="summary-scope">Tasks on this page</small>' : '';
  const cards = Object.entries(labels).map(([status, label]) => `
    <div class="status-card ${status}">
      <span class="status-icon" aria-hidden="true">${icons[status]}</span>
      <span class="status-card-copy"><strong>${counts[status]}</strong><span>${label}</span></span>
    </div>`).join('');
  return `<section class="task-summary" aria-label="Task status summary">${scope}<div class="status-grid">${cards}</div></section>`;
}

function renderBoard(page, state, selected, data, teacher) {
  page.innerHTML = heading('Assignments', teacher ? 'Create coursework and manage assignments for your team.' : 'Find your team’s assignments and claim an open task.',
    teacher ? '<button id="add-assignment" class="primary">+ New assignment</button>' : '');
  if (selected) {
    page.insertAdjacentHTML('beforeend', `<section class="assignment-panel">
      <div>${assignmentPicker(state)}<p>${safe(selected.description)}</p></div>
      ${teacher && !selected.archived ? '<div class="actions"><button id="edit-assignment">Edit assignment</button><button id="add-task" class="primary">+ New task</button></div>' : ''}
    </section>` + taskSummary(data) + table(state, data, false, teacher, !selected.archived));
  } else {
    page.insertAdjacentHTML('beforeend', '<section class="panel"><p class="empty">No assignments yet.</p></section>');
  }
}

function renderReport(page, state, selected, data) {
  const rows = (data || []).map(row => `<tr><td>${safe(row.student)}</td><td>${row.completed}</td><td>${row.estimatedHours} h</td></tr>`).join('');
  page.innerHTML = heading('Reports', 'Completed tasks and estimated hours by student.') +
    (selected ? `<section class="assignment-panel">${assignmentPicker(state)}</section>` : '') +
    `<section class="panel"><div class="panel-head"><h2>Completion by student</h2></div>
    ${rows ? `<div class="table-scroll"><table><thead><tr><th>Student</th><th>Completed</th><th>Estimated hours</th></tr></thead><tbody>${rows}</tbody></table></div>` :
      '<p class="empty">No completed tasks for this assignment yet.</p>'}</section>`;
}

function renderDatabaseDemo(page, state, selected, data) {
  const openTasks = (data?.items || []).filter(task => task.status === 'open');
  const options = openTasks.map(task => `<option value="${safe(task._id)}">${safe(task.title)}</option>`).join('');
  page.innerHTML = heading('Database Demo', 'Run the MongoDB checks for your lab demonstration.') +
    (selected ? `<section class="assignment-panel">${assignmentPicker(state)}</section>` : '') +
    `<div class="demo-grid">
      <section class="panel demo-card"><h3>Schema validation</h3><p>Attempt an insert with zero estimated hours.</p><button id="test-validation" ${selected ? '' : 'disabled'}>Test validation</button><pre class="demo-result" hidden></pre></section>
      <section class="panel demo-card"><h3>Transaction rollback</h3><p>Fail the activity insert after a task claim and check both collections.</p><label>Open task<select id="rollback-task" ${options ? '' : 'disabled'}>${options || '<option>No open tasks on the first page</option>'}</select></label><button id="test-rollback" ${options ? '' : 'disabled'}>Test rollback</button><pre class="demo-result" hidden></pre></section>
      <section class="panel demo-card"><h3>Query optimization</h3><p>Compare execution stats for My Tasks before and after indexing a copy of the data.</p><button id="test-explain">Compare index</button><pre class="demo-result" hidden></pre></section>
    </div>`;
}

export function renderView(page, state, selected, data) {
  if (state.view === 'mine') {
    page.innerHTML = heading('My Tasks', 'See the tasks you claimed and mark finished work complete.') + askTaskPanel() + table(state, data, true, false, false);
    return;
  }
  if (state.view === 'report') return renderReport(page, state, selected, data);
  if (state.view === 'demo') return renderDatabaseDemo(page, state, selected, data);
  renderBoard(page, state, selected, data, state.user.role === 'teacher');
}

const askFilterLabels = {
  ...labels, any: 'Any',
  unfinished: 'Unfinished', today: 'Today', tomorrow: 'Tomorrow',
  'this-week': 'This week', 'next-week': 'Next week', overdue: 'Overdue'
};

function askTaskPanel() {
  return `<section class="panel ask-panel" aria-labelledby="ask-heading">
    <h2 id="ask-heading"><span aria-hidden="true">✦</span> Ask My Tasks</h2>
    <p>Ask AI about your assigned tasks in active assignments.</p>
    <form id="ask-task-form">
      <label for="task-question">Your question</label>
      <div class="ask-controls">
        <input id="task-question" name="question" placeholder="Which in-progress tasks are due this week?" maxlength="280" required>
        <button class="primary" type="submit">Ask</button>
      </div>
      <div class="ask-examples" aria-label="Example questions">
        <button type="button" data-question="Show my in-progress tasks">In progress</button>
        <button type="button" data-question="Which tasks are due this week?">Due this week</button>
        <button type="button" data-question="Show my overdue tasks">Overdue</button>
      </div>
    </form>
    <div id="ask-task-result" role="status" hidden></div>
  </section>`;
}

export function renderAskAnswer(output, { total, items, filters }) {
  const count = total + (total === 1 ? ' matching task' : ' matching tasks');
  const status = safe(askFilterLabels[filters.status]);
  const period = safe(askFilterLabels[filters.period]);
  const rows = items.map(task => {
    const date = new Date(task.dueDate).toISOString().slice(0, 10);
    return `<li>${safe(task.title)} <small>${safe(labels[task.status])} · Due ${date}</small></li>`;
  }).join('');
  const limited = total > items.length ? `<small>Showing the first ${items.length}.</small>` : '';
  output.innerHTML = `<p><strong>${count}</strong> · Status ${status} · Dates ${period}</p>
    ${rows ? '<ul>' + rows + '</ul>' : ''}${limited}`;
}
