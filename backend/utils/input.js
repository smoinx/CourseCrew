import { ObjectId } from 'mongodb';

export const fail = (status, message) => Object.assign(new Error(message), { status });

export function id(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{24}$/i.test(value)) throw fail(400, 'Invalid ID.');
  return new ObjectId(value);
}

export function requiredText(value, max, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    throw fail(400, label + ' must be between 1 and ' + max + ' characters.');
  }
  return value.trim();
}

export function taskFields(body) {
  const title = requiredText(body.title, 120, 'Task title');
  const dueDate = new Date(body.dueDate);
  if (typeof body.dueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.dueDate) ||
      Number.isNaN(dueDate.getTime()) || dueDate.toISOString().slice(0, 10) !== body.dueDate) {
    throw fail(400, 'Choose a valid due date.');
  }
  if (!Number.isInteger(body.estimatedHours)) throw fail(400, 'Estimated hours must be a whole number.');
  return { title, dueDate, estimatedHours: body.estimatedHours };
}
