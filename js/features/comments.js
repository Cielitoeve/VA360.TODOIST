'use strict';

/* Comentarios. Todo va dentro de un bloque para no compartir nombres con otros scripts. */
{
  const UNKNOWN_AUTHOR = { name: 'Usuario desconocido', color: NO_PROJECT_COLOR };

  /** Comentarios abiertos para editar. Solo valen para la tarea y la persona que los abrió. */
  const editing = new Set();
  let editingContext = '';

  function renderSection(task) {
    const user = currentUser();
    const context = `${task.id}-${user.id}`;
    if (context !== editingContext) editing.clear();
    editingContext = context;

    const comments = ofTask('comments', task.id);
    return h('div', { class: 'comments', tabindex: '-1', 'data-focus': 'comments' },
      comments.length
        ? h('ol', { class: 'comments-list' }, ...comments.map(commentItem))
        : h('p', { class: 'comments-empty' }, 'Aún no hay comentarios.'),
      can('comment.create', task) && h('div', { class: 'comments-new' }, avatar(user), newCommentForm(task, context)));
  }

  function commentItem(comment) {
    const author = byId('users', comment.authorId) || UNKNOWN_AUTHOR;
    const date = new Date(comment.createdAt);
    const isEditing = editing.has(comment.id) && can('comment.edit', comment);
    return h('li', { class: 'comments-item', 'data-comment': comment.id, tabindex: '-1', 'data-focus': `comment-${comment.id}` },
      avatar(author),
      h('div', { class: 'comments-body' },
        h('div', { class: 'comments-head' },
          h('strong', {}, author.name),
          h('time', { datetime: Number.isNaN(date.getTime()) ? null : date.toISOString() }, formatDateTime(comment.createdAt)),
          comment.editedAt > 0 && h('span', { class: 'comments-edited', title: formatDateTime(comment.editedAt) }, 'editado')),
        isEditing ? editForm(comment) : h('p', { class: 'comments-text' }, comment.text),
        !isEditing && commentActions(comment, author)));
  }

  function commentActions(comment, author) {
    const button = (name, action, onclick) => h('button', {
      type: 'button', class: 'link-btn', 'data-focus': `comment-${action}-${comment.id}`, onclick,
      'aria-label': `${name} el comentario de ${author.name}: ${formatDateTime(comment.createdAt)}`,
    }, name);
    const buttons = [
      can('comment.edit', comment) && button('Editar', 'edit', () => openEditor(comment)),
      can('comment.delete', comment) && button('Eliminar', 'delete', () => removeComment(comment)),
    ].filter(Boolean);
    return buttons.length > 0 && h('div', { class: 'comments-actions' }, ...buttons);
  }

  /* ---------- Escribir ---------- */

  /** El borrador lleva la tarea y la persona en la clave para no acabar en otra tarea ni a nombre de otro. */
  function newCommentForm(task, context) {
    return textForm({
      key: `comment-new-${context}`, label: 'Nuevo comentario', placeholder: 'Escribe un comentario', submitName: 'Publicar',
      async onSubmit(field) {
        const text = field.value;
        field.value = '';
        if (!await attempt(() => addComment(task.id, text))) field.value = text;
      },
    });
  }

  function editForm(comment) {
    return textForm({
      key: `comment-text-${comment.id}`, label: 'Editar comentario', text: comment.text, submitName: 'Guardar',
      onCancel: () => closeEditor(comment),
      async onSubmit(field) {
        // Guardar sin cambios no debe marcarlo como editado.
        if (field.value.trim() === comment.text.trim()) return closeEditor(comment);
        editing.delete(comment.id);
        if (await attempt(() => updateComment(comment.id, field.value))) focusOn(`comment-edit-${comment.id}`);
        else editing.add(comment.id);
      },
    });
  }

  function textForm({ key, label, text = '', placeholder, submitName, onSubmit, onCancel }) {
    const field = h('textarea', {
      class: 'comments-field', rows: 2, required: true, placeholder, 'aria-label': label,
      'aria-keyshortcuts': 'Control+Enter', 'data-focus': key, 'data-draft': key,
    }, text);
    return h('form', {
      class: 'comments-form',
      onsubmit(event) {
        event.preventDefault();
        onSubmit(field);
      },
      onkeydown(event) {
        if (event.isComposing) return;
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          if (!event.repeat) event.currentTarget.requestSubmit();
        } else if (event.key === 'Escape' && onCancel) {
          event.preventDefault();
          onCancel();
        }
      },
    },
      field,
      h('div', { class: 'comments-form-foot' },
        h('button', { type: 'submit', class: 'primary', 'data-focus': `${key}-submit` }, submitName),
        onCancel && h('button', { type: 'button', class: 'btn', 'data-focus': `${key}-cancel`, onclick: onCancel }, 'Cancelar'),
        h('span', { class: 'comments-hint' }, `Ctrl+Intro para ${submitName.toLowerCase()}`)));
  }

  /* ---------- Editar y eliminar ---------- */

  function openEditor(comment) {
    editing.add(comment.id);
    render();
    const field = focusOn(`comment-text-${comment.id}`);
    field?.setSelectionRange(field.value.length, field.value.length);
  }

  function closeEditor(comment) {
    editing.delete(comment.id);
    render();
    focusOn(`comment-edit-${comment.id}`);
  }

  async function removeComment(comment) {
    const comments = ofTask('comments', comment.taskId);
    const index = comments.findIndex(c => c.id === comment.id);
    const neighbour = comments[index + 1] || comments[index - 1];
    // El botón desaparece con el comentario: sin esto, el foco volvería al principio de la página.
    if (await attempt(() => deleteComment(comment.id))) focusOn(neighbour ? `comment-${neighbour.id}` : 'comments');
  }

  function focusOn(key) {
    const el = $(`[data-focus="${CSS.escape(key)}"]`);
    el?.focus();
    return el;
  }

  /* ---------- Contador en la lista ---------- */

  function renderCount(task) {
    const count = ofTask('comments', task.id).length;
    return count > 0 && h('span', { class: 'comments-count' },
      svg('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' },
        svg('path', { d: 'M3.5 2.5h9a1.5 1.5 0 0 1 1.5 1.5v5.5a1.5 1.5 0 0 1-1.5 1.5H7.5L4.5 13.5V11h-1A1.5 1.5 0 0 1 2 9.5V4a1.5 1.5 0 0 1 1.5-1.5z' })),
      count, h('span', { class: 'comments-count-label' }, count === 1 ? ' comentario' : ' comentarios'));
  }

  addEventListener('beforeunload', event => {
    if ([...document.querySelectorAll('.comments-field')].some(isEdited)) event.preventDefault();
  });

  extend('taskSections', { key: 'comments', order: 30, title: 'Comentarios', render: renderSection });
  extend('rowMeta', { key: 'comments', order: 30, render: renderCount });
}
