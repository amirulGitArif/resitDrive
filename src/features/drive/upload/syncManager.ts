/**
 * Foreground upload queue. One receipt at a time.
 *
 * Triggers: app start, app returns to foreground, network comes back, Google account
 * (re)connects, a receipt is saved, "Sync now"/"Retry" buttons, and a backoff timer.
 * Background execution is NOT assumed (iOS/Android may suspend the app): anything
 * interrupted simply resumes on the next trigger.
 *
 * Failure handling:
 *  - offline                  -> back to the queue, no retry used, waits for the network
 *  - auth / permission        -> queue PAUSES and asks the user to reconnect (nothing lost)
 *  - network(online)/server/rate limit -> exponential backoff, up to MAX_AUTO_RETRIES
 *  - quota full, missing file, integrity, rejected -> 'failed' (manual retry)
 */
import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { withTransaction } from '../../../database/client';
import { ReceiptRepository, UploadQueueRepository } from '../../../database/repositories';
import { useAuthStore } from '../../../store/authStore';
import { useSyncStore } from '../../../store/syncStore';
import type { Receipt, UploadQueueItem } from '../../../types';
import { nowISO } from '../../../utils/date';
import { uploadReceiptToDrive } from './driveUploader';
import { failureCodeOf } from './uploadErrors';

const MAX_AUTO_RETRIES = 5;
const BACKOFF_MS = [30_000, 120_000, 600_000, 1_800_000, 3_600_000];
const RATE_LIMIT_MIN_MS = 60_000;
const MAX_ITEMS_PER_RUN = 500;

let started = false;
let running = false;
let rerun = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const cleanups: (() => void)[] = [];

const sync = () => useSyncStore.getState();

function canSync(): boolean {
  return useAuthStore.getState().status === 'signedIn' && sync().isOnline;
}

async function isReallyOnline(): Promise<boolean> {
  try {
    const s = await NetInfo.fetch();
    return s.isConnected !== false && s.isInternetReachable !== false;
  } catch {
    return true;
  }
}

function makeProgressReporter() {
  let lastValue = -1;
  let lastTime = 0;
  return (p: number) => {
    const now = Date.now();
    if (p >= 1 || p - lastValue >= 0.02 || now - lastTime >= 300) {
      lastValue = p;
      lastTime = now;
      sync().setProgress(p);
    }
  };
}

async function setReceiptStatus(receiptId: string, status: 'pending' | 'uploading' | 'failed') {
  await ReceiptRepository.updateUploadStatus(receiptId, status);
}

async function handleFailure(item: UploadQueueItem, receipt: Receipt, e: unknown): Promise<void> {
  const code = failureCodeOf(e);
  if (__DEV__) {
    console.warn('[sync] upload failed:', code); // code only: never URLs, tokens or paths
  }

  // Sign-in problem: pause everything, keep the job intact.
  if (code === 'auth' || code === 'permission') {
    await UploadQueueRepository.revertToPending(item.id, code);
    await setReceiptStatus(receipt.id, 'pending');
    useAuthStore.getState().markReauthRequired();
    return;
  }

  // Genuinely offline: wait for the network without using up a retry.
  if (code === 'network' && !(await isReallyOnline())) {
    sync().setOnline(false);
    await UploadQueueRepository.revertToPending(item.id, 'network');
    await setReceiptStatus(receipt.id, 'pending');
    return;
  }

  // Transient: retry later with exponential backoff.
  if (code === 'network' || code === 'server' || code === 'rate_limit') {
    if (item.retryCount + 1 >= MAX_AUTO_RETRIES) {
      await UploadQueueRepository.markFailed(item.id, code);
      await setReceiptStatus(receipt.id, 'failed');
      return;
    }
    let delay = BACKOFF_MS[Math.min(item.retryCount, BACKOFF_MS.length - 1)];
    if (code === 'rate_limit') {
      delay = Math.max(delay, RATE_LIMIT_MIN_MS);
    }
    await UploadQueueRepository.scheduleRetry(
      item.id,
      new Date(Date.now() + delay).toISOString(),
      code,
    );
    await setReceiptStatus(receipt.id, 'pending');
    return;
  }

  // Needs the user (storage full, missing file, integrity, rejected, unknown...).
  await UploadQueueRepository.markFailed(item.id, code);
  await setReceiptStatus(receipt.id, 'failed');
}

async function processItem(item: UploadQueueItem): Promise<void> {
  const receipt = await ReceiptRepository.getById(item.receiptId);
  if (!receipt) {
    await UploadQueueRepository.remove(item.id); // receipt was deleted locally
    return;
  }
  if (receipt.driveFileId && receipt.uploadStatus === 'completed') {
    await UploadQueueRepository.markCompleted(item.id);
    return;
  }

  await UploadQueueRepository.markUploading(item.id);
  await setReceiptStatus(receipt.id, 'uploading');
  sync().begin(receipt.id);
  sync().bump();

  try {
    const result = await uploadReceiptToDrive({
      receipt,
      queueItem: item,
      onProgress: makeProgressReporter(),
    });
    await withTransaction(async () => {
      await ReceiptRepository.markUploaded(receipt.id, result);
      await UploadQueueRepository.markCompleted(item.id);
    });
  } catch (e) {
    await handleFailure(item, receipt, e);
  } finally {
    sync().end();
    sync().bump();
  }
}

async function processQueue(): Promise<void> {
  for (let i = 0; i < MAX_ITEMS_PER_RUN; i++) {
    if (!canSync()) {
      return;
    }
    const item = await UploadQueueRepository.getNextRunnable(nowISO());
    if (!item) {
      return;
    }
    await processItem(item);
  }
}

async function scheduleNext(): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  try {
    const next = await UploadQueueRepository.earliestNextAttempt(nowISO());
    if (!next) {
      return;
    }
    const wait = Math.min(Math.max(new Date(next).getTime() - Date.now(), 1000), 3_600_000) + 250;
    timer = setTimeout(() => {
      timer = null;
      kick();
    }, wait);
  } catch {
    // scheduling is best effort
  }
}

async function run(): Promise<void> {
  running = true;
  try {
    do {
      rerun = false;
      await processQueue();
    } while (rerun);
  } catch (e) {
    if (__DEV__) {
      console.warn('[sync] run error:', failureCodeOf(e));
    }
  } finally {
    running = false;
    sync().bump();
    await scheduleNext();
  }
}

/** Ask the queue to look for work. Cheap and safe to call from anywhere. */
export function kick(): void {
  if (!started) {
    return;
  }
  if (running) {
    rerun = true;
    return;
  }
  run();
}

export async function start(): Promise<void> {
  if (started) {
    return;
  }
  started = true;

  try {
    await UploadQueueRepository.resetStuckUploading();
    await ReceiptRepository.resetUploadingToPending();
  } catch {
    // non-fatal
  }

  const applyNetState = (s: { isConnected: boolean | null; isInternetReachable: boolean | null }) => {
    const online = s.isConnected !== false && s.isInternetReachable !== false;
    const wasOnline = sync().isOnline;
    sync().setOnline(online);
    if (online && !wasOnline) {
      kick();
    }
  };
  cleanups.push(NetInfo.addEventListener(applyNetState));
  NetInfo.fetch().then(applyNetState).catch(() => undefined);

  const appStateSub = AppState.addEventListener('change', state => {
    if (state === 'active') {
      NetInfo.fetch().then(applyNetState).catch(() => undefined);
      kick();
    }
  });
  cleanups.push(() => appStateSub.remove());

  cleanups.push(
    useAuthStore.subscribe((state, prev) => {
      if (state.status === 'signedIn' && prev.status !== 'signedIn') {
        kick();
      }
    }),
  );

  kick();
}

export function stop(): void {
  cleanups.splice(0).forEach(fn => fn());
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  started = false;
}

/** "Sync now": ignore backoff delays and try everything that is waiting. */
export async function syncNow(): Promise<void> {
  await UploadQueueRepository.clearBackoff();
  sync().bump();
  kick();
}

/** Manual retry of every failed upload. Returns how many were re-queued. */
export async function retryAllFailed(): Promise<number> {
  const receiptIds = await UploadQueueRepository.resetAllFailed();
  for (const id of receiptIds) {
    await ReceiptRepository.updateUploadStatus(id, 'pending');
  }
  sync().bump();
  kick();
  return receiptIds.length;
}

export const syncManager = { start, stop, kick, syncNow, retryAllFailed };
