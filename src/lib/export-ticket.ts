import { Platform } from 'react-native';
import type { TicketDetail } from './tickets';

export async function exporterTicket(ticket: TicketDetail, sessionActive: () => boolean) {
  const { creerPdfTicket } = await import('./ticket-pdf');
  const pdf = await creerPdfTicket(ticket.lignes);
  if (!sessionActive()) return;
  const nom = `bubble-stop-${ticket.magasin}-${ticket.numero}.pdf`;

  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }));
    const lien = document.createElement('a');
    lien.href = url;
    lien.download = nom;
    document.body.appendChild(lien);
    lien.click();
    lien.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return;
  }

  const [{ File, Directory, Paths }, partage] = await Promise.all([
    import('expo-file-system'), import('expo-sharing'),
  ]);
  if (!await partage.isAvailableAsync()) throw new Error('Partage indisponible');
  if (!sessionActive()) return;
  const dossier = new Directory(Paths.cache, `ticket-${Date.now()}`);
  dossier.create();
  try {
    const fichier = new File(dossier, nom);
    fichier.create();
    fichier.write(pdf);
    await partage.shareAsync(fichier.uri, {
      mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Enregistrer ou partager le ticket',
    });
  } finally {
    dossier.delete();
  }
}
