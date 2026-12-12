import { api } from './api.js';
import { safe } from './ui.js';

const labels = {
  any: 'Any', open: 'Open', 'in-progress': 'In progress', completed: 'Completed',
  unfinished: 'Unfinished', today: 'Today', tomorrow: 'Tomorrow',
  'this-week': 'This week', 'next-week': 'Next week', overdue: 'Overdue'
};

export function askTaskPanel() {
  return `<section class="panel ask-panel" aria-labelledby="ask-heading">
    <h2 id="ask-heading">Ask My Tasks</h2>
    <p>Ask about your assigned tasks in active assignments.</p>
    <form id="ask-task-form">
      <label for="task-question">Your question</label>
      <div class="ask-controls">
        <input id="task-question" name="question" placeholder="Which in-progress tasks are due this week?" maxlength="280" required>
        <button class="primary" type="submit">Ask</button>
      </div>
    </form>
    <div id="ask-task-result" role="status" hidden></div>
  </section>`;
}

function localDate(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return now.getFullYear() + '-' + month + '-' + day;
}

function renderAnswer(output, { total, items, filters }) {
  const count = total + (total === 1 ? ' matching task' : ' matching tasks');
  const status = safe(labels[filters.status]);
  const period = safe(labels[filters.period]);
  const rows = items.map(task => {
    const date = new Date(task.dueDate).toISOString().slice(0, 10);
    return `<li>${safe(task.title)} <small>${safe(labels[task.status])} · Due ${date}</small></li>`;
  }).join('');
  const limited = total > items.length ? `<small>Showing the first ${items.length}.</small>` : '';
  output.innerHTML = `<p><strong>${count}</strong> · Status ${status} · Dates ${period}</p>
    ${rows ? '<ul>' + rows + '</ul>' : ''}${limited}`;
}

export function bindAskTasks(page) {
  const form = page.querySelector('#ask-task-form');
  if (!form) return;
  const output = page.querySelector('#ask-task-result');
  const submit = form.querySelector('button');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    submit.disabled = true;
    output.hidden = false;
    output.textContent = 'Checking your tasks…';
    try {
      const result = await api('/tasks/ask', 'POST', { question: form.elements.question.value, today: localDate() });
      renderAnswer(output, result);
    } catch (error) {
      output.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });
}
