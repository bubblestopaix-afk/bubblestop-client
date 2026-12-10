import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { supabase } from '@/lib/supabase';

export function useAccesTickets(client: string | null | undefined): boolean | null {
  const [verification, setVerification] = useState<{ client: string; autorise: boolean } | null>(null);

  useFocusEffect(useCallback(() => {
    if (!client) return;
    let demande = 0;
    const verifier = async () => {
      const courante = ++demande;
      setVerification(null);
      let autorise = false;
      try {
        const { data, error } = await supabase.from('tickets_acces_clients')
          .select('client_id').eq('client_id', client).maybeSingle();
        autorise = !error && data?.client_id === client;
      } catch {
        // Une vérification indisponible ne doit jamais afficher les tickets.
      }
      if (courante === demande) setVerification({ client, autorise });
    };

    void verifier();
    const abonnement = AppState.addEventListener('change', etat => {
      if (etat === 'active') void verifier();
    });
    return () => { demande += 1; abonnement.remove(); };
  }, [client]));

  return client && verification?.client === client ? verification.autorise : null;
}
