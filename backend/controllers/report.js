import { id } from '../utils/input.js';
import { completionByStudent } from '../../database/queries/report.js';

export async function report(request, response) {
  const { tasks } = request.app.locals;
  response.json(await completionByStudent(tasks, id(request.params.id)));
}
