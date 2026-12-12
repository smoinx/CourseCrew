export const $ = selector => document.querySelector(selector);
export const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);


let noticeTimer;
export function notice(message, problem = false) {
  const box = $('#notice');
  box.textContent = message;
  box.classList.toggle('problem', problem);
  box.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { box.hidden = true; }, 4200);
}
