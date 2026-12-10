import { supabase } from '@/lib/supabase';

export type Ticket = {
  transaction_id: string;
  magasin: string;
  encaisse_le: string;
  numero: string;
  total_centimes: number;
};

export type Achat = Pick<Ticket, 'transaction_id' | 'magasin' | 'encaisse_le'> & {
  articles: { saveur_id: string; quantite: number }[];
};

export type TicketDetail = Ticket & { lignes: string[] };
export const TAILLE_PAGE_TICKETS = 20;
const COLONNES_TICKET = 'transaction_id,magasin,encaisse_le,numero,total_centimes';

export async function lirePreferenceTickets(client: string) {
  const { data, error } = await supabase.from('preferences_tickets_clients')
    .select('active_le').eq('client_id', client).maybeSingle();
  if (error) throw error;
  return !!data;
}

export async function changerPreferenceTickets(client: string, actif: boolean) {
  const table = supabase.from('preferences_tickets_clients');
  const { error } = actif
    ? await table.insert({ client_id: client })
    : await table.delete().eq('client_id', client);
  if (error && !(actif && error.code === '23505')) throw error;
}

export async function lireTickets(client: string, avant?: Ticket): Promise<Ticket[]> {
  let requete = supabase.from('tickets_clients').select(COLONNES_TICKET).eq('client_id', client);
  if (avant) {
    // Ces deux valeurs proviennent des lignes renvoyées par PostgREST.
    requete = requete.or(
      `encaisse_le.lt."${avant.encaisse_le}",and(encaisse_le.eq."${avant.encaisse_le}",transaction_id.lt."${avant.transaction_id}")`,
    );
  }
  const { data, error } = await requete.order('encaisse_le', { ascending: false })
    .order('transaction_id', { ascending: false }).limit(TAILLE_PAGE_TICKETS);
  if (error) throw error;
  return data;
}

export async function lireAchatsSansTicket(avant?: Achat): Promise<Achat[]> {
  const { data, error } = await supabase.rpc('mes_achats_sans_ticket', {
    p_avant: avant?.encaisse_le ?? null, p_avant_id: avant?.transaction_id ?? null,
  });
  if (error) throw error;
  return data;
}

export async function lireTicketDetail(client: string, id: string): Promise<TicketDetail> {
  const { data, error } = await supabase.from('tickets_clients')
    .select(`${COLONNES_TICKET},lignes`).eq('client_id', client).eq('transaction_id', id).single();
  if (error) throw error;
  return data;
}
