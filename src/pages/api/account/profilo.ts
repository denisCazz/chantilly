import type { APIRoute } from 'astro';
import { aggiornaProfilo, eliminaCliente, impostaPassword } from '../../../lib/server/db';
import {
  PASSWORD_MIN,
  apriSessioneCliente,
  chiudiSessioneCliente,
  clienteCorrente,
  hashPassword,
  testo,
  verificaPassword,
} from '../../../lib/server/clienti';

export const prerender = false;

/** azione: profilo | password | elimina. Tutte richiedono la sessione cliente. */
export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const cliente = clienteCorrente(cookies);
  if (!cliente) return redirect('/account/accedi', 303);
  const form = await request.formData();
  const esito = (m: string) => redirect(`/account?m=${m}#profilo`, 303);

  switch (form.get('azione')) {
    case 'profilo': {
      const nome = testo(form.get('nome'), 60);
      if (!nome) return esito('nome');
      aggiornaProfilo(cliente.id, {
        nome,
        telefono: testo(form.get('telefono'), 20).replace(/[^\d+ ]/g, '') || null,
        marketing: form.get('marketing') === 'on',
      });
      return esito('salvato');
    }
    case 'password': {
      const attuale = String(form.get('attuale') ?? '');
      const nuova = String(form.get('nuova') ?? '');
      if (!(await verificaPassword(attuale, cliente.password))) return esito('attuale');
      if (nuova.length < PASSWORD_MIN || nuova.length > 200) return esito('corta');
      const versione = impostaPassword(cliente.id, await hashPassword(nuova));
      apriSessioneCliente(cookies, { id: cliente.id, versione });
      return esito('password');
    }
    case 'elimina': {
      if (!(await verificaPassword(String(form.get('conferma') ?? ''), cliente.password)))
        return esito('attuale');
      eliminaCliente(cliente.id);
      chiudiSessioneCliente(cookies);
      return redirect('/account/accedi?m=eliminato', 303);
    }
    default:
      return esito('errore');
  }
};
