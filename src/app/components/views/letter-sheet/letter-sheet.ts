import { Component, computed, effect, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { jsPDF } from 'jspdf';

const FONT_NAME = 'DejaVuSans';
const MATERNELLE_FONT_NAME = 'MaternelleGraphisme';

type FontFile = { file: string; name: string; style: string };

type PreviewLine = {
  kind: 'letter' | 'name';
  chars: { char: string; font: string }[];
};

type GlyphMetadata = { characterToGlyph(code: number): number };

const MATERNELLE_FONT: FontFile = {
  file: 'MaternelleGraphisme.ttf',
  name: MATERNELLE_FONT_NAME,
  style: 'normal',
};

const fontCache = new Map<string, Promise<string>>();

function loadFont(file: string): Promise<string> {
  let promise = fontCache.get(file);
  if (!promise) {
    promise = (async () => {
      const response = await fetch(new URL(`fonts/${file}`, document.baseURI));
      if (!response.ok) throw new Error(`Failed to load font ${file}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      return btoa(binary);
    })().catch((error) => {
      fontCache.delete(file);
      throw error;
    });
    fontCache.set(file, promise);
  }
  return promise;
}

// The Maternelle font metadata is parsed once by a throwaway jsPDF instance so that the
// preview can check glyph support synchronously.
const maternelleGlyphs = signal<GlyphMetadata | undefined>(undefined);
const maternelleGlyphCache = new Map<string, boolean>();
let maternelleGlyphsPromise: Promise<void> | undefined;

function loadMaternelleGlyphs(): Promise<void> {
  maternelleGlyphsPromise ??= (async () => {
    const { file, name, style } = MATERNELLE_FONT;
    const doc = new jsPDF();
    doc.addFileToVFS(file, await loadFont(file));
    doc.addFont(file, name, style);
    maternelleGlyphs.set(
      (doc.setFont(name, style).getFont() as unknown as { metadata: GlyphMetadata }).metadata,
    );
  })().catch(() => {
    maternelleGlyphsPromise = undefined;
  });
  return maternelleGlyphsPromise;
}

function supportsMaternelle(char: string): boolean {
  const glyphs = maternelleGlyphs();
  if (!glyphs) return false;
  let supported = maternelleGlyphCache.get(char);
  if (supported === undefined) {
    supported = Boolean(glyphs.characterToGlyph(char.codePointAt(0)!));
    maternelleGlyphCache.set(char, supported);
  }
  return supported;
}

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
    return lines.map((line, index) => ({
      kind: index === lines.length - 1 ? 'name' : 'letter',
      chars: Array.from(line).map((char) => ({ char, font: this.fontFor(char) })),
    }));
  });

  constructor() {
    effect(() => {
      if (this.useMaternelle()) void loadMaternelleGlyphs();
    });
  }

  private isAlphabetical(char: string): boolean {
    return /\p{L}/u.test(char) && !this.SYMBOLS.includes(char);
  }

  // Maternelle only for alphabetical letters (incl. umlauts/ß, excl. symbols like ℓ)
  // that the font supports, otherwise the base font.
  private fontFor(char: string): string {
    return this.isAlphabetical(char) && supportsMaternelle(char) ? MATERNELLE_FONT_NAME : FONT_NAME;
  }

  // The preview sheet is the print target: the browser's print dialog turns it into the PDF.
  protected async print(): Promise<void> {
    if (this.lines().length === 0) return;
    if (this.useMaternelle()) await loadMaternelleGlyphs();
    // The browser only prints fonts that are loaded, otherwise it falls back to a default one.
    await document.fonts.ready;
    window.print();
  }
}
