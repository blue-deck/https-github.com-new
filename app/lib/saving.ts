// What this page is sending right now. Opening a page anew would break it off,
// so the service worker asks before it does that (see public/sw.js).
let running = 0;

export async function whileSaving<T>(work: PromiseLike<T>): Promise<T> {
  running += 1;
  try {
    return await work;
  } finally {
    running -= 1;
  }
}

export function isSaving() {
  return running > 0;
}
