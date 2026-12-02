// Adjudicate the supplied ledger and resolve its references against the frozen bundle.
// Resolution is necessary, not sufficient: the separate domain reviewer compares values.
const text = v => typeof v === 'string' && v.trim().length > 0;
const kinds = ['gap', 'inspection', 'measurement', 'simulation', 'human-session'];
function resolve(receipts, ref) {
  if (!text(ref) || !ref.startsWith('/')) return undefined;
  return ref.slice(1).split('/').reduce((parent, key) =>
    parent != null && Object.hasOwn(parent, key) ? parent[key] : undefined, receipts);
}

export function auditReview(findings, {requiredIds = [], receipts, exemptions = {}} = {}) {
  const errors = [], ids = new Set();
  if (!Array.isArray(findings) || !findings.length) return {status: 'FAIL', errors: ['No findings to review']};
  for (const row of findings) {
    const {id, severity, status, grade, claim, evidence, waiver, observation} = row ?? {};
    const reject = why => errors.push(`${id || '(no id)'}: ${why}`);
    if (!text(id) || ids.has(id)) reject('missing or duplicate finding ID');
    ids.add(id);
    if (!text(observation)) reject('state the observed result or missing observation');
    if (!['blocking','advisory'].includes(severity) || !['FAIL','PENDING','PASS','WAIVED'].includes(status)) reject('unknown severity or disposition');
    if (severity === 'blocking' && status === 'PASS') reject('a blocking finding cannot pass');
    if (status === 'WAIVED') {
      const permit = Object.hasOwn(exemptions, id) && exemptions[id];
      if (!permit || permit.scope !== waiver?.scope || permit.authority !== waiver?.authority || permit.claim !== claim ||
        ![waiver?.scope, waiver?.authority, waiver?.owner, waiver?.reason, waiver?.impact, waiver?.reopen].every(text))
        reject('exemption needs independent authority for this finding, claim and scope, owner, reason, impact and trigger');
    } else if (waiver != null) reject('waiver must remain visible as WAIVED');
    if (!['metric','inspection','hypothesis','human'].includes(claim) || !['E0','E1','E2','E3','E4'].includes(grade)) reject('unknown claim or grade');
    if (!Array.isArray(evidence) || !evidence.length) { reject('attach a receipt or explicitly bind the gap'); continue; }
    if (evidence.some(e => !kinds.includes(e?.kind) || resolve(receipts, e.ref) === undefined)) { reject('unknown evidence kind or unresolved receipt path'); continue; }
    const has = kind => evidence.some(e => e.kind === kind);
    if (has('simulation') && claim !== 'hypothesis') reject('a simulation must be labeled hypothesis');
    if (grade === 'E0' && (!has('gap') || status === 'PASS')) reject('an assertion or missing session cannot pass');
    if (grade === 'E1' && !has('inspection')) reject('E1 requires an inspection reference');
    if (grade === 'E2' && !(claim === 'hypothesis' ? has('simulation') : has('measurement'))) reject('E2 requires a machine-checkable receipt for this claim');
    if (claim === 'metric' && status === 'PASS' && (grade !== 'E2' || !has('measurement'))) reject('a metric pass requires a machine measurement');
    if (claim === 'human' && (status === 'PASS' || status === 'FAIL') && !['E3','E4'].includes(grade)) reject('a human outcome needs real-session evidence');
    if (['E3','E4'].includes(grade)) {
      const sessions = evidence.filter(e => e.kind === 'human-session').map(e => resolve(receipts, e.ref));
      if (claim !== 'human' || !sessions.length || sessions.some(s => ![s?.participant, s?.session, s?.build, s?.task, s?.conditions, s?.outcome].every(text) || s.finding !== id || s.disposition !== status))
        reject('bind a real session to this finding and outcome: participant, build, task, conditions and observation');
      if (grade === 'E4' && (new Set(sessions.map(s => s?.session)).size < 2 || new Set(sessions.map(s => s?.build)).size !== 1 || new Set(sessions.map(s => s?.task)).size !== 1))
        reject('E4 needs separate corroborating records for the same build, task and finding');
    }
  }
  for (const id of requiredIds) if (!ids.has(id)) errors.push(`Missing required review: ${id}`);
  const worst = ['FAIL','PENDING','WAIVED','PASS'].find(s => findings.some(f => f?.status === s));
  return {status: errors.length ? 'FAIL' : worst, errors};
}
