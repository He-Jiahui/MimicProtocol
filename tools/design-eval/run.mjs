import { pathToFileURL } from 'node:url';
import { measurePractice } from './metrics.js';
import { projectPersonas } from './personas.mjs';
import { evaluatePractice, REQUIRED_FINDINGS, EXEMPTIONS } from './review-practice.mjs';
import { observeRange } from './review-oracle.mjs';
import { observeTransfers } from './review-transfers.mjs';
import { auditReview } from './review.mjs';

export function runPractice() {
  const sheet = measurePractice();
  const personas = projectPersonas(sheet);
  const receipts = {sheet, personas, oracle: observeRange(), transfers: observeTransfers(), humanSessions: []};
  const findings = evaluatePractice(receipts);
  return {...receipts, findings, decision: auditReview(findings, {requiredIds: REQUIRED_FINDINGS, receipts, exemptions: EXEMPTIONS})};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = runPractice();
    console.log(JSON.stringify(result,null,2));
    if (['FAIL','PENDING'].includes(result.decision.status)) process.exitCode = 1;
  } catch (error) {
    console.error(JSON.stringify({status:'FAIL', reason:`Invalid or unavailable evaluation inputs: ${error.message}`}));
    process.exitCode = 1;
  }
}
