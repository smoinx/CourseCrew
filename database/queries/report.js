export function completionByStudent(tasks, assignmentId) {
  return tasks.aggregate([
    { $match: { assignmentId, status: 'completed', assignedTo: { $type: 'objectId' } } },
    { $group: { _id: '$assignedTo', completed: { $sum: 1 }, estimatedHours: { $sum: '$estimatedHours' } } },
    { $sort: { completed: -1, _id: 1 } },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'student' } },
    { $project: { _id: 0, student: { $arrayElemAt: ['$student.name', 0] }, completed: 1, estimatedHours: 1 } }
  ]).toArray();
}
