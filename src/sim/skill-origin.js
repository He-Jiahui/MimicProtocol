// Store the immutable cause on the delivery object. A copy has the same cause
// (including the cast ID); its delivery weight travels separately from origin.
export function skillOrigin(raid, slot, behavior) {
  return Object.freeze({slot, behavior, castId: ++raid.castSerial, kind:'skill', pair:null});
}
export function delivery(raid) { return {origin:raid.origin ?? null, copy:!!(raid.originCopy || raid.copying)}; }
export function withDelivery(raid, carrier, fn, ...args) {
  const previous=raid.origin, copy=raid.originCopy;
  raid.origin=carrier?.origin ?? null; raid.originCopy=!!carrier?.copy;
  try { return fn(...args); } finally { raid.origin=previous; raid.originCopy=copy; }
}
export function bindDelivery(raid, carrier, fn) {
  return fn && ((...args) => withDelivery(raid,carrier,fn,...args));
}
