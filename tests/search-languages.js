import assert from 'node:assert/strict';

// Reuse the English NSO search cases from PR #1 in the browser engine tests
// and against records imported through the packaged Windows HTTP server.
export function checkEnglishJobSearch(engine, englishData, shiftId, jobId) {
  const ids = res => Array.from(res.items, i => i.job.id);
  const enBoss = engine.search('杀垃圾桶最多的一场', englishData, shiftId);
  assert.deepEqual(ids(enBoss), [jobId]);
  assert.equal(enBoss.items[0].value, 4);
  assert.equal(enBoss.spec.filters.weapon, null);
  const enStage = engine.search('破船胜率', englishData, shiftId);
  assert.equal(enStage.summary.sampleCount, 1);
  assert.equal(enStage.summary.value, 100);
  const enKing = engine.search('横纲胜率', englishData, shiftId);
  assert.equal(enKing.summary.sampleCount, 1);
  assert.equal(enKing.summary.value, 100);
}
