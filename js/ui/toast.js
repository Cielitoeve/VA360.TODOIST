'use strict';

/* Aviso al pie, con «Deshacer» opcional. */

let toastTimer, toastUndo;

function toast(message, undo) {
  clearTimeout(toastTimer);
  toastUndo = undo;
  $('#toast span').textContent = message;
  $('#toast button').hidden = !undo;
  // Como popover queda por encima de los diálogos; reabrirlo lo pone sobre el último abierto.
  $('#toast').hidden = false;
  $('#toast').hidePopover();
  $('#toast').showPopover();
  toastTimer = setTimeout(hideToast, 7000);
}
function hideToast() {
  clearTimeout(toastTimer);
  toastUndo = null;
  $('#toast').hidePopover();
  $('#toast').hidden = true;
}
$('#toast button').addEventListener('click', () => {
  const undo = toastUndo;
  hideToast();
  undo?.();
});
