// Review accepts evidence about a claim, not a vote for the proposed change. It checks
// the structure of a receipt; the reviewer must still open it and verify what it proves.
const text = value => typeof value === 'string' && value.trim().length > 0;
const kinds = ['gap', 'inspection', 'measurement', 'simulation', 'human-session'];
const claims = ['metric', 'inspection', 'hypothesis', 'human'];

export function auditReview(findings, requiredIds = []) {
  const errors = [], ids = new Set();
  if (!Array.isArray(findings) || !findings.length) return { status: 'BLOCKED', errors: ['No findings to review'] };
  for (const row of findings) {
    const { id, severity, status, grade, claim, evidence, waiver, observation } = row ?? {};
    const reject = why => errors.push(`${id || '(no id)'}: ${why}`);
    if (!text(id) || ids.has(id)) reject('missing or duplicate finding ID');
    ids.add(id);
    if (!text(observation)) reject('state the observed result or missing observation');
    if (!['blocking', 'advisory'].includes(severity) || !['BLOCKED', 'PASS', 'WAIVED'].includes(status)) reject('unknown severity or disposition');
    if (severity === 'blocking' && status === 'PASS') reject('a blocking finding cannot pass; retest the fixed condition as a new observation');
    if (status === 'WAIVED' && ![waiver?.reason, waiver?.impact, waiver?.reopen].every(text)) reject('waiver needs a reason, remaining impact and reopen condition');
    if (status !== 'WAIVED' && waiver != null) reject('waiver must remain visible as WAIVED');
    if (!claims.includes(claim) || !['E0','E1','E2','E3','E4'].includes(grade)) reject('unknown claim type or evidence grade');
    if (!Array.isArray(evidence) || !evidence.length) { reject('attach a receipt or explicitly bind the gap'); continue; }
    if (evidence.some(e => !text(e?.ref) || !kinds.includes(e?.kind))) { reject('missing evidence kind or reference'); continue; }
    const has = kind => evidence.some(e => e.kind === kind);
    const sessions = evidence.filter(e => e.kind === 'human-session');
    if (sessions.some(e => ![e.participant, e.session, e.conditions].every(text))) reject('human receipts need a named person, session ID and recorded conditions');
    if (claim !== 'hypothesis' && has('simulation')) reject('a simulation must be labeled hypothesis');
    if (grade === 'E0' && (!has('gap') || status === 'PASS')) reject('an assertion or missing session cannot pass');
    if (grade === 'E1' && !has('inspection')) reject('E1 requires an inspection reference');
    if (grade === 'E2' && !(has('measurement') || (claim === 'hypothesis' && has('simulation')))) reject('E2 requires a machine-checkable receipt');
    if (['E3','E4'].includes(grade) && (claim === 'hypothesis' || !sessions.length)) reject('E3/E4 requires evidence from a real person');
    if (grade === 'E4' && (new Set(sessions.map(e => e.session)).size < 2 || new Set(sessions.map(e => e.ref)).size < 2)) reject('E4 requires separate corroborating session records for this finding');
    if (claim === 'human' && status === 'PASS' && !['E3','E4'].includes(grade)) reject('a human outcome needs real-session evidence');
    if (claim === 'metric' && status === 'PASS' && !has('measurement')) reject('a measured result needs a measurement receipt');
    if (claim === 'hypothesis' && grade === 'E2' && !has('simulation')) reject('a computed hypothesis needs its model receipt');
  }
  for (const id of requiredIds) if (!ids.has(id)) errors.push(`Missing required review: ${id}`);
  const status = errors.length || findings.some(f => f?.status === 'BLOCKED') ? 'BLOCKED'
    : findings.some(f => f?.status === 'WAIVED') ? 'WAIVED' : 'PASS';
  return { status, errors };
}
