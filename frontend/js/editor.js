import { api } from './api.js';
import { $, notice } from './ui.js';

function openEditor(editor, editorForm, state, kind, item) {
  state.editor = { kind, item };
  const isTask = kind === 'task';
  const fields = editorForm.elements;
  editorForm.reset();
  $('#editor-title').textContent = (item ? 'Edit ' : 'New ') + kind;
  $('#editor-error').hidden = true;
  $('#description-field').hidden = isTask;
  $('#task-fields').hidden = !isTask;
  fields.description.required = !isTask;
  fields.dueDate.required = isTask;
  fields.estimatedHours.required = isTask;
  fields.title.value = item?.title || '';
  fields.description.value = item?.description || '';
  fields.dueDate.value = item?.dueDate?.slice(0, 10) || '';
  fields.estimatedHours.value = item?.estimatedHours ?? '';
  editor.showModal();
}

async function saveEditor(event, editor, editorForm, state, render) {
  event.preventDefault();
  const { kind, item } = state.editor;
  const fields = editorForm.elements;
  const body = kind === 'task' ? {
    title: fields.title.value, assignmentId: state.assignmentId, dueDate: fields.dueDate.value,
    estimatedHours: Number(fields.estimatedHours.value)
  } : { title: fields.title.value, description: fields.description.value };
  const submit = editorForm.querySelector('[type="submit"]');
  submit.disabled = true;
  $('#editor-error').hidden = true;
  try {
    const saved = await api('/' + kind + 's' + (item ? '/' + item._id : ''), item ? 'PATCH' : 'POST', body);
    if (kind === 'assignment') state.assignmentId = saved._id;
    if (!item) state.page = 1;
    editor.close();
    notice(item ? 'Changes saved.' : kind === 'task' ? 'Task added.' : 'Assignment added.');
    await render();
  } catch (error) {
    $('#editor-error').textContent = error.message;
    $('#editor-error').hidden = false;
  } finally {
    submit.disabled = false;
  }
}

export function createEditor(state, render) {
  const editor = $('#editor');
  const editorForm = $('#editor-form');
  editorForm.addEventListener('submit', event => saveEditor(event, editor, editorForm, state, render));
  $('#cancel-editor').addEventListener('click', () => editor.close());
  $('#close-editor').addEventListener('click', () => editor.close());
  return (kind, item) => openEditor(editor, editorForm, state, kind, item);
}
