const handlers = new Map();
const taps = new Set();

export function on(name, fn) {
  if (!handlers.has(name)) handlers.set(name, new Set());
  handlers.get(name).add(fn);
  return () => handlers.get(name).delete(fn);
}

export function tap(fn) {
  taps.add(fn);
  return () => taps.delete(fn);
}

export function emit(name, payload = {}) {
  for (const fn of taps) fn(name, payload);
  const set = handlers.get(name);
  if (set) for (const fn of [...set]) fn(payload);
}
