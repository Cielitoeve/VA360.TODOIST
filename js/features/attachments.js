'use strict';

/* Adjuntos. Todo va dentro de un bloque para no compartir nombres con otros scripts. */
{
  const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'];
  /**
   * Lo único que se abre en el navegador. Una URL blob hereda el origen de la app, así que un SVG
   * o un HTML podrían ejecutar código con acceso a los datos: esos solo se descargan.
   */
  const OPENABLE_TYPES = [...IMAGE_TYPES, 'application/pdf'];
  const ORPHAN_AGE = 24 * 60 * 60 * 1000;

  const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

  function formatSize(bytes) {
    const units = ['B', 'KB', 'MB', 'GB'];
    let unit = 0;
    for (; bytes >= 1024 && unit < units.length - 1; unit++) bytes /= 1024;
    return `${bytes.toLocaleString('es-ES', { maximumFractionDigits: unit > 1 ? 1 : 0 })} ${units[unit]}`;
  }

  /* ---------- Iconos ---------- */

  const icon = (...shapes) => svg('svg', { viewBox: '0 0 24 24', class: 'attachments-icon', 'aria-hidden': 'true' }, ...shapes);
  const clipIcon = () => icon(svg('path', {
    d: 'M20 11.5 11.5 20a5 5 0 0 1-7-7l9-9a3.3 3.3 0 0 1 4.7 4.7l-9 9a1.6 1.6 0 0 1-2.3-2.3l8-8',
  }));

  /** Dibujo interior de la hoja según el tipo; gana el primero que coincida con el tipo o la extensión. */
  const FILE_DRAWINGS = [
    [/^image\//, 'M8.5 18l3-4.5 2 2.5 1-1.2 2 3.2z'],
    [/^(audio|video)\//, 'M10.5 11.5v6l4.5-3z'],
    [/pdf/, 'M9 18c2-1.5 3.5-4.5 3.5-7 0 3 1.5 5 3.5 5.5-2.5-.5-5 0-7 1.5z'],
    [/zip|compressed|x-tar|\.(rar|7z|gz)$/, 'M10 4v2M10 8v2M10 12v2M9 16h2v2H9z'],
    [/csv|excel|spreadsheet|\.xlsx?$/, 'M9 12h7v6H9zM12.5 12v6M9 15h7'],
    [/^text\/|word|opendocument\.text|\.(docx?|md)$/, 'M9 12h6M9 15h6M9 18h4'],
  ];

  function fileIcon({ type, name }) {
    const description = `${type} ${name}`.toLowerCase();
    const drawing = FILE_DRAWINGS.find(([pattern]) => pattern.test(description))?.[1];
    return icon(svg('path', { d: 'M5.5 2.5H14l5 5v14H5.5zM14 2.5v5h5' }), drawing && svg('path', { d: drawing }));
  }

  /* ---------- Contenido de la tarea abierta ---------- */

  /**
   * Por id de adjunto: { loading, url, failed, broken }. Se conserva entre repintados para no leer
   * IndexedDB ni hacer parpadear las miniaturas. `url` es null si no está en este
   * navegador o, con `failed`, si no se ha podido leer.
   */
  const contents = new Map();

  function contentOf({ id, type }) {
    if (contents.has(id)) return contents.get(id);
    const content = { url: null };
    contents.set(id, content);
    content.loading = fileStore.get(id).catch(() => { content.failed = true; }).then(blob => {
      content.loading = null;
      if (!blob || contents.get(id) !== content) return;
      // El tipo guardado puede venir de una copia manipulada: solo se usa si está permitido.
      const safeType = OPENABLE_TYPES.includes(type) ? type : 'application/octet-stream';
      content.url = URL.createObjectURL(new Blob([blob], { type: safeType }));
    });
    return content;
  }

  function releaseContents(keep = () => false) {
    for (const [id, { url }] of contents) {
      if (keep(id)) continue;
      if (url) URL.revokeObjectURL(url);
      contents.delete(id);
    }
  }
  addEventListener('hashchange', () => releaseContents());

  /* ---------- Subida ---------- */

  /** Por id de tarea: { pending: archivos subiéndose, failures: mensajes de los que han fallado }. */
  const uploads = new Map();

  async function upload(taskId, files) {
    if (!files.length) return;
    const status = uploads.get(taskId) || { pending: 0, failures: [] };
    uploads.set(taskId, status);
    if (!status.pending) status.failures = [];
    status.pending += files.length;
    render();

    const failed = [];
    // A la vez, para que todos queden a nombre de quien los sube aunque después se cambie de usuario.
    await Promise.all(files.map(async file => {
      try {
        await addAttachment(taskId, file);
      } catch (error) {
        const reason = error instanceof ActionError ? error.message : 'No se ha podido subir.';
        const message = reason.includes(file.name) ? reason : `«${file.name}»: ${reason}`;
        failed.push({ name: file.name, message });
        status.failures.push(message);
      }
      status.pending--;
    }));
    if (!status.pending && !status.failures.length) uploads.delete(taskId);
    render();
    if (failed.length === 1) toast(failed[0].message);
    if (failed.length > 1) toast(`No se han podido subir ${failed.length} archivos: ${failed.map(f => f.name).join(', ')}.`);
  }

  const hasFiles = event => !!event.dataTransfer?.types.includes('Files');

  /** Convierte un elemento en destino de archivos arrastrados. */
  function acceptDrops(element, onfiles) {
    const highlight = on => element.classList.toggle('attachments-over', on);
    element.addEventListener('dragover', event => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      highlight(true);
    });
    element.addEventListener('dragleave', event => { if (!element.contains(event.relatedTarget)) highlight(false); });
    element.addEventListener('drop', event => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      highlight(false);
      onfiles([...event.dataTransfer.files]);
    });
  }

  // Al soltar un archivo fuera de la zona, el navegador lo abriría en lugar de la app.
  for (const type of ['dragover', 'drop']) {
    document.addEventListener(type, event => {
      if (event.defaultPrevented || !hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'none';
    });
  }

  /* ---------- Sección de la pantalla de tarea ---------- */

  const focusAddButton = () => $('[data-focus="attachments-add"]')?.focus();

  function uploadZone(task) {
    const input = h('input', {
      type: 'file', multiple: true, hidden: true,
      onchange() {
        const files = [...input.files];
        input.value = ''; // permite volver a elegir el mismo archivo
        upload(task.id, files);
      },
    });
    const pending = uploads.get(task.id)?.pending;
    return h('div', { class: 'attachments-zone' },
      input,
      h('button', { type: 'button', class: 'btn', 'data-focus': 'attachments-add', onclick: () => input.click() }, 'Añadir archivos'),
      h('span', { class: 'attachments-hint' },
        h('span', { class: 'attachments-drag-hint' }, 'o arrástralos aquí. '), `Hasta ${formatSize(MAX_ATTACHMENT_SIZE)} cada uno.`),
      pending > 0 && h('span', { class: 'attachments-progress', role: 'status' }, `Subiendo ${plural(pending, 'archivo', 'archivos')}…`));
  }

  function failureList(task) {
    const status = uploads.get(task.id);
    if (!status?.failures.length) return null;
    return h('div', { class: 'attachments-failures' },
      h('ul', {}, ...status.failures.map(message => h('li', {}, message))),
      h('button', {
        type: 'button', class: 'link-btn', 'data-focus': 'attachments-dismiss', 'aria-label': 'Ocultar los errores de subida',
        onclick() {
          status.failures = [];
          render();
          focusAddButton();
        },
      }, 'Ocultar'));
  }

  function thumbnail(attachment, content) {
    if (!content.url || content.broken || !IMAGE_TYPES.includes(attachment.type)) return fileIcon(attachment);
    const image = h('img', {
      src: content.url, alt: '',
      onerror() {
        content.broken = true;
        image.replaceWith(fileIcon(attachment));
      },
    });
    return image;
  }

  function attachmentRow(attachment, editable) {
    const { id, name } = attachment;
    const content = contentOf(attachment);
    const openable = content.url && OPENABLE_TYPES.includes(attachment.type);
    const openProps = { href: content.url, target: '_blank', rel: 'noopener' };
    const uploader = byId('users', attachment.uploadedBy);

    const row = h('li', { class: 'attachments-item', 'data-attachment': id },
      openable
        // Repite «Abrir» para el ratón; con teclado o lector de pantalla sobraría.
        ? h('a', { class: 'attachments-thumb', ...openProps, 'data-focus': `attachment-thumb-${id}`, tabindex: -1, 'aria-hidden': 'true' }, thumbnail(attachment, content))
        : h('span', { class: 'attachments-thumb' }, thumbnail(attachment, content)),
      h('div', { class: 'attachments-info' },
        h('span', { class: 'attachments-name' }, name),
        h('span', { class: 'attachments-details' },
          [formatSize(attachment.size), uploader?.name, formatDateTime(attachment.createdAt)].filter(Boolean).join(' · ')),
        !content.loading && !content.url && h('span', { class: 'attachments-missing' },
          content.failed ? 'No se ha podido leer el contenido. Vuelve a entrar en la tarea para reintentarlo.'
            : 'El contenido no está en este navegador: no se puede abrir ni descargar.')),
      h('div', { class: 'attachments-actions' },
        openable && h('a', { class: 'link-btn', ...openProps, 'data-focus': `attachment-open-${id}`, 'aria-label': `Abrir ${name}` }, 'Abrir'),
        content.url && h('a', {
          class: 'link-btn', href: content.url, download: name, 'data-focus': `attachment-download-${id}`, 'aria-label': `Descargar ${name}`,
        }, 'Descargar'),
        editable && h('button', {
          type: 'button', class: 'link-btn danger', 'data-focus': `attachment-delete-${id}`, 'aria-label': `Eliminar ${name}`,
          async onclick() { if (await attempt(() => deleteAttachment(id))) focusAddButton(); },
        }, 'Eliminar')));

    content.loading?.then(() => {
      if (!row.isConnected) return; // ya se ha repintado: la fila nueva espera por su cuenta
      const restore = rememberInputs();
      row.replaceWith(attachmentRow(attachment, editable));
      restore();
    });
    return row;
  }

  extend('taskSections', {
    key: 'attachments', order: 20, title: 'Adjuntos',
    render(task) {
      const attachments = ofTask('attachments', task.id);
      const editable = can('task.edit', task);
      releaseContents(id => attachments.some(a => a.id === id));
      if (!editable && !attachments.length) return null;

      const section = h('div', { class: 'attachments' },
        attachments.length > 0 && h('ul', { class: 'attachments-list' }, ...attachments.map(a => attachmentRow(a, editable))),
        editable && failureList(task),
        editable && uploadZone(task));
      if (editable) acceptDrops(section, files => upload(task.id, files));
      return section;
    },
  });

  extend('rowMeta', {
    key: 'attachments', order: 40,
    render(task) {
      const count = ofTask('attachments', task.id).length;
      if (!count) return null;
      const label = plural(count, 'adjunto', 'adjuntos');
      return h('span', { class: 'attachments-count', title: label },
        clipIcon(), h('span', { 'aria-hidden': 'true' }, count), h('span', { class: 'attachments-label' }, label));
    },
  });

  /* ---------- Copia de seguridad ---------- */

  function toBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1] || '');
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(new Blob([blob])); // sin tipo: uno con comas rompería el split
    });
  }

  /** Devuelve null si el texto no es base64 válido o supera el tamaño permitido. */
  function fromBase64(text) {
    if (typeof text !== 'string' || text.length > Math.ceil(MAX_ATTACHMENT_SIZE / 3) * 4) return null;
    let binary;
    try { binary = atob(text); } catch { return null; }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes]);
  }

  /** Lee el contenido de verdad, porque un Blob dañado sigue diciendo su tamaño. */
  const readableSize = async blob => (blob ? (await blob.arrayBuffer()).byteLength : -1);

  /** En la copia: { id de adjunto: contenido en base64 }. Lo que falta o no es válido queda como no disponible. */
  extend('backupParts', {
    key: 'files',
    async collect({ attachments }) {
      const files = {};
      let omitted = 0;
      for (const { id } of attachments) {
        // Un archivo perdido o dañado no debe impedir copiar el resto.
        const blob = await fileStore.get(id).catch(() => null);
        const content = blob && await toBase64(blob).catch(() => null);
        if (content === null) omitted++;
        else files[id] = content;
      }
      if (omitted) toast(`La copia no incluye el contenido de ${plural(omitted, 'adjunto', 'adjuntos')}: no se puede leer en este navegador.`);
      return files;
    },
    async restore(files, data) {
      if (!files || typeof files !== 'object') return;
      for (const { id, size } of data.attachments) {
        if (!Object.hasOwn(files, id)) continue;
        // El contenido de un id nunca cambia. Si el guardado está bien no se pisa, y así se puede deshacer la importación.
        const stored = await fileStore.get(id).then(readableSize).catch(() => -1);
        if (stored === size) continue;
        const blob = fromBase64(files[id]);
        if (blob) await fileStore.put(id, blob);
      }
      releaseContents(); // algunos podían constar como no disponibles
    },
  });

  /* ---------- Limpieza ---------- */

  extend('startup', {
    key: 'attachments',
    async run() {
      // Sus archivos podrían pertenecer a los datos que alguien quiera recuperar.
      if (await repository.hasDamagedData()) return;
      // Primero se marcan y se borran en un arranque posterior: otra pestaña puede estar a punto de deshacer el borrado.
      for (const { id, orphanedAt } of await fileStore.list()) {
        if (byId('attachments', id)) {
          if (orphanedAt) await fileStore.setOrphanedAt(id, 0);
        } else if (!orphanedAt) await fileStore.setOrphanedAt(id, Date.now());
        else if (orphanedAt < Date.now() - ORPHAN_AGE) await fileStore.delete(id);
      }
    },
  });
}
