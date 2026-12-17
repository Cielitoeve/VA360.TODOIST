'use strict';

/* Copia de seguridad: todos los datos más lo que añadan las extensiones (backupParts). */

async function buildBackup() {
  const backup = { ...state };
  for (const part of extensions.backupParts) backup[part.key] = await part.collect(state);
  return backup;
}

async function restoreBackup(backup, data) {
  for (const part of extensions.backupParts) await part.restore(backup[part.key], data);
  await replaceData(data);
}

$('#export').addEventListener('click', async () => {
  let url;
  try {
    const json = JSON.stringify(await buildBackup(), null, 2); // falla si los adjuntos ocupan demasiado
    url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  } catch {
    toast('No se ha podido preparar la copia. Puede que los adjuntos ocupen demasiado.');
    return;
  }
  h('a', { href: url, download: `tareas-${today()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('#import').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  let backup, data;
  try {
    backup = JSON.parse(await file.text());
    data = normalize(backup);
  } catch (error) {
    toast(error instanceof NewerVersionError ? error.message : 'Ese archivo no es una copia de esta aplicación.');
    return;
  }
  if (!confirm(`La copia tiene ${data.tasks.length} tareas y ${data.users.length} usuarios, y sustituirá a los datos actuales. ¿Continuar?`)) return;
  try {
    await attempt(() => restoreBackup(backup, data));
  } catch {
    toast('No se ha podido importar la copia. Los datos actuales no han cambiado.');
    return;
  }
  resetQuickAdd();
});
