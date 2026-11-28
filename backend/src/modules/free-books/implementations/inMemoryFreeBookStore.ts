import type {
  FreeBookStore,
  StoredFreeBookRecord,
} from '../freeBooks.interface.ts';

function cloneRecord(record: StoredFreeBookRecord): StoredFreeBookRecord {
  return {
    ...record,
    pages: record.pages.map((page) => ({ ...page })),
  };
}

export class InMemoryFreeBookStore implements FreeBookStore {
  private readonly books = new Map<string, StoredFreeBookRecord>();
  private readonly pageAssets = new Map<string, string>();
  private seedMarked = false;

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
}
