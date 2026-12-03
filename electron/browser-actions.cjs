const { randomUUID } = require('node:crypto');

// Snapshot the target in the same isolated world that holds the latest inspection.
// A confirmation remains valid only for that exact node and URL.
async function clickTarget({ evaluate, dialog, window, targetKey, index, signal }) {
  if (signal?.aborted) throw Error('Tâche arrêtée.');
  const token = randomUUID();
  const prefix = `window[${JSON.stringify(targetKey)}]?.[${index}]`;
  const info = await evaluate(`(()=>{const e=${prefix};if(!e||!e.isConnected)throw Error('La page a changé : inspectez-la à nouveau.');const label=(e.innerText||e.getAttribute('aria-label')||e.value||'').trim().slice(0,200);const href=e.href||'';e.__avenClickToken=${JSON.stringify(token)};return {label,href,url:location.href,submit:e.type==='submit'&&!!e.form,disabled:!!e.disabled||e.getAttribute('aria-disabled')==='true'}})()`);
  if (info.disabled) throw Error('Cet élément est désactivé.');
  const sensitive = info.submit || /send|submit|pay|buy|purchase|delete|remove|confirm|envoyer|payer|acheter|supprimer|confirmer|commander/i.test(info.label);
  if (sensitive) {
    const result = await dialog.showMessageBox(window, {
      type: 'warning', buttons: ['Refuser', 'Autoriser'], defaultId: 0, cancelId: 0, noLink: true,
      title: 'Action sur un site', message: `Autoriser le clic sur « ${info.label || 'bouton sans nom'} » ?`,
      detail: `Page : ${info.url}${info.href ? `\nDestination : ${info.href}` : ''}\nVérifiez les conséquences sur le site avant d’autoriser.`,
    });
    if (signal?.aborted) throw Error('Tâche arrêtée.');
    if (result.response !== 1) throw Error('Action sur le site refusée par l’utilisateur.');
  }
  if (signal?.aborted) throw Error('Tâche arrêtée.');
  return evaluate(`(()=>{const e=${prefix};if(!e||!e.isConnected||e.__avenClickToken!==${JSON.stringify(token)}||location.href!==${JSON.stringify(info.url)}||(e.href||'')!==${JSON.stringify(info.href)}||(e.innerText||e.getAttribute('aria-label')||e.value||'').trim().slice(0,200)!==${JSON.stringify(info.label)})throw Error('La page a changé : inspectez-la à nouveau.');e.click();return 'Clic effectué ; inspectez le résultat.'})()`);
}
module.exports = { clickTarget };
