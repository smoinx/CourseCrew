import { taskIntent } from '../ai/task-intent.js';
import { fail, requiredText } from '../utils/input.js';
import { findStudentTasks } from '../../database/queries/ask-tasks.js';

function calendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw fail(400, 'A valid local date is required.');
  }
  const date = new Date(value + 'T00:00:00Z');
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw fail(400, 'A valid local date is required.');
  }
  return date;
}

export async function askMyTasks(request, response) {
  const question = requiredText(request.body.question, 280, 'Question');
  const today = calendarDate(request.body.today);
  const intent = taskIntent(question);
  const result = await findStudentTasks(request.app.locals, request.user, intent, today);
  response.json({ ...result, filters: intent });
}
