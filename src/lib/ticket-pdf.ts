// Le fichier autonome évite l’interop ESM avec tslib dans les bundles Metro.
const { PDFDocument, StandardFonts } = require('pdf-lib/dist/pdf-lib.min.js') as typeof import('pdf-lib');

const LARGEUR = 80 / 25.4 * 72;
const MARGE = 12;
const INTERLIGNE = 11;
const TAILLE_TEXTE = 7;

export async function creerPdfTicket(lignes: string[]) {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Ticket de caisse Bubble Stop');
  const police = await pdf.embedFont(StandardFonts.Courier);
  const caracteres = new Set(police.getCharacterSet());
  const largeurCaractere = police.widthOfTextAtSize('M', TAILLE_TEXTE);
  const caracteresParLigne = Math.floor((LARGEUR - 2 * MARGE) / largeurCaractere);
  const textePdf = (texte: string) => Array.from(texte.normalize('NFC'))
    .map(c => caracteres.has(c.codePointAt(0)!) ? c : ' ').join('');

  const texte = lignes.flatMap(ligne => {
    const lisible = textePdf(ligne);
    const segments: string[] = [];
    for (let debut = 0; debut < lisible.length; debut += caracteresParLigne) {
      segments.push(lisible.slice(debut, debut + caracteresParLigne));
    }
    return segments.length ? segments : [''];
  });
  const lignesParPage = 65;
  for (let debut = 0; debut < texte.length; debut += lignesParPage) {
    const bloc = texte.slice(debut, debut + lignesParPage);
    const hauteur = MARGE * 2 + INTERLIGNE * (bloc.length + 2);
    const page = pdf.addPage([LARGEUR, hauteur]);
    page.drawText('TICKET DE CAISSE', { x: MARGE, y: hauteur - MARGE - 8, font: police, size: 9 });
    bloc.forEach((ligne, index) => {
      page.drawText(ligne, {
        x: MARGE, y: hauteur - MARGE - INTERLIGNE * (index + 2), font: police, size: TAILLE_TEXTE,
      });
    });
  }
  return pdf.save();
}
