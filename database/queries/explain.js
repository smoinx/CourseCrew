import { randomUUID } from 'node:crypto';
import { myTaskIndex } from '../indexes/indexes.js';
import { pageSize, taskProjection } from './task-list.js';

export async function compareTaskIndex(db, tasks, studentId) {
  // Use a temporary copy so the application's live indexes stay available during the demo.
  const sample = await db.createCollection('explain_demo_' + randomUUID().replaceAll('-', ''));
  try {
    await tasks.aggregate([{ $out: sample.collectionName }]).toArray();
    await sample.createIndex({ assignmentId: 1 });
    const explain = () => sample.find({ assignedTo: studentId }, { projection: taskProjection })
      .sort({ dueDate: -1, _id: 1 }).limit(pageSize).explain('executionStats');
    const summarize = ({ executionStats }) => ({
      totalDocsExamined: executionStats.totalDocsExamined,
      executionTimeMillis: executionStats.executionTimeMillis,
      nReturned: executionStats.nReturned
    });
    const before = summarize(await explain());
    await sample.createIndex(myTaskIndex, { name: 'my_tasks_due_date' });
    const after = summarize(await explain());
    return { before, after, index: myTaskIndex };
  } finally {
    await sample.drop();
  }
}
