// Preview a bounded, readable portion of a proposed change before writing it.
function changePreview(before, after) {
  const a = before === null ? [] : before.split('\n');
  const b = after.split('\n');
  let first = 0;
  while (first < a.length && first < b.length && a[first] === b[first]) first++;
  let endA = a.length, endB = b.length;
  while (endA > first && endB > first && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const oldLines = a.slice(first, endA).map(line => '- ' + line);
  const newLines = b.slice(first, endB).map(line => '+ ' + line);
  const preview = [...oldLines, ...newLines].join('\n');
  return `À partir de la ligne ${first + 1} :\n${preview.slice(0, 6000)}${preview.length > 6000 ? '\n… aperçu tronqué' : ''}`;
}

async function approveFileChange({ dialog, window, path, before, after, signal }) {
  if (signal?.aborted) throw Error('Tâche arrêtée.');
  const result = await dialog.showMessageBox(window, {
    type: 'question', buttons: ['Refuser', 'Autoriser'], defaultId: 0, cancelId: 0,
    title: 'Modification du projet', message: `${before === null ? 'Créer' : 'Modifier'} ${path} ?`,
    detail: changePreview(before, after), noLink: true,
  });
  if (signal?.aborted) throw Error('Tâche arrêtée.');
  if (result.response !== 1) throw Error('Modification refusée par l’utilisateur.');
}
module.exports = { changePreview, approveFileChange };
