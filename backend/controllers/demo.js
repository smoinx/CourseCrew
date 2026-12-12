import { fail, id } from '../utils/input.js';
import { claimTask } from './tasks.js';
import { compareTaskIndex } from '../../database/queries/explain.js';

export async function validate(request, response) {
  const { tasks } = request.app.locals;
  try {
    await tasks.insertOne({
      title: 'Validation demo', assignmentId: id(request.body.assignmentId),
      team: 'Team A', assignedTo: null, dueDate: new Date(), status: 'open', estimatedHours: 0
    });
  } catch (error) {
    if (error.code !== 121) throw error;
    return response.json({ rejected: true, mongoCode: error.code, reason: 'MongoDB rejected estimatedHours: 0. Minimum is 1.' });
  }
  throw fail(500, 'Expected MongoDB to reject the insert.');
}

export async function rollback(request, response) {
  const { tasks, activity, users } = request.app.locals;
  const taskId = id(request.body.taskId);
  const task = await tasks.findOne({ _id: taskId });
  if (!task || task.status !== 'open') throw fail(409, 'Choose an open task for the rollback demo.');
  const student = await users.findOne({ email: 'ayesha@lab.test', team: task.team });
  if (!student) throw fail(404, 'Run the seed script to create the demo student.');
  const before = await activity.countDocuments({ taskId });
  try {
    await claimTask(request.app.locals, taskId, student, 'invalid-demo-action');
  } catch (error) {
    if (error.code !== 121) throw error;
    const after = await tasks.findOne({ _id: taskId });
    const activityCount = await activity.countDocuments({ taskId });
    return response.json({
      mongoCode: error.code, taskStatus: after?.status, assignedTo: after?.assignedTo,
      activityBefore: before, activityAfter: activityCount,
      rolledBack: after?.assignedTo === null && after.status === 'open' && before === activityCount
    });
  }
  throw fail(500, 'Expected MongoDB to abort the transaction.');
}

export async function explain(request, response) {
  const { db, users, tasks } = request.app.locals;
  const student = await users.findOne({ email: 'ayesha@lab.test' });
  if (!student) throw fail(404, 'Run the seed script first.');
  response.json(await compareTaskIndex(db, tasks, student._id));
}
