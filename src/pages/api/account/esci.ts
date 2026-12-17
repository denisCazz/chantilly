import type { APIRoute } from 'astro';
import { chiudiSessioneCliente } from '../../../lib/server/clienti';

export const prerender = false;

export const POST: APIRoute = ({ cookies, redirect }) => {
  chiudiSessioneCliente(cookies);
  return redirect('/account/accedi', 303);
};
