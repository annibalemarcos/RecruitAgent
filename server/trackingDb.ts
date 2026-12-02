import { verifyStoredContact } from './emailVerification.js';
import { dataFs as fs, assertCurrentDataOperation, isCurrentDataOperation } from './dataLifecycle.js';
import path from 'path';
import { TrackedContactRecord, OutreachStatus } from '../src/types/index.js';
import { createHash } from 'node:crypto';

const DB_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'contacts_tracking.json');

// In-memory cache
let memoryCache: TrackedContactRecord[] | null = null;

function isManualTrackingRecord(record: TrackedContactRecord): boolean {
  return record.entryType === 'manual'
    && typeof record.email === 'string'
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.email)
    && typeof record.id === 'string'
    && typeof record.companyName === 'string'
    && typeof record.site === 'string';
}

async function ensureDir() {
  try {
    await fs.mkdir(DB_DIR, { recursive: true });
  } catch {
    // Already exists
  }
}

export async function getAllTrackedContacts(): Promise<TrackedContactRecord[]> {
  assertCurrentDataOperation();
  if (memoryCache !== null) {
    return memoryCache;
  }
  await ensureDir();
  assertCurrentDataOperation();
  try {
    const data = await fs.readFile(DB_FILE, 'utf-8');
    const records = JSON.parse(data) as TrackedContactRecord[];
    memoryCache = [];
    for (const record of records) {
      if (isManualTrackingRecord(record)) { memoryCache.push(record); continue; }
      const verified = await verifyStoredContact(record);
      assertCurrentDataOperation();
      if (verified) memoryCache.push(verified);
    }
  } catch {
    assertCurrentDataOperation();
    memoryCache = [];
  }
  return memoryCache;
}

export async function saveAllTrackedContacts(records: TrackedContactRecord[]): Promise<void> {
  await ensureDir();
  assertCurrentDataOperation();
  const verifiedRecords: TrackedContactRecord[] = [];
  for (const record of records) {
    if (isManualTrackingRecord(record)) { verifiedRecords.push(record); continue; }
    const verified = await verifyStoredContact(record);
    if (verified) verifiedRecords.push(verified);
  }
  records = verifiedRecords;
  assertCurrentDataOperation();
  memoryCache = records;
  await fs.writeFile(DB_FILE, JSON.stringify(records, null, 2), 'utf-8');
}

export async function bulkInsertManualTrackedContacts(emails: string[], status: OutreachStatus, sessionId?: string) {
  const all = await getAllTrackedContacts();
  const now = new Date().toISOString();
  let inserted = 0;
  let updated = 0;
  const saved: TrackedContactRecord[] = [];

  for (const raw of emails) {
    const email = raw.trim().toLowerCase();
    const domain = email.split('@')[1];
    const existingMatches = all.filter((record) => record.email.toLowerCase() === email && (sessionId === undefined || record.sessionId === sessionId));
    const existing = existingMatches.find((record) => !record.sessionId) || existingMatches.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0];
    const record: TrackedContactRecord = existing ? {
      ...existing,
      sessionId,
      status,
      contactedAt: status === 'contacted' ? now : existing.contactedAt,
      discardedAt: status === 'discarded' ? now : existing.discardedAt,
      updatedAt: now,
    } : {
      id: `manual_${createHash('sha256').update(`${sessionId || 'all'}:${email}`).digest('hex').slice(0, 20)}`,
      entryType: 'manual',
      sessionId,
      companyId: `manual_${createHash('sha256').update(domain).digest('hex').slice(0, 12)}`,
      companyName: domain,
      site: `https://${domain}`,
      email,
      classification: 'Contato geral',
      status,
      contactedAt: status === 'contacted' ? now : undefined,
      discardedAt: status === 'discarded' ? now : undefined,
      updatedAt: now,
    };

    if (existing) {
      const index = all.findIndex((item) => item.id === existing.id);
      all[index] = record;
      if (sessionId === undefined) {
        for (let i = all.length - 1; i >= 0; i--) {
          if (all[i].email.toLowerCase() === email && all[i].id !== record.id) all.splice(i, 1);
        }
      }
      updated++;
    } else {
      all.unshift(record);
      inserted++;
    }
    saved.push(record);
  }

  await saveAllTrackedContacts(all);
  return { inserted, updated, contacts: saved };
}

export async function upsertTrackedContact(record: TrackedContactRecord): Promise<TrackedContactRecord> {
  const verified = await verifyStoredContact(record);
  if (!verified) throw new Error('Contato sem email comprovado em fonte oficial acessada.');
  record = verified;
  const all = await getAllTrackedContacts();
  // Find by contact id or email
  const existingIdx = all.findIndex((r) => r.id === record.id || (r.email === record.email && r.companyName === record.companyName));

  const updatedRecord = {
    ...record,
    updatedAt: new Date().toISOString(),
  };

  if (existingIdx >= 0) {
    all[existingIdx] = {
      ...all[existingIdx],
      ...updatedRecord,
    };
  } else {
    all.unshift(updatedRecord);
  }

  await saveAllTrackedContacts(all);
  return updatedRecord;
}

export async function updateTrackedContactStatus(
  id: string,
  updates: {
    status?: OutreachStatus;
    contactedAt?: string;
    discardedAt?: string;
    interviewAt?: string;
    notes?: string;
    discardReason?: string;
  }
): Promise<TrackedContactRecord | null> {
  const all = await getAllTrackedContacts();
  const idx = all.findIndex((r) => r.id === id);
  if (idx < 0) return null;

  all[idx] = {
    ...all[idx],
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  await saveAllTrackedContacts(all);
  return all[idx];
}

export async function bulkUpdateTrackedContactStatus(ids: string[], status: OutreachStatus): Promise<TrackedContactRecord[]> {
  const selected = new Set(ids);
  const all = await getAllTrackedContacts();
  const now = new Date().toISOString();
  const updated = all.filter((record) => selected.has(record.id)).map((record) => ({
    ...record,
    status,
    contactedAt: status === 'contacted' ? now : record.contactedAt,
    discardedAt: status === 'discarded' ? now : record.discardedAt,
    updatedAt: now,
  }));
  if (updated.length) {
    const byId = new Map(updated.map((record) => [record.id, record]));
    await saveAllTrackedContacts(all.map((record) => byId.get(record.id) || record));
  }
  return updated;
}

export async function removeTrackedContact(id: string): Promise<boolean> {
  const all = await getAllTrackedContacts();
  const filtered = all.filter((r) => r.id !== id);
  if (filtered.length === all.length) return false;
  await saveAllTrackedContacts(filtered);
  return true;
}

export async function removeTrackedContacts(ids: string[]): Promise<number> {
  const selected = new Set(ids);
  const all = await getAllTrackedContacts();
  const filtered = all.filter((record) => !selected.has(record.id));
  const removedCount = all.length - filtered.length;
  if (removedCount > 0) await saveAllTrackedContacts(filtered);
  return removedCount;
}

/** Remove known rows by predicate without re-fetching/revalidating unrelated contacts. */
export async function removeTrackedContactsMatching(predicate: (record: TrackedContactRecord) => boolean): Promise<number> {
  assertCurrentDataOperation();
  await ensureDir();
  const wasCached = memoryCache !== null;
  let records: TrackedContactRecord[];
  if (memoryCache) records = memoryCache;
  else {
    const raw = await fs.readFile(DB_FILE, 'utf-8').catch((error: NodeJS.ErrnoException) => error.code === 'ENOENT' ? '[]' : Promise.reject(error));
    const parsed: unknown = JSON.parse(raw);
    records = Array.isArray(parsed) ? parsed as TrackedContactRecord[] : [];
  }
  const retained = records.filter((record) => !predicate(record));
  const removed = records.length - retained.length;
  if (!removed) return 0;
  assertCurrentDataOperation();
  await fs.writeFile(DB_FILE, JSON.stringify(retained, null, 2), 'utf-8');
  if (wasCached) memoryCache = retained;
  return removed;
}

export function clearTrackingMemoryForReset() { memoryCache = []; }
