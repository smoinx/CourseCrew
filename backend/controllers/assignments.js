import { fail, id, requiredText } from '../utils/input.js';

export async function listAssignments(request, response) {
  const { assignments } = request.app.locals;
  const filter = request.user.role === 'teacher' ? {} : { team: request.user.team };
  response.json(await assignments.find(filter).sort({ archived: 1, createdAt: -1 }).toArray());
}

export async function createAssignment(request, response) {
  const { assignments } = request.app.locals;
  const assignment = {
    title: requiredText(request.body.title, 120, 'Assignment title'),
    description: requiredText(request.body.description, 600, 'Description'),
    team: 'Team A',
    createdAt: new Date(),
    createdBy: request.user._id
  };
  const { insertedId } = await assignments.insertOne(assignment);
  response.status(201).json({ ...assignment, _id: insertedId });
}

export async function updateAssignment(request, response) {
  const { assignments } = request.app.locals;
  const fields = {
    title: requiredText(request.body.title, 120, 'Assignment title'),
    description: requiredText(request.body.description, 600, 'Description')
  };
  const updated = await assignments.findOneAndUpdate(
    { _id: id(request.params.id), archived: { $ne: true } },
    { $set: { ...fields, updatedAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!updated) throw fail(404, 'Editable assignment not found.');
  response.json(updated);
}
