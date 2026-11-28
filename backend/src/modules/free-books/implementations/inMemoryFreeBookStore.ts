import type { LandingExampleSlot } from '../../../../../shared/types/index.ts';
import type {
  FreeBookStore,
  StoredFreeBookRecord,
  StoredLandingExampleRecord,
} from '../freeBooks.interface.ts';

function cloneRecord(record: StoredFreeBookRecord): StoredFreeBookRecord {
  return {
    ...record,
    pages: record.pages.map((page) => ({ ...page })),
  };
}

function cloneExampleRecord(
  record: StoredLandingExampleRecord
): StoredLandingExampleRecord {
  return { ...record };
}

export class InMemoryFreeBookStore implements FreeBookStore {
  private readonly books = new Map<string, StoredFreeBookRecord>();
  private readonly pageAssets = new Map<string, string>();
  private seedMarked = false;

  private readonly examples = new Map<string, StoredLandingExampleRecord>();
  private readonly exampleAssets = new Map<string, string>();
  private examplesSeedMarked = false;

  async isSeedMarked(): Promise<boolean> {
    return this.seedMarked;
  }

  async markSeedDone(): Promise<void> {
    this.seedMarked = true;
  }

  async listBooks(): Promise<StoredFreeBookRecord[]> {
    return Array.from(this.books.values())
      .map(cloneRecord)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAtMs - b.createdAtMs);
  }

  async getBook(bookId: string): Promise<StoredFreeBookRecord | null> {
    const found = this.books.get(bookId);
    return found ? cloneRecord(found) : null;
  }

  async saveBook(book: StoredFreeBookRecord): Promise<void> {
    this.books.set(book.id, cloneRecord(book));
  }

  async deleteBook(bookId: string): Promise<boolean> {
    const existed = this.books.delete(bookId);
    if (!existed) return false;
    const prefix = `${bookId}::`;
    for (const key of this.pageAssets.keys()) {
      if (key.startsWith(prefix)) {
        this.pageAssets.delete(key);
      }
    }
    return true;
  }

  async savePageDrawingDataUrl(
    bookId: string,
    pageId: string,
    drawingDataUrl: string
  ): Promise<void> {
    this.pageAssets.set(`${bookId}::${pageId}`, drawingDataUrl);
  }

  async getPageDrawingDataUrl(
    bookId: string,
    pageId: string
  ): Promise<string | null> {
    return this.pageAssets.get(`${bookId}::${pageId}`) ?? null;
  }

  async deletePageDrawing(bookId: string, pageId: string): Promise<void> {
    this.pageAssets.delete(`${bookId}::${pageId}`);
  }

  async isExamplesSeedMarked(): Promise<boolean> {
    return this.examplesSeedMarked;
  }

  async markExamplesSeedDone(): Promise<void> {
    this.examplesSeedMarked = true;
  }

  async listLandingExamples(): Promise<StoredLandingExampleRecord[]> {
    return Array.from(this.examples.values())
      .map(cloneExampleRecord)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAtMs - b.createdAtMs);
  }

  async getLandingExample(
    exampleId: string
  ): Promise<StoredLandingExampleRecord | null> {
    const found = this.examples.get(exampleId);
    return found ? cloneExampleRecord(found) : null;
  }

  async saveLandingExample(example: StoredLandingExampleRecord): Promise<void> {
    this.examples.set(example.id, cloneExampleRecord(example));
  }

  async deleteLandingExample(exampleId: string): Promise<boolean> {
    const existed = this.examples.delete(exampleId);
    if (!existed) return false;
    const prefix = `${exampleId}::`;
    for (const key of this.exampleAssets.keys()) {
      if (key.startsWith(prefix)) {
        this.exampleAssets.delete(key);
      }
    }
    return true;
  }

  async saveLandingExampleAssetDataUrl(
    exampleId: string,
    slot: LandingExampleSlot,
    assetDataUrl: string
  ): Promise<void> {
    this.exampleAssets.set(`${exampleId}::${slot}`, assetDataUrl);
  }

  async getLandingExampleAssetDataUrl(
    exampleId: string,
    slot: LandingExampleSlot
  ): Promise<string | null> {
    return this.exampleAssets.get(`${exampleId}::${slot}`) ?? null;
  }

  async deleteLandingExampleAsset(
    exampleId: string,
    slot: LandingExampleSlot
  ): Promise<void> {
    this.exampleAssets.delete(`${exampleId}::${slot}`);
  }
}
