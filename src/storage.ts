import type { SourceItem, VideoDraft, UploadRecord } from "./types.js";

type Storable = SourceItem | VideoDraft | UploadRecord;

class InMemoryStore {
  private data = new Map<string, Storable>();

  get<T extends Storable>(key: string): T | undefined {
    return this.data.get(key) as T | undefined;
  }

  set(key: string, value: Storable): void {
    this.data.set(key, value);
  }

  delete(key: string): boolean {
    return this.data.delete(key);
  }

  list<T extends Storable>(prefix: string): T[] {
    const results: T[] = [];
    for (const [k, v] of this.data) {
      if (k.startsWith(prefix)) results.push(v as T);
    }
    return results;
  }
}

const store = new InMemoryStore();

export function getSource(): SourceItem | undefined {
  return store.get<SourceItem>("source:current");
}

export function setSource(source: SourceItem): void {
  store.set("source:current", source);
}

export function getDraft(id: string): VideoDraft | undefined {
  return store.get<VideoDraft>(`draft:${id}`);
}

export function setDraft(draft: VideoDraft): void {
  store.set(`draft:${draft.id}`, draft);
}

export function getUpload(id: string): UploadRecord | undefined {
  return store.get<UploadRecord>(`upload:${id}`);
}

export function setUpload(record: UploadRecord): void {
  store.set(`upload:${record.id}`, record);
}

export function listUploads(): UploadRecord[] {
  return store.list<UploadRecord>("upload:");
}

export function listDrafts(): VideoDraft[] {
  return store.list<VideoDraft>("draft:");
}
