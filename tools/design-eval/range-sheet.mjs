import { createHash } from 'node:crypto';

const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
export function sealRangeSheet(data) {
  return { sheetId: `range-v2:${digest(data)}`, ...data };
}

// X-EVAL-1 predates self-identifying sheets. Only its two exact recorded inputs
// are eligible for historical projection, not any unsealed object of similar shape.
const archived = new Set([
  '5ba8255e0fe416c516541dc92c27ddd7815f69782ec207589841ca4cc8eea0bd',
  '92527b6b7db812e298cca101f59db2acfa604f9e1b0e94f0a525644cff8becdf',
]);
export function verifiedSheetId(sheet) {
  const { sheetId, ...data } = sheet ?? {};
  const hash = digest(data);
  if (!sheetId && archived.has(hash)) return `range-v1:${hash}`;
  if (sheetId !== `range-v2:${hash}` || !/^[a-f0-9]{64}$/.test(data.sourceDigest))
    throw new Error('Layer 2 requires the sealed Layer 1 sheet; regenerate changed or unidentified observations.');
  return sheetId;
}
