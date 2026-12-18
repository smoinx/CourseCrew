import { api } from './api.js';
import { $, safe, notice } from './ui.js';
import { renderAskAnswer, renderView } from './views.js';
import { createEditor } from './editor.js';

const state = { user: null, view: 'board', assignments: [], assignmentId: null, page: 1, revision: 0, editor: null };
const views = { board: 'Assignments', mine: 'My Tasks', report: 'Reports', demo: 'Database Demo' };
const openEditor = createEditor(state, render);

function showLogin() {
  state.user = null;
  state.revision += 1;
  $('#workspace').hidden = true;
  $('#login').hidden = false;
  $('#login-form').elements.password.value = '';
}

async function openWorkspace(user) {
  Object.assign(state, { user, view: 'board', assignments: [], assignmentId: null, page: 1 });
  $('#login').hidden = true;
  $('#workspace').hidden = false;
  $('#user-name').textContent = user.name;
  $('#user-role').textContent = [user.role, user.team].filter(Boolean).join(' · ');
  $('#avatar').textContent = user.name.split(' ').map(part => part[0]).slice(0, 2).join('');
  const teacher = user.role === 'teacher';
  $('[data-view="mine"]').hidden = teacher;
  $('#open-ask-tasks').hidden = teacher;
  $('[data-view="report"]').hidden = !teacher;
  $('[data-view="demo"]').hidden = !teacher;
  await render();
}

function showDatabaseStatus() {
  api('/health').then(data => {
    for (const link of document.querySelectorAll('[data-download-project]')) link.hidden = !data.projectDownload;
    $('#database-status').classList.remove('offline');
    $('#database-status').textContent = 'MongoDB · ' + data.database;
  }).catch(() => {
    $('#database-status').classList.add('offline');
    $('#database-status').textContent = 'Database unavailable';
  });
}

async function loadView(view, selected) {
  if (view === 'mine') return api('/tasks?view=mine&page=' + state.page);
  if (!selected) return;
  if (view === 'report') return api('/report/' + selected._id);
  if (view === 'demo') return api('/tasks?assignmentId=' + selected._id);
  return api('/tasks?assignmentId=' + selected._id + '&page=' + state.page);
}

function markNavigation(view) {
  $('#breadcrumb').textContent = 'Workspace / ' + views[view];
  for (const button of document.querySelectorAll('[data-view]')) {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}

async function render() {
  const revision = ++state.revision;
  const view = state.view;
  markNavigation(view);
  try {
    const assignments = await api('/assignments');
    if (revision !== state.revision) return;
    state.assignments = assignments;
    const selected = assignments.find(item => item._id === state.assignmentId) || assignments[0];
    state.assignmentId = selected?._id ?? null;
    const data = await loadView(view, selected);
    if (revision !== state.revision) return;
    const page = $('#page');
    renderView(page, state, selected, data);
    bindControls(selected);
    bindTaskActions(page, data);
    bindDemo();
    bindAskTasks(page);
  } catch (error) {
    if (revision !== state.revision) return;
    if (error.status === 401) return showLogin();
    $('#page').innerHTML = '<p class="error" role="alert">' + safe(error.message) + '</p>';
  }
}

function bindControls(selected) {
  $('#assignment-select')?.addEventListener('change', event => {
    state.assignmentId = event.target.value;
    state.page = 1;
    render();
  });
  $('#prev')?.addEventListener('click', () => { state.page -= 1; render(); });
  $('#next')?.addEventListener('click', () => { state.page += 1; render(); });
  $('#add-assignment')?.addEventListener('click', () => openEditor('assignment'));
  $('#edit-assignment')?.addEventListener('click', () => openEditor('assignment', selected));
  $('#add-task')?.addEventListener('click', () => openEditor('task'));
}

function bindTaskActions(page, data) {
  for (const button of page.querySelectorAll('[data-task-action]')) {
    const taskId = button.closest('tr').dataset.taskId;
    button.addEventListener('click', async () => {
      const action = button.dataset.taskAction;
      if (action === 'edit') return openEditor('task', data.items.find(task => task._id === taskId));
      button.disabled = true;
      try {
        await api('/tasks/' + taskId + '/' + action, 'POST');
        notice(action === 'claim' ? 'Task claimed.' : 'Task completed.');
      } catch (error) {
        notice(error.message, true);
      }
      await render();
    });
  }
}

function localDate(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return now.getFullYear() + '-' + month + '-' + day;
}

function bindAskTasks(page) {
  const form = page.querySelector('#ask-task-form');
  if (!form) return;
  const output = page.querySelector('#ask-task-result');
  const submit = form.querySelector('[type=submit]');
  form.querySelector('.ask-examples').addEventListener('click', event => {
    const prompt = event.target.closest('[data-question]');
    if (!prompt || submit.disabled) return;
    form.elements.question.value = prompt.dataset.question;
    form.requestSubmit();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    submit.disabled = true;
    output.hidden = false;
    output.textContent = 'Checking your tasks…';
    try {
      const result = await api('/tasks/ask', 'POST', { question: form.elements.question.value, today: localDate() });
      renderAskAnswer(output, result);
    } catch (error) {
      output.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });
}

function bindDemo() {
  for (const [key, body] of [
    ['validation', () => ({ assignmentId: state.assignmentId })],
    ['rollback', () => ({ taskId: $('#rollback-task').value })],
    ['explain', () => ({})]
  ]) {
    const button = $('#test-' + key);
    if (button) button.addEventListener('click', () => runDemo(button, key, body()));
  }
}

async function runDemo(button, key, body) {
  const output = button.parentElement.querySelector('pre');
  output.hidden = false;
  output.textContent = 'Running…';
  button.disabled = true;
  try {
    const result = await api('/demo/' + key, 'POST', body);
    if (key === 'explain') {
      const rows = [result.before, result.after].map((row, i) => [
        i ? 'After index' : 'Before index',
        'Documents examined: ' + row.totalDocsExamined.toLocaleString(),
        'Time: ' + row.executionTimeMillis + ' ms',
        'Returned: ' + row.nReturned
      ].join('\n'));
      output.textContent = rows.join('\n\n');
    } else if (key === 'validation') {
      output.textContent = result.reason + '\nMongoDB error: ' + result.mongoCode;
    } else {
      output.textContent = (result.rolledBack ? 'Rollback verified' : 'Task state changed') +
        '\nTask status: ' + result.taskStatus + '\nAssigned to: ' + (result.assignedTo ?? 'none') +
        '\nActivity entries: ' + result.activityBefore + ' → ' + result.activityAfter;
    }
  } catch (error) {
    output.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

const loginForm = $('#login-form');
for (const button of loginForm.querySelectorAll('[data-email]')) {
  button.addEventListener('click', () => {
    loginForm.elements.email.value = button.dataset.email;
    loginForm.elements.password.focus();
  });
}
loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = loginForm.querySelector('[type="submit"]');
  submit.disabled = true;
  $('#login-error').hidden = true;
  try {
    const user = await api('/login', 'POST', {
      email: loginForm.elements.email.value, password: loginForm.elements.password.value
    });
    await openWorkspace(user);
  } catch (error) {
    $('#login-error').textContent = error.message;
    $('#login-error').hidden = false;
  } finally {
    submit.disabled = false;
  }
});
$('#logout').addEventListener('click', async () => {
  try {
    await api('/logout', 'POST');
    showLogin();
  } catch (error) {
    notice(error.message, true);
  }
});
for (const button of document.querySelectorAll('[data-view]')) {
  button.addEventListener('click', () => {
    state.view = button.dataset.view;
    state.page = 1;
    render();
  });
}

$('#open-ask-tasks').addEventListener('click', async () => {
  state.view = 'mine';
  state.page = 1;
  await render();
  $('#task-question')?.focus();
});

showDatabaseStatus();
api('/me').then(openWorkspace).catch(showLogin);
