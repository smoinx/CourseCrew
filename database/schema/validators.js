const taskStates = ['open', 'in-progress', 'completed'];
const intHours = { bsonType: 'int', minimum: 1, maximum: 20 };

const schemas = {
  tasks: {
    required: ['title', 'assignmentId', 'team', 'assignedTo', 'dueDate', 'estimatedHours', 'status'],
    properties: {
      title: { bsonType: 'string', minLength: 1, maxLength: 120 },
      assignmentId: { bsonType: 'objectId' },
      team: { bsonType: 'string' },
      assignedTo: { bsonType: ['null', 'objectId'] },
      dueDate: { bsonType: 'date' },
      estimatedHours: intHours,
      status: { enum: taskStates }
    }
  },
  taskActivity: {
    required: ['taskId', 'actorId', 'action', 'createdAt'],
    properties: {
      taskId: { bsonType: 'objectId' },
      actorId: { bsonType: 'objectId' },
      action: { enum: ['claimed', 'completed'] },
      createdAt: { bsonType: 'date' }
    }
  }
};

export async function installValidators(db) {
  for (const [name, schema] of Object.entries(schemas)) {
    const validator = { $jsonSchema: { bsonType: 'object', ...schema } };
    try {
      await db.createCollection(name, { validator });
    } catch (error) {
      if (error.code !== 48) throw error;
      await db.command({ collMod: name, validator });
    }
  }
}
