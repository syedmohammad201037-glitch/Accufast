import {
  collection as realCollection,
  doc as realDoc,
  query as realQuery,
  where as realWhere,
  orderBy as realOrderBy,
  limit as realLimit,
  getDoc as realGetDoc,
  getDocs as realGetDocs,
  setDoc as realSetDoc,
  addDoc as realAddDoc,
  updateDoc as realUpdateDoc,
  deleteDoc as realDeleteDoc,
  onSnapshot as realOnSnapshot,
  writeBatch as realWriteBatch,
  serverTimestamp as realServerTimestamp,
  runTransaction as realRunTransaction,
  increment as realIncrement,
  arrayUnion as realArrayUnion,
  arrayRemove as realArrayRemove,
  deleteField as realDeleteField,
} from '@firebase/firestore';

import { generateSecureId } from './utils';

export * from '@firebase/firestore';

function isGuest(): boolean {
  return localStorage.getItem('is_guest') === 'true';
}

class MockTimestamp {
  seconds: number;
  nanoseconds: number;

  constructor(seconds: number, nanoseconds: number) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }

  toDate() {
    return new Date(this.seconds * 1000 + Math.floor(this.nanoseconds / 1000000));
  }

  toString() {
    return this.toDate().toISOString();
  }

  isEqual(other: any) {
    return other && other.seconds === this.seconds && other.nanoseconds === this.nanoseconds;
  }
}

class MockDocRef {
  id: string;
  path: string;

  constructor(id: string, path: string) {
    this.id = id;
    this.path = path;
  }
}

class MockCollectionRef {
  path: string;

  constructor(path: string) {
    this.path = path;
  }
}

class MockQuery {
  collectionRef: MockCollectionRef;
  constraints: any[];

  constructor(collectionRef: MockCollectionRef, constraints: any[]) {
    this.collectionRef = collectionRef;
    this.constraints = constraints;
  }
}

class MockDocumentSnapshot {
  id: string;
  ref: MockDocRef;
  _data: any;
  _exists: boolean;

  constructor(id: string, ref: MockDocRef, data: any, exists: boolean = true) {
    this.id = id;
    this.ref = ref;
    this._data = deserializeGuestData(data);
    this._exists = exists;
  }

  exists() {
    return this._exists;
  }

  data() {
    return this._data;
  }

  get(field: string) {
    return field.split('.').reduce((acc: any, k) => (acc == null ? undefined : acc[k]), this._data);
  }
}

class MockQuerySnapshot {
  docs: MockDocumentSnapshot[];

  constructor(docs: MockDocumentSnapshot[]) {
    this.docs = docs;
  }

  forEach(callback: (doc: MockDocumentSnapshot) => void) {
    this.docs.forEach(callback);
  }

  // Parity with the real QuerySnapshot API (code relies on snap.empty / snap.size)
  get empty() {
    return this.docs.length === 0;
  }

  get size() {
    return this.docs.length;
  }

  docChanges() {
    return this.docs.map((d, i) => ({ type: 'added' as const, doc: d, oldIndex: -1, newIndex: i }));
  }
}


// ---------------------------------------------------------------------------
// Guest-mode field operations (increment / arrayUnion / arrayRemove / deleteField)
// The real SDK sentinels cannot be evaluated locally, so guest mode uses its own.
// ---------------------------------------------------------------------------
class GuestFieldOp {
  kind: 'increment' | 'arrayUnion' | 'arrayRemove' | 'deleteField';
  arg: any;
  constructor(kind: GuestFieldOp['kind'], arg?: any) {
    this.kind = kind;
    this.arg = arg;
  }
}

const DELETE_MARK = Symbol('guest-delete');

export function increment(n: number) {
  return isGuest() ? new GuestFieldOp('increment', n) : realIncrement(n);
}
export function arrayUnion(...elements: any[]) {
  return isGuest() ? new GuestFieldOp('arrayUnion', elements) : realArrayUnion(...elements);
}
export function arrayRemove(...elements: any[]) {
  return isGuest() ? new GuestFieldOp('arrayRemove', elements) : realArrayRemove(...elements);
}
export function deleteField() {
  return isGuest() ? new GuestFieldOp('deleteField') : realDeleteField();
}

function isPlainObject(v: any): boolean {
  return !!v && typeof v === 'object' && !Array.isArray(v) &&
    !(v instanceof Date) && !(v instanceof MockTimestamp) && !(v instanceof GuestFieldOp) &&
    Object.getPrototypeOf(v) === Object.prototype;
}

function deepEqual(a: any, b: any): boolean {
  return JSON.stringify(serializeGuestData(a)) === JSON.stringify(serializeGuestData(b));
}

function computeOp(op: GuestFieldOp, current: any): any {
  switch (op.kind) {
    case 'increment':
      return (typeof current === 'number' && isFinite(current) ? current : 0) + Number(op.arg);
    case 'arrayUnion': {
      const arr = Array.isArray(current) ? [...current] : [];
      for (const v of op.arg) if (!arr.some(x => deepEqual(x, v))) arr.push(v);
      return arr;
    }
    case 'arrayRemove': {
      const arr = Array.isArray(current) ? current : [];
      return arr.filter(x => !op.arg.some((v: any) => deepEqual(x, v)));
    }
    case 'deleteField':
      return DELETE_MARK;
  }
}

function resolveValue(val: any, current: any): any {
  if (val instanceof GuestFieldOp) return computeOp(val, current);
  if (isPlainObject(val)) {
    const out: any = {};
    for (const k of Object.keys(val)) {
      const r = resolveValue(val[k], current ? current[k] : undefined);
      if (r !== DELETE_MARK) out[k] = r;
    }
    return out;
  }
  if (Array.isArray(val)) return val.map(v => resolveValue(v, undefined));
  return val;
}

// Merge for updateDoc(): supports dotted field paths and field ops.
function mergeUpdate(existing: any, data: any): any {
  const result: any = { ...existing };
  for (const key of Object.keys(data)) {
    if (key.includes('.')) {
      const parts = key.split('.');
      let cur = result;
      for (let i = 0; i < parts.length - 1; i++) {
        cur[parts[i]] = isPlainObject(cur[parts[i]]) ? { ...cur[parts[i]] } : {};
        cur = cur[parts[i]];
      }
      const last = parts[parts.length - 1];
      const r = resolveValue(data[key], cur[last]);
      if (r === DELETE_MARK) delete cur[last]; else cur[last] = r;
    } else {
      const r = resolveValue(data[key], result[key]);
      if (r === DELETE_MARK) delete result[key]; else result[key] = r;
    }
  }
  return result;
}

function toComparable(v: any): any {
  if (v instanceof MockTimestamp) return v.seconds * 1000 + Math.floor(v.nanoseconds / 1e6);
  if (v instanceof Date) return v.getTime();
  if (v && typeof v === 'object' && typeof v.toDate === 'function') return v.toDate().getTime();
  if (v && typeof v === 'object' && 'seconds' in v && 'nanoseconds' in v) {
    return v.seconds * 1000 + Math.floor(v.nanoseconds / 1e6);
  }
  return v;
}

function valuesEqual(a: any, b: any): boolean {
  const ca = toComparable(a);
  const cb = toComparable(b);
  if (ca && cb && typeof ca === 'object' && typeof cb === 'object') return deepEqual(ca, cb);
  return ca === cb;
}

// ---------------------------------------------------------------------------
// Guest-mode atomic write journal: all-or-nothing for batches and transactions.
// ---------------------------------------------------------------------------
let activeJournal: { before: Map<string, string | null>; paths: Set<string> } | null = null;

function runAtomic<T>(fn: () => T): T {
  if (activeJournal) return fn();
  const journal = { before: new Map<string, string | null>(), paths: new Set<string>() };
  activeJournal = journal;
  try {
    const result = fn();
    activeJournal = null;
    journal.paths.forEach(p => notifyPathChanged(p));
    return result;
  } catch (e) {
    activeJournal = null;
    journal.before.forEach((raw, key) => {
      if (raw === null) localStorage.removeItem(key); else localStorage.setItem(key, raw);
    });
    throw e;
  }
}

function pathToKey(path: string): string {
  return 'guest_db_' + path.replace(/\/+/g, '_');
}

function parseDocPath(path: string) {
  const segments = path.split('/');
  const docId = segments[segments.length - 1];
  const collectionPath = segments.slice(0, segments.length - 1).join('/');
  return { collectionPath, docId };
}

function serializeGuestData(val: any): any {
  if (val === null || val === undefined) return val;
  if (val instanceof Date) {
    return { _type: 'timestamp', seconds: Math.floor(val.getTime() / 1000), nanoseconds: (val.getTime() % 1000) * 1000000 };
  }
  if (val instanceof MockTimestamp) {
    return { _type: 'timestamp', seconds: val.seconds, nanoseconds: val.nanoseconds };
  }
  if (typeof val === 'object') {
    if ('seconds' in val && 'nanoseconds' in val) {
      return { _type: 'timestamp', seconds: val.seconds, nanoseconds: val.nanoseconds };
    }
    if (Array.isArray(val)) {
      return val.map(serializeGuestData);
    }
    const result: any = {};
    for (const k of Object.keys(val)) {
      result[k] = serializeGuestData(val[k]);
    }
    return result;
  }
  return val;
}

function deserializeGuestData(val: any): any {
  if (val === null || val === undefined) return val;
  if (typeof val === 'object') {
    if (val._type === 'timestamp') {
      return new MockTimestamp(val.seconds, val.nanoseconds);
    }
    if ('seconds' in val && 'nanoseconds' in val && !('_type' in val)) {
      return new MockTimestamp(val.seconds, val.nanoseconds);
    }
    if (Array.isArray(val)) {
      return val.map(deserializeGuestData);
    }
    const result: any = {};
    for (const k of Object.keys(val)) {
      result[k] = deserializeGuestData(val[k]);
    }
    return result;
  }
  return val;
}

function getCollectionItems(collectionPath: string): any[] {
  const key = pathToKey(collectionPath);
  const dataStr = localStorage.getItem(key);
  if (!dataStr) {
    return [];
  }
  try {
    const rawList = JSON.parse(dataStr);
    return Array.isArray(rawList) ? rawList.map(deserializeGuestData) : [];
  } catch (e) {
    console.error("Failed to parse localstorage data for key:", key, e);
    return [];
  }
}

function saveCollectionItems(collectionPath: string, items: any[]) {
  const key = pathToKey(collectionPath);
  if (activeJournal && !activeJournal.before.has(key)) {
    activeJournal.before.set(key, localStorage.getItem(key));
  }
  const serialized = items.map(serializeGuestData);
  localStorage.setItem(key, JSON.stringify(serialized));
}

function getCollectionItemsFiltered(path: string, constraints: any[] = []): any[] {
  let items = getCollectionItems(path);
  for (const c of constraints) {
    if (!c) continue;
    if (c.type === 'where') {
      const { field, op, val } = c;
      items = items.filter(item => {
        const itemVal = item[field];
        const a = toComparable(itemVal);
        const b = toComparable(val);
        if (op === '==' || op === '===') return valuesEqual(itemVal, val);
        if (op === '!=' || op === '!==') return itemVal !== undefined && !valuesEqual(itemVal, val);
        if (op === '>') return itemVal != null && a > b;
        if (op === '>=') return itemVal != null && a >= b;
        if (op === '<') return itemVal != null && a < b;
        if (op === '<=') return itemVal != null && a <= b;
        if (op === 'array-contains') return Array.isArray(itemVal) && itemVal.some((x: any) => valuesEqual(x, val));
        if (op === 'array-contains-any') return Array.isArray(itemVal) && Array.isArray(val) && itemVal.some((x: any) => val.some((v: any) => valuesEqual(x, v)));
        if (op === 'in') return Array.isArray(val) && val.some((v: any) => valuesEqual(itemVal, v));
        if (op === 'not-in') return itemVal !== undefined && Array.isArray(val) && !val.some((v: any) => valuesEqual(itemVal, v));
        console.warn('Guest mode: unsupported where operator', op);
        return false;
      });
    } else if (c.type === 'orderBy') {
      const { field, direction } = c;
      items = [...items].sort((a, b) => {
        let valA = a[field];
        let valB = b[field];

        if (valA && typeof valA === 'object' && 'toDate' in valA) valA = valA.toDate();
        if (valB && typeof valB === 'object' && 'toDate' in valB) valB = valB.toDate();
        if (valA && typeof valA === 'object' && 'seconds' in valA) valA = valA.seconds;
        if (valB && typeof valB === 'object' && 'seconds' in valB) valB = valB.seconds;

        if (valA === undefined || valA === null) return 1;
        if (valB === undefined || valB === null) return -1;

        if (valA < valB) return direction === 'asc' ? -1 : 1;
        if (valA > valB) return direction === 'asc' ? 1 : -1;
        return 0;
      });
    } else if (c.type === 'limit') {
      items = items.slice(0, c.num);
    }
  }
  return items;
}

type Listener = {
  path: string;
  isDoc: boolean;
  callback: (snapshot: any) => void;
  ref: any;
};
const listeners = new Set<Listener>();

function triggerListener(listener: Listener) {
  try {
    if (listener.isDoc) {
      const { collectionPath, docId } = parseDocPath(listener.path);
      const items = getCollectionItems(collectionPath);
      const item = items.find(x => x.id === docId);
      const snap = new MockDocumentSnapshot(docId, new MockDocRef(docId, listener.path), item, !!item);
      listener.callback(snap);
    } else {
      let path = '';
      let constraints: any[] = [];
      if (listener.ref instanceof MockQuery) {
        path = listener.ref.collectionRef.path;
        constraints = listener.ref.constraints;
      } else {
        path = listener.ref.path;
      }
      const items = getCollectionItemsFiltered(path, constraints);
      const docSnaps = items.map(item => new MockDocumentSnapshot(item.id, new MockDocRef(item.id, path + '/' + item.id), item));
      const snap = new MockQuerySnapshot(docSnaps);
      listener.callback(snap);
    }
  } catch (err) {
    console.error("Error triggering guest listener:", err);
  }
}

function notifyPathChanged(path: string) {
  if (activeJournal) {
    activeJournal.paths.add(path);
    return;
  }
  for (const listener of listeners) {
    if (listener.path === path) {
      triggerListener(listener);
    } else if (!listener.isDoc && path.startsWith(listener.path + '/')) {
      triggerListener(listener);
    } else if (listener.isDoc && listener.path.startsWith(path + '/')) {
      triggerListener(listener);
    }
  }
}

// Intercepted exports

export function collection(dbInstance: any, path: string, ...more: any[]) {
  if (isGuest()) {
    const fullPath = [path, ...more].filter(Boolean).join('/');
    return new MockCollectionRef(fullPath);
  }
  return realCollection(dbInstance, path, ...more);
}

export function doc(...args: any[]) {
  if (isGuest()) {
    // doc(collectionRef) with no further segments => auto-generated ID (like the real SDK).
    if (args.length === 1 && args[0] instanceof MockCollectionRef) {
      const id = 'guest_doc_' + generateSecureId(16);
      return new MockDocRef(id, args[0].path + '/' + id);
    }
    let pathParts: string[] = [];
    let startIdx = 0;
    if (args[0] && typeof args[0] === 'object' && ('path' in args[0])) {
      pathParts.push(args[0].path);
      startIdx = 1;
    } else {
      startIdx = 1; // skip db instance
    }
    for (let i = startIdx; i < args.length; i++) {
      if (args[i]) {
        pathParts.push(args[i]);
      }
    }
    const fullPath = pathParts.join('/').replace(/\/+/g, '/');
    const segments = fullPath.split('/');
    const id = segments[segments.length - 1];
    return new MockDocRef(id, fullPath);
  }
  return realDoc(args[0], ...args.slice(1));
}

export function query(collectionRef: any, ...constraints: any[]) {
  if (isGuest()) {
    if (collectionRef instanceof MockQuery) {
      return new MockQuery(collectionRef.collectionRef, [...collectionRef.constraints, ...constraints]);
    }
    return new MockQuery(collectionRef, constraints);
  }
  return realQuery(collectionRef, ...constraints);
}

export function where(field: string, op: any, val: any) {
  if (isGuest()) {
    return { type: 'where', field, op, val };
  }
  return realWhere(field, op as any, val);
}

export function orderBy(field: string, direction: 'asc' | 'desc' = 'asc') {
  if (isGuest()) {
    return { type: 'orderBy', field, direction };
  }
  return realOrderBy(field, direction);
}

export function limit(num: number) {
  if (isGuest()) {
    return { type: 'limit', num };
  }
  return realLimit(num);
}

export async function getDoc(docRef: any) {
  if (isGuest()) {
    const { collectionPath, docId } = parseDocPath(docRef.path);
    const items = getCollectionItems(collectionPath);
    const item = items.find(x => x.id === docId);
    return new MockDocumentSnapshot(docId, docRef, item, !!item);
  }
  return realGetDoc(docRef);
}

export async function getDocs(ref: any) {
  if (isGuest()) {
    let path = '';
    let constraints: any[] = [];
    if (ref instanceof MockQuery) {
      path = ref.collectionRef.path;
      constraints = ref.constraints;
    } else {
      path = ref.path;
    }
    const items = getCollectionItemsFiltered(path, constraints);
    const docSnaps = items.map(item => new MockDocumentSnapshot(item.id, new MockDocRef(item.id, path + '/' + item.id), item));
    return new MockQuerySnapshot(docSnaps);
  }
  return realGetDocs(ref);
}

function guestApplySet(docRef: any, data: any, options?: any) {
  const { collectionPath, docId } = parseDocPath(docRef.path);
  const items = getCollectionItems(collectionPath);
  const idx = items.findIndex(x => x.id === docId);
  const existing = idx >= 0 ? items[idx] : undefined;
  const resolved = resolveValue(data, existing);
  const finalData = { ...resolved, id: docId };
  if (idx >= 0) {
    items[idx] = options?.merge ? { ...existing, ...finalData } : finalData;
  } else {
    items.push(finalData);
  }
  saveCollectionItems(collectionPath, items);
  notifyPathChanged(docRef.path);
}

function guestApplyUpdate(docRef: any, data: any) {
  const { collectionPath, docId } = parseDocPath(docRef.path);
  const items = getCollectionItems(collectionPath);
  const idx = items.findIndex(x => x.id === docId);
  if (idx < 0) throw new Error(`Document not found: ${docRef.path}`);
  items[idx] = { ...mergeUpdate(items[idx], data), id: docId };
  saveCollectionItems(collectionPath, items);
  notifyPathChanged(docRef.path);
}

function guestApplyDelete(docRef: any) {
  const { collectionPath, docId } = parseDocPath(docRef.path);
  const items = getCollectionItems(collectionPath);
  saveCollectionItems(collectionPath, items.filter(x => x.id !== docId));
  notifyPathChanged(docRef.path);
}

export async function setDoc(docRef: any, data: any, options?: any) {
  if (isGuest()) {
    runAtomic(() => guestApplySet(docRef, data, options));
    return;
  }
  return realSetDoc(docRef, data, options);
}

export async function addDoc(collectionRef: any, data: any) {
  if (isGuest()) {
    const id = 'guest_doc_' + generateSecureId(16);
    const docPath = collectionRef.path + '/' + id;
    const items = getCollectionItems(collectionRef.path);
    const finalData = { ...resolveValue(data, undefined), id };
    items.push(finalData);
    saveCollectionItems(collectionRef.path, items);
    notifyPathChanged(docPath);
    return new MockDocRef(id, docPath);
  }
  return realAddDoc(collectionRef, data);
}

export async function updateDoc(docRef: any, data: any) {
  if (isGuest()) {
    runAtomic(() => guestApplyUpdate(docRef, data));
    return;
  }
  return realUpdateDoc(docRef, data);
}

export async function deleteDoc(docRef: any) {
  if (isGuest()) {
    runAtomic(() => guestApplyDelete(docRef));
    return;
  }
  return realDeleteDoc(docRef);
}

export function onSnapshot(ref: any, callback: any, onError?: any) {
  if (isGuest()) {
    const isDoc = ref instanceof MockDocRef;
    const path = isDoc ? ref.path : (ref instanceof MockQuery ? ref.collectionRef.path : ref.path);
    const listener = { path, isDoc, callback, ref };
    listeners.add(listener);

    setTimeout(() => {
      if (listeners.has(listener)) {
        triggerListener(listener);
      }
    }, 0);

    return () => {
      listeners.delete(listener);
    };
  }
  return realOnSnapshot(ref, callback, onError);
}

class MockWriteBatch {
  operations: Array<() => void> = [];

  set(docRef: MockDocRef, data: any, options?: any) {
    this.operations.push(() => guestApplySet(docRef, data, options));
    return this;
  }

  update(docRef: MockDocRef, data: any) {
    this.operations.push(() => guestApplyUpdate(docRef, data));
    return this;
  }

  delete(docRef: MockDocRef) {
    this.operations.push(() => guestApplyDelete(docRef));
    return this;
  }

  // All-or-nothing: if any operation throws, every change is rolled back.
  async commit() {
    const ops = this.operations;
    this.operations = [];
    runAtomic(() => ops.forEach(op => op()));
  }
}

export function writeBatch(dbInstance: any) {
  if (isGuest()) {
    return new MockWriteBatch();
  }
  return realWriteBatch(dbInstance);
}

export function serverTimestamp() {
  if (isGuest()) {
    return new MockTimestamp(Math.floor(Date.now() / 1000), 0);
  }
  return realServerTimestamp();
}

export async function runTransaction(dbInstance: any, updateFunction: any) {
  if (isGuest()) {
    // Writes are staged and applied atomically only if updateFunction succeeds.
    const staged: Array<() => void> = [];
    const transaction = {
      get: async (docRef: any) => getDoc(docRef),
      set: (docRef: any, data: any, options?: any) => {
        staged.push(() => guestApplySet(docRef, data, options));
        return transaction;
      },
      update: (docRef: any, data: any) => {
        staged.push(() => guestApplyUpdate(docRef, data));
        return transaction;
      },
      delete: (docRef: any) => {
        staged.push(() => guestApplyDelete(docRef));
        return transaction;
      }
    };
    const result = await updateFunction(transaction);
    runAtomic(() => staged.forEach(op => op()));
    return result;
  }
  return realRunTransaction(dbInstance, updateFunction);
}
