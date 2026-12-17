'use strict';

/* Aviso al pie, con «Deshacer» opcional. */

let toastTimer, toastUndo;

function toast(message, undo) {
  clearTimeout(toastTimer);
  toastUndo = undo;
  $('#toast span').textContent = message;
  $('#toast button').hidden = !undo;
  $('#toast').hidden = false;
  toastTimer = setTimeout(hideToast, 7000);
}
function hideToast() {
  clearTimeout(toastTimer);
  toastUndo = null;
  $('#toast').hidden = true;
}
$('#toast button').addEventListener('click', () => {
  const undo = toastUndo;
  hideToast();
  undo?.();
});
