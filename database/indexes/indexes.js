export const myTaskIndex = { assignedTo: 1, dueDate: -1, _id: 1 };
export async function createIndexes(db) {
  await db.collection('users').createIndex({ email: 1 }, { unique: true });
  await db.collection('appSessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await db.collection('tasks').createIndex({ assignmentId: 1 });
  await db.collection('tasks').createIndex(myTaskIndex, { name: 'my_tasks_due_date' });
}
