import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

type PreviewLine = {
  kind: 'letter' | 'name';
  chars: { char: string; fontFamily: string }[];
};

const FONT_NAME = 'DejaVuSans';
const MATERNELLE_FONT_NAME = 'MaternelleGraphisme';

@Component({
  imports: [FormsModule],
  selector: 'app-letter-sheet',
  templateUrl: './letter-sheet.html',
  styleUrl: './letter-sheet.css',
})
export class LetterSheet {
  protected readonly text = signal('');
  protected readonly useMaternelle = signal(false);

  SYMBOLS = ['+', '*', '→', '←', '↑', '↓', '△', 'ℓ'];

  protected readonly lines = computed(() => {
    const value = this.text().trim().toUpperCase();
    if (!value) return [];
    return [...Array.from(value).filter((c) => c.trim() !== ''), value];
  });

  protected readonly previewLines = computed<PreviewLine[]>(() => {
    const lines = this.lines();
    const useMaternelle = this.useMaternelle();
    return lines.map((line, index) => ({
      kind: index === lines.length - 1 ? 'name' : 'letter',
      chars: Array.from(line).map((char) => ({
        char,
        fontFamily: useMaternelle && this.isAlphabetical(char) ? MATERNELLE_FONT_NAME : FONT_NAME,
      })),
    }));
  });

  // Maternelle only for alphabetical letters (incl. umlauts/ß, excl. symbols like ℓ).
  private isAlphabetical(char: string): boolean {
    return /\p{L}/u.test(char) && !this.SYMBOLS.includes(char);
  }

  // The preview sheet is the print target: the browser's print dialog turns it into the PDF.
  protected async print(): Promise<void> {
    if (this.lines().length === 0) return;
    // The browser only prints fonts that are loaded, otherwise it falls back to a default one.
    await document.fonts.ready;
    window.print();
  }
}
