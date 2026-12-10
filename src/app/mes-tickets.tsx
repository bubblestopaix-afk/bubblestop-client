import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BoutonGhost, BoutonPrimaire, BoutonRetour, Carte, LigneMenu, Message, TitreKawaii, TitreSection } from '@/components/ui-kit';
import { C, F } from '@/constants/charte';
import { categories } from '@/data/catalogue';
import { exporterTicket } from '@/lib/export-ticket';
import { supabase } from '@/lib/supabase';
import {
  type Achat, type Ticket, type TicketDetail, changerPreferenceTickets, lireAchatsSansTicket,
  lirePreferenceTickets, lireTicketDetail, lireTickets, TAILLE_PAGE_TICKETS,
} from '@/lib/tickets';

const MAGASINS: Record<string, string> = { aix: 'Aix-en-Provence', lyon: 'Lyon', toulouse: 'Toulouse' };
const SAVEURS = new Map(categories.flatMap(c => c.saveurs.map(s => [s.id, s.nom] as const)));
const DATE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Paris' });
const EUR = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const libelleAchat = (achat: Achat) => achat.articles.map(a => `${a.quantite} × ${SAVEURS.get(a.saveur_id) ?? 'Article'}`).join(' · ');
const lieuDate = (achat: Achat | Ticket) => `${MAGASINS[achat.magasin] ?? 'Bubble Stop'} · ${DATE.format(new Date(achat.encaisse_le))}`;

export default function MesTickets() {
  const [client, setClient] = useState<string | null | undefined>();
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setClient(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  if (client === undefined) return <ActivityIndicator style={styles.attente} color={C.violet} />;
  if (!client) return <Redirect href="/compte" />;
  return <Historique key={client} client={client} />;
}

function Historique({ client }: { client: string }) {
  const insets = useSafeAreaInsets();
  const vivant = useRef(true);
  const operation = useRef(false);
  const [actif, setActif] = useState<boolean | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [achats, setAchats] = useState<Achat[]>([]);
  const [plusTickets, setPlusTickets] = useState(false);
  const [plusAchats, setPlusAchats] = useState(false);
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [charge, setCharge] = useState(false);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    vivant.current = true;
    return () => { vivant.current = false; };
  }, []);

  const faire = useCallback(async (action: () => Promise<void>, message: string) => {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setErreur('');
    try {
      await action();
    } catch {
      if (vivant.current) setErreur(message);
    } finally {
      operation.current = false;
      if (vivant.current) setBusy(false);
    }
  }, []);

  const actualiser = useCallback(() => faire(async () => {
    const [preference, nouveauxTickets, nouveauxAchats] = await Promise.all([
      lirePreferenceTickets(client), lireTickets(client), lireAchatsSansTicket(),
    ]);
    if (!vivant.current) return;
    setActif(preference);
    setTickets(nouveauxTickets);
    setAchats(nouveauxAchats);
    setPlusTickets(nouveauxTickets.length === TAILLE_PAGE_TICKETS);
    setPlusAchats(nouveauxAchats.length === TAILLE_PAGE_TICKETS);
    setCharge(true);
  }, 'Impossible de charger tes achats. Réessaie dans un instant.'), [client, faire]);

  useFocusEffect(useCallback(() => { void actualiser(); }, [actualiser]));

  const basculerPreference = () => {
    if (actif === null) return;
    void faire(async () => {
      await changerPreferenceTickets(client, !actif);
      if (vivant.current) setActif(!actif);
    }, 'Impossible d’enregistrer ton choix. Actualise pour le vérifier.');
  };

  const chargerPlusTickets = () => faire(async () => {
    const suivants = await lireTickets(client, tickets[tickets.length - 1]);
    if (!vivant.current) return;
    setTickets(courants => [...courants, ...suivants]);
    setPlusTickets(suivants.length === TAILLE_PAGE_TICKETS);
  }, 'Impossible de charger la suite des tickets.');

  const chargerPlusAchats = () => faire(async () => {
    const suivants = await lireAchatsSansTicket(achats[achats.length - 1]);
    if (!vivant.current) return;
    setAchats(courants => [...courants, ...suivants]);
    setPlusAchats(suivants.length === TAILLE_PAGE_TICKETS);
  }, 'Impossible de charger la suite de l’historique.');

  const ouvrirTicket = (ticket: Ticket) => faire(async () => {
    const contenu = await lireTicketDetail(client, ticket.transaction_id);
    if (vivant.current) setDetail(contenu);
  }, 'Impossible d’ouvrir ce ticket. Réessaie dans un instant.');

  return (
    <ScrollView
      style={styles.fond}
      contentContainerStyle={[styles.contenu, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 24 }]}
      refreshControl={detail ? undefined : <RefreshControl refreshing={busy} onRefresh={actualiser} />}>
      <View style={styles.entete}>
        <BoutonRetour onPress={() => {
          if (detail) { setDetail(null); setErreur(''); }
          else if (router.canGoBack()) router.back();
          else router.replace('/compte');
        }} />
        <TitreKawaii texte={detail ? `Ticket n° ${detail.numero}` : 'Mes tickets'} taille={26} />
      </View>
      {!!erreur && <Message texte={erreur} type="erreur" />}
      {detail ? (
        <Carte style={styles.carte}>
          <Text style={styles.texte}>{lieuDate(detail)}</Text>
          <BoutonPrimaire titre="Enregistrer le PDF" loading={busy} onPress={() => {
            void faire(() => exporterTicket(detail, () => vivant.current), 'Impossible d’enregistrer le PDF sur cet appareil.');
          }} />
          <View style={styles.ticket}>
            {detail.lignes.map((ligne, index) => <Text key={index} style={styles.ligneTicket}>{ligne || ' '}</Text>)}
          </View>
        </Carte>
      ) : (
        <>
          {charge && (
            <>
              <Carte style={styles.carte}>
                <TitreSection texte="Tickets numériques" />
                <Text style={styles.texte}>{actif
                  ? 'Présente ta carte fidélité en caisse ou à la borne. Tes nouveaux tickets s’ajoutent après le paiement.'
                  : 'Active les tickets numériques pour les retrouver automatiquement après tes prochains achats avec ta carte fidélité.'}</Text>
                <Text style={styles.texte}>Tu peux demander une impression en boutique. Tes PDF sont disponibles pendant 24 mois.</Text>
                {!actif && <BoutonGhost titre="Politique de confidentialité" onPress={() => {
                  void Linking.openURL('https://commande.bubblestop.fr/confidentialite');
                }} />}
                {actif
                  ? <BoutonGhost titre="Désactiver les prochains tickets" onPress={basculerPreference} />
                  : <BoutonPrimaire titre="Activer les tickets numériques" disabled={busy} onPress={basculerPreference} />}
              </Carte>

              {tickets.length > 0 ? (
                <Carte>
                  {tickets.map((ticket, index) => (
                    <LigneMenu key={ticket.transaction_id} titre={`Ticket n° ${ticket.numero} · ${EUR.format(ticket.total_centimes / 100)}`}
                      sousTitre={lieuDate(ticket)} onPress={() => void ouvrirTicket(ticket)} separateur={index < tickets.length - 1} />
                  ))}
                  {plusTickets && <BoutonGhost titre="Voir plus de tickets" onPress={() => void chargerPlusTickets()} />}
                </Carte>
              ) : <Text style={styles.texte}>Tu n’as encore aucun ticket numérique.</Text>}

              {achats.length > 0 && (
                <>
                  <TitreSection texte="Achats sans ticket PDF" />
                  <Carte>
                    {achats.map((achat, index) => (
                      <LigneMenu key={achat.transaction_id} titre={lieuDate(achat)} sousTitre={libelleAchat(achat)}
                        separateur={index < achats.length - 1} />
                    ))}
                    {plusAchats && <BoutonGhost titre="Voir plus d’achats" onPress={() => void chargerPlusAchats()} />}
                  </Carte>
                </>
              )}
            </>
          )}
          {!charge && erreur !== '' && <BoutonGhost titre="Réessayer" onPress={actualiser} />}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, backgroundColor: C.fond },
  attente: { flex: 1 },
  contenu: { gap: 14, paddingHorizontal: 18, width: '100%', maxWidth: 650, alignSelf: 'center' },
  entete: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  carte: { padding: 16, gap: 10 },
  texte: { color: C.texte, fontFamily: F.t500, fontSize: 14, lineHeight: 20 },
  ticket: { backgroundColor: C.fond, borderRadius: 12, padding: 12 },
  ligneTicket: { color: C.texte, fontFamily: F.t500, fontSize: 12, lineHeight: 16 },
});
