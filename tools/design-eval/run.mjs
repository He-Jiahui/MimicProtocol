// Print all three layers from the current checkout. A failed gate or a missing
// instrument exits nonzero. Deferred human evidence remains visible as WAIVED.
import { measurePractice } from './metrics.js';
import { projectPersonas } from './personas.mjs';
import { evaluatePractice, REQUIRED_FINDINGS } from './review-practice.mjs';
import { observeRange } from './review-oracle.mjs';
import { auditReview } from './review.mjs';

try {
  const metrics = measurePractice();
  const personas = projectPersonas(metrics);
  const oracle = observeRange();
  const findings = evaluatePractice(metrics, personas, oracle);
  const decision = auditReview(findings, REQUIRED_FINDINGS);
  console.log(JSON.stringify({ sheet: metrics, personas, oracle, findings, decision }, null, 2));
  if (decision.status === 'BLOCKED') process.exitCode = 1;
} catch (error) {
  console.error(JSON.stringify({ status: 'BLOCKED', reason: error.message }));
  process.exitCode = 1;
}
