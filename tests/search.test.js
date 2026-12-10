import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import os from 'node:os';
import path from 'node:path';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createApp } from '../server/main.js';
import { fixture } from './fixtures.js';

const distSource = name => readFileSync(new URL('../dist/' + name, import.meta.url), 'utf8');
const ids = res => Array.from(res.items, i => i.job.id);

function createEngine({ withGradeChart = true } = {}) {
  const ctx = vm.createContext({ window: {} });
  if (withGradeChart) vm.runInContext(distSource('grade-chart.js'), ctx);
  vm.runInContext(distSource('search-engine.js'), ctx);
  return ctx.window.SalmonSearchEngine;
}

function makeJob(overrides = {}) {
  const baseMe = {
    key: 'me-key',
    name: '我自己',
    me: true,
    eggs: 24,
    assist: 4,
    power: 720,
    kills: 12,
    rescues: 2,
    deaths: 1,
    weapons: [{ name: '斯普拉射击枪', image: '' }, { name: '滚筒', image: '' }, { name: '斯普拉狙击枪', image: '' }],
    special: { name: '赞气弹', image: '', weaponId: 20001 }
  };
  const me = { ...baseMe, ...(overrides.me || {}) };
  const teammate = overrides.teammate || {
    key: 'mate-1',
    name: '阿明',
    me: false,
    eggs: 20,
    assist: 2,
    power: 600,
    kills: 10,
    rescues: 1,
    deaths: 2,
    weapons: [{ name: '窄域标记枪', image: '' }],
    special: { name: '螃蟹坦克', image: '', weaponId: 20002 }
  };
  const others = [
    teammate,
    { key: 'mate-2', name: '小红', me: false, eggs: 18, assist: 1, power: 550, kills: 9, rescues: 1, deaths: 1, weapons: [], special: { name: '终极发射', weaponId: 20003 } },
    { key: 'mate-3', name: 'Buddy', me: false, eggs: 16, assist: 1, power: 500, kills: 8, rescues: 0, deaths: 1, weapons: [], special: { name: '喷射背包', weaponId: 20004 } }
  ];
  const { me: _m, teammate: _t, ...rest } = overrides;
  return {
    id: 'job-default',
    shift: 'shift-1',
    index: 1,
    time: '2026-10-01T10:00:00Z',
    rule: 'REGULAR',
    supported: true,
    interrupted: false,
    stage: { name: '漂浮落难船', image: '' },
    hazard: 150,
    clear: true,
    failedWave: 0,
    grade: '传说',
    gradeId: 8,
    gradePoint: 100,
    eggs: 78,
    power: 2370,
    kills: 39,
    playerKills: 39,
    players: [me, ...others],
    waves: [
      { number: 1, tide: '普通', event: '普通', quota: 20, eggs: 25, appeared: 40, specials: [] },
      { number: 2, tide: '满潮', event: '普通', quota: 22, eggs: 26, appeared: 42, specials: [] },
      { number: 3, tide: '普通', event: '普通', quota: 24, eggs: 27, appeared: 45, specials: [] }
    ],
    bosses: [
      { name: '垫肩飞鱼', image: '', me: 2, team: 4, appeared: 5 },
      { name: '高塔鱼', image: '', me: 1, team: 3, appeared: 4 },
      { name: '炸弹鱼', image: '', me: 3, team: 5, appeared: 6 }
    ],
    king: null,
    scales: null,
    jobPoint: 200,
    jobScore: 80,
    jobRate: 2.5,
    jobBonus: 0,
    ...rest
  };
}

function sampleData() {
  const jobs = [
    // Shift 1 (latest)
    makeJob({
      id: 'job-1',
      shift: 'shift-1',
      index: 1,
      time: '2026-10-10T10:00:00Z',
      stage: { name: '漂浮落难船', image: '' },
      hazard: 180,
      clear: true,
      grade: '传说',
      gradeId: 8,
      gradePoint: 120,
      eggs: 102,
      kills: 48,
      power: 3100,
      me: { eggs: 32, kills: 18, power: 920, rescues: 4, deaths: 0, weapons: [{ name: '熊先生印章猎鱼弓', image: '' }] },
      waves: [
        { number: 1, tide: '满潮', event: '狂潮', quota: 24, eggs: 34, appeared: 50, specials: [] },
        { number: 2, tide: '普通', event: '普通', quota: 26, eggs: 34, appeared: 48, specials: [] },
        { number: 3, tide: '干潮', event: '雾', quota: 28, eggs: 34, appeared: 52, specials: [] }
      ],
      bosses: [
        { name: '垫肩飞鱼', image: '', me: 5, team: 7, appeared: 8 },
        { name: '高塔鱼', image: '', me: 2, team: 4, appeared: 5 },
        { name: '烤架鱼', image: '', me: 1, team: 2, appeared: 2 }
      ],
      king: { name: '横纲', image: '', clear: true },
      scales: { gold: 2, silver: 4, bronze: 6 }
    }),
    makeJob({
      id: 'job-2',
      shift: 'shift-1',
      index: 2,
      time: '2026-10-10T11:00:00Z',
      stage: { name: '漂浮落难船', image: '' },
      hazard: 210,
      clear: false,
      failedWave: 1,
      grade: '传说',
      gradeId: 8,
      gradePoint: 100,
      eggs: 25,
      kills: 15,
      power: 900,
      me: { eggs: 10, kills: 5, power: 300, rescues: 0, deaths: 3, special: { name: '三重龙卷风', weaponId: 20010 } },
      waves: [
        { number: 1, tide: '满潮', event: '烤架鱼进发', quota: 26, eggs: 25, appeared: 36, specials: [] }
      ],
      bosses: [
        { name: '垫肩飞鱼', image: '', me: 1, team: 2, appeared: 3 },
        { name: '烤架鱼', image: '', me: 3, team: 5, appeared: 6 }
      ]
    }),
    makeJob({
      id: 'job-3',
      shift: 'shift-1',
      index: 3,
      time: '2026-10-10T12:00:00Z',
      stage: { name: '漂浮落难船', image: '' },
      hazard: 333,
      clear: true,
      grade: '传说',
      gradeId: 8,
      gradePoint: 400,
      eggs: 130,
      kills: 60,
      power: 4200,
      me: { eggs: 45, kills: 22, power: 1200, rescues: 3, deaths: 0 },
      waves: [
        { number: 1, tide: '普通', event: '狂潮', quota: 30, eggs: 42, appeared: 60, specials: [] },
        { number: 2, tide: '干潮', event: '普通', quota: 32, eggs: 44, appeared: 62, specials: [] },
        { number: 3, tide: '满潮', event: '普通', quota: 35, eggs: 44, appeared: 65, specials: [] }
      ],
      bosses: [
        { name: '垫肩飞鱼', image: '', me: 3, team: 6, appeared: 7 },
        { name: '高塔鱼', image: '', me: 6, team: 8, appeared: 9 },
        { name: '铁球鱼', image: '', me: 4, team: 6, appeared: 6 }
      ],
      king: { name: '横纲', image: '', clear: false },
      scales: { gold: 0, silver: 2, bronze: 8 }
    }),
    // Shift 2 (earlier history)
    makeJob({
      id: 'job-4',
      shift: 'shift-2',
      index: 1,
      time: '2026-10-05T08:00:00Z',
      stage: { name: '麦年海洋发电所', image: '' },
      hazard: 160,
      clear: true,
      grade: '达人+3',
      gradeId: 7,
      gradePoint: 99,
      eggs: 110,
      kills: 52,
      power: 3500,
      me: { eggs: 45, kills: 22, power: 1100, rescues: 5, deaths: 1, weapons: [{ name: '熊先生印章猎鱼弓', image: '' }] },
      teammate: { key: 'mate-x', name: '路人甲', me: false, eggs: 20, assist: 1, power: 600, kills: 10, rescues: 1, deaths: 1, weapons: [], special: { name: '赞气弹', weaponId: 20001 } },
      bosses: [
        { name: '垫肩飞鱼', image: '', me: 5, team: 8, appeared: 9 },
        { name: '炸弹鱼', image: '', me: 7, team: 9, appeared: 10 }
      ],
      king: { name: '辰龙', image: '', clear: true },
      scales: { gold: 1, silver: 3, bronze: 5 }
    }),
    makeJob({
      id: 'job-5',
      shift: 'shift-2',
      index: 2,
      time: '2026-10-05T09:00:00Z',
      stage: { name: '麦年海洋发电所', image: '' },
      hazard: 170,
      clear: false,
      failedWave: 2,
      grade: '达人+3',
      gradeId: 7,
      gradePoint: 80,
      eggs: 58,
      kills: 28,
      power: 1800,
      me: { eggs: 18, kills: 11, power: 580, rescues: 1, deaths: 2 },
      teammate: { key: 'mate-x', name: '路人甲', me: false, eggs: 15, assist: 1, power: 400, kills: 7, rescues: 0, deaths: 2, weapons: [], special: { name: '赞气弹', weaponId: 20001 } },
      bosses: [
        { name: '垫肩飞鱼', image: '', me: 0, team: 1, appeared: 2 }
      ]
    }),
    // Invalid records that MUST be excluded by default
    makeJob({
      id: 'job-interrupted',
      shift: 'shift-1',
      index: 4,
      time: '2026-10-10T13:00:00Z',
      interrupted: true,
      supported: false,
      hazard: 333,
      clear: false,
      grade: '传说',
      gradeId: 8,
      gradePoint: 999,
      eggs: 999,
      kills: 999,
      me: { eggs: 999, kills: 999, power: 9999, rescues: 99, deaths: 0 },
      bosses: [{ name: '垫肩飞鱼', image: '', me: 99, team: 99, appeared: 99 }]
    }),
    makeJob({
      id: 'job-unsupported',
      shift: 'shift-2',
      index: 3,
      time: '2026-10-05T10:00:00Z',
      interrupted: false,
      supported: false,
      eggs: 888,
      kills: 888,
      me: { eggs: 888, kills: 888, power: 8888, rescues: 88, deaths: 0 }
    })
  ];
  return {
    player: '我自己',
    generated: '2026-10-10T14:00:00Z',
    shifts: [
      { id: 'shift-1', start: '2026-10-10T00:00:00Z', end: '2026-10-11T16:00:00Z', stage: { name: '漂浮落难船', image: '' } },
      { id: 'shift-2', start: '2026-10-05T00:00:00Z', end: '2026-10-06T16:00:00Z', stage: { name: '麦年海洋发电所', image: '' } }
    ],
    jobs
  };
}

test('QuerySpec exports defaults, metrics, aliases and context-aware quick queries', () => {
  const engine = createEngine();
  assert.equal(engine.DEFAULT_SPEC.scope, 'all');
  assert.equal(engine.DEFAULT_SPEC.excludeInvalid, true);
  assert.ok(engine.METRICS['me.kills']);
  assert.ok(engine.METRICS['me.eggs']);
  assert.ok(engine.METRICS['boss.me']);
  assert.ok(engine.ALIASES.bosses['垫肩飞鱼'].includes('垃圾桶'));
  assert.ok(engine.ALIASES.bosses['高塔鱼'].includes('铁塔'));
  assert.ok(engine.ALIASES.stages['漂浮落难船'].includes('破船'));
  assert.ok(Array.isArray(engine.QUICK_QUERIES) && engine.QUICK_QUERIES.length >= 4);

  const dynamicQuick = engine.quickQueries(sampleData(), 'shift-1');
  assert.ok(dynamicQuick.some(q => q.includes('漂浮落难船')));
});

test('typical natural language queries: kills, eggs, slang bosses, stage win rate, and team metrics', () => {
  const engine = createEngine();
  const data = sampleData();

  // "我杀怪最多的是哪一场" -> tied job-3 (22) and job-4 (22), excludes interrupted 999
  const killsMax = engine.search('我杀怪最多的是哪一场', data, 'shift-1');
  assert.equal(killsMax.ok, true);
  assert.equal(killsMax.status, 'ok');
  assert.equal(killsMax.kind, 'ranking');
  assert.equal(killsMax.spec.metric.key, 'me.kills');
  assert.equal(killsMax.spec.operation, 'max');
  assert.equal(killsMax.excludedCount, 2);
  assert.equal(killsMax.tieCount, 2);
  assert.deepEqual(ids(killsMax), ['job-3', 'job-4']);
  assert.ok(killsMax.items.every(i => i.rank === 1 && i.tied === true && i.value === 22));

  // "个人单场搬蛋纪录" -> tied job-3 (45) and job-4 (45)
  const eggsRecord = engine.search('个人单场搬蛋纪录', data, 'shift-1');
  assert.equal(eggsRecord.spec.metric.key, 'me.eggs');
  assert.equal(eggsRecord.spec.operation, 'max');
  assert.deepEqual(ids(eggsRecord), ['job-3', 'job-4']);
  assert.equal(eggsRecord.items[0].value, 45);

  // "杀垫肩飞鱼最多的一场" and slang "杀垃圾桶最多的一场" -> tied job-1 (5) and job-4 (5)
  for (const query of ['我杀垫肩飞鱼最多的是哪一场', '杀垃圾桶最多的一场']) {
    const flyfish = engine.search(query, data, 'shift-1');
    assert.equal(flyfish.ok, true, query);
    assert.equal(flyfish.spec.filters.boss, '垫肩飞鱼', query);
    assert.equal(flyfish.spec.metric.key, 'boss.me', query);
    assert.deepEqual(ids(flyfish), ['job-1', 'job-4'], query);
    assert.equal(flyfish.items[0].value, 5, query);
  }

  // Slang boss: 铁塔 -> 高塔鱼 (job-3: 6), 绿帽 -> 炸弹鱼 (job-4: 7)
  const stinger = engine.search('杀铁塔最多的是哪一场', data, 'shift-1');
  assert.equal(stinger.spec.filters.boss, '高塔鱼');
  assert.deepEqual(ids(stinger), ['job-3']);
  assert.equal(stinger.items[0].value, 6);

  const steelhead = engine.search('绿帽击杀最多', data, 'shift-1');
  assert.equal(steelhead.spec.filters.boss, '炸弹鱼');
  assert.deepEqual(ids(steelhead), ['job-4']);
  assert.equal(steelhead.items[0].value, 7);

  // Stage win rate: 漂浮落难船 (2 clear / 3 valid = 66.7%) + slang 破船
  for (const query of ['我在漂浮落难船的胜率是多少', '破船胜率']) {
    const wr = engine.search(query, data, 'shift-1');
    assert.equal(wr.ok, true, query);
    assert.equal(wr.kind, 'aggregate', query);
    assert.equal(wr.spec.operation, 'win_rate', query);
    assert.equal(wr.spec.filters.stage, '漂浮落难船', query);
    assert.equal(wr.summary.sampleCount, 3, query);
    assert.equal(wr.summary.clears, 2, query);
    assert.equal(wr.summary.fails, 1, query);
    assert.ok(Math.abs(wr.summary.value - (200 / 3)) < 0.01, query);
    assert.ok(wr.tags.some(t => t.includes('漂浮落难船')), query);
  }

  // Team metrics
  const teamEggs = engine.search('团队搬蛋最多的一场', data, 'shift-1');
  assert.equal(teamEggs.spec.metric.key, 'team.eggs');
  assert.deepEqual(ids(teamEggs), ['job-3']);
  assert.equal(teamEggs.items[0].value, 130);

  // Deaths min & rescues max
  const minDeaths = engine.search('倒地最少的是哪一场', data, 'shift-1');
  assert.equal(minDeaths.spec.metric.key, 'me.deaths');
  assert.equal(minDeaths.spec.operation, 'min');
  assert.deepEqual(ids(minDeaths), ['job-3', 'job-1']);
  assert.equal(minDeaths.items[0].value, 0);

  const maxRescues = engine.search('救人最多的一场', data, 'shift-1');
  assert.equal(maxRescues.spec.metric.key, 'me.rescues');
  assert.deepEqual(ids(maxRescues), ['job-4']);
  assert.equal(maxRescues.items[0].value, 5);
});

test('multi-condition queries: current shift, top-N boundary ties, weapons, teammates, events, kings, scales, hazard, failed wave', () => {
  const engine = createEngine();
  const data = sampleData();

  // Current shift scope + Top N
  const shiftTop = engine.search('本期搬蛋前2场', data, 'shift-1');
  assert.equal(shiftTop.spec.scope, 'current_shift');
  assert.equal(shiftTop.spec.shiftId, 'shift-1');
  assert.equal(shiftTop.spec.operation, 'top');
  assert.equal(shiftTop.spec.limit, 2);
  assert.deepEqual(ids(shiftTop), ['job-3', 'job-1']);
  assert.ok(shiftTop.tags.some(t => t.includes('当前排班')));

  // Top N with boundary tie expansion: top 1 eggs across all history -> both job-3 (45) and job-4 (45)
  const top1Tied = engine.search('搬蛋前1场', data, 'shift-1');
  assert.equal(top1Tied.items.length, 2);
  assert.deepEqual(Array.from(top1Tied.items, i => [i.job.id, i.rank, i.tied]), [
    ['job-3', 1, true],
    ['job-4', 1, true]
  ]);

  // Top 3 eggs across all history: job-3 (45, #1), job-4 (45, #1), job-1 (32, #3)
  const top3 = engine.search('个人搬蛋Top 3', data, 'shift-1');
  assert.deepEqual(Array.from(top3.items, i => [i.job.id, i.rank]), [
    ['job-3', 1],
    ['job-4', 1],
    ['job-1', 3]
  ]);

  // Grizzco weapon shorthand + metric
  const grizzBow = engine.search('用熊弓杀怪最多的一场', data, 'shift-1');
  assert.equal(grizzBow.spec.filters.weapon, '熊先生印章猎鱼弓');
  assert.deepEqual(ids(grizzBow), ['job-4']);
  assert.equal(grizzBow.items[0].value, 22);

  // Teammate dynamic matching + win rate
  const withMing = engine.search('和 阿明 一起打的胜率', data, 'shift-1');
  assert.equal(withMing.spec.filters.teammate, '阿明');
  assert.equal(withMing.spec.operation, 'win_rate');
  assert.equal(withMing.summary.sampleCount, 3);
  assert.equal(withMing.summary.clears, 2);

  // Event & boss disambiguation: 烤架鱼进发胜率 (event) vs 杀烤架鱼最多 (boss)
  const grillerEvent = engine.search('烤架鱼进发胜率', data, 'shift-1');
  assert.equal(grillerEvent.spec.filters.event, '烤架鱼进发');
  assert.equal(grillerEvent.spec.filters.boss, null);
  assert.equal(grillerEvent.summary.sampleCount, 1);
  assert.equal(grillerEvent.summary.value, 0);

  const grillerBoss = engine.search('杀烤架鱼最多的一场', data, 'shift-1');
  assert.equal(grillerBoss.spec.filters.boss, '烤架鱼');
  assert.equal(grillerBoss.spec.filters.event, null);
  assert.deepEqual(ids(grillerBoss), ['job-2']);
  assert.equal(grillerBoss.items[0].value, 3);

  // Stage + event + sum/avg
  const rushWinRate = engine.search('漂浮落难船 狂潮 胜率', data, 'shift-1');
  assert.equal(rushWinRate.spec.filters.stage, '漂浮落难船');
  assert.equal(rushWinRate.spec.filters.event, '狂潮');
  assert.equal(rushWinRate.summary.sampleCount, 2);
  assert.equal(rushWinRate.summary.value, 100);

  const flyfishSum = engine.search('漂浮落难船总共杀了多少垫肩飞鱼', data, 'shift-1');
  assert.equal(flyfishSum.spec.operation, 'sum');
  assert.equal(flyfishSum.spec.metric.key, 'boss.me');
  assert.equal(flyfishSum.summary.value, 9); // 5 + 1 + 3

  // King count & cleared king list & scales sum
  const cohozunaCount = engine.search('遇到横纲几次', data, 'shift-1');
  assert.equal(cohozunaCount.spec.filters.king, '横纲');
  assert.equal(cohozunaCount.spec.operation, 'count');
  assert.equal(cohozunaCount.summary.value, 2);

  const cohozunaClear = engine.search('击倒横纲的场次', data, 'shift-1');
  assert.equal(cohozunaClear.spec.filters.king, '横纲');
  assert.equal(cohozunaClear.spec.filters.kingClear, true);
  assert.deepEqual(ids(cohozunaClear), ['job-1']);

  const goldScalesSum = engine.search('一共获得多少金鳞片', data, 'shift-1');
  assert.equal(goldScalesSum.spec.operation, 'sum');
  assert.equal(goldScalesSum.spec.metric.key, 'scales.gold');
  assert.equal(goldScalesSum.summary.value, 3); // 2 + 0 + 1

  // Hazard threshold & failed wave
  const highHazard = engine.search('危险度200以上胜率', data, 'shift-1');
  assert.equal(highHazard.spec.filters.minHazard, 200);
  assert.equal(highHazard.summary.sampleCount, 2); // job-2 (210), job-3 (333)
  assert.equal(highHazard.summary.value, 50);

  const w1Fail = engine.search('漂浮落难船第1波失败', data, 'shift-1');
  assert.equal(w1Fail.spec.filters.outcome, 'fail');
  assert.equal(w1Fail.spec.filters.failedWave, 1);
  assert.deepEqual(ids(w1Fail), ['job-2']);

  // False-collision guards: "翻车" should NOT match 铁板鱼 ("车"), "三重龙卷风" should NOT match 巨型龙卷风
  const specialMatch = engine.search('三重龙卷风 翻车', data, 'shift-1');
  assert.equal(specialMatch.spec.filters.special, '三重龙卷风');
  assert.equal(specialMatch.spec.filters.event, null);
  assert.equal(specialMatch.spec.filters.boss, null);
  assert.equal(specialMatch.spec.filters.outcome, 'fail');
  assert.deepEqual(ids(specialMatch), ['job-2']);
});

test('gradePoint compares rank before point, null metrics are never coerced to 0, and non-Chinese data matches via aliases', () => {
  const engine = createEngine({ withGradeChart: true });
  const gradeData = {
    shifts: [{ id: 's1' }],
    jobs: [
      makeJob({ id: 'j-high-point-low-rank', shift: 's1', grade: '达人+3', gradeId: 7, gradePoint: 99, me: { deaths: null, eggs: 10, kills: 5 } }),
      makeJob({ id: 'j-low-point-high-rank', shift: 's1', grade: '传说', gradeId: 8, gradePoint: 40, me: { deaths: 2, eggs: 20, kills: 8 } })
    ]
  };
  const gradeRes = engine.search('最高段位分数是哪一场', gradeData, 's1');
  assert.equal(gradeRes.spec.metric.key, 'gradePoint');
  assert.deepEqual(ids(gradeRes), ['j-low-point-high-rank']);
  assert.equal(gradeRes.items[0].displayValue, '传说 40');

  // Null deaths must not beat 2 for min query
  const deathsRes = engine.search('倒地最少的是哪一场', gradeData, 's1');
  assert.deepEqual(ids(deathsRes), ['j-low-point-high-rank']);
  assert.equal(deathsRes.items[0].value, 2);

  // English NSO data matched by Chinese slang query
  const englishData = {
    shifts: [{ id: 's-en' }],
    jobs: [
      makeJob({
        id: 'j-en-1',
        shift: 's-en',
        stage: { name: "Marooner's Bay", image: '' },
        bosses: [{ name: 'Flyfish', image: '', me: 4, team: 6, appeared: 7 }],
        king: { name: 'Cohozuna', image: '', clear: true }
      })
    ]
  };
  const enBoss = engine.search('杀垃圾桶最多的一场', englishData, 's-en');
  assert.deepEqual(ids(enBoss), ['j-en-1']);
  assert.equal(enBoss.items[0].value, 4);

  const enStage = engine.search('破船胜率', englishData, 's-en');
  assert.equal(enStage.summary.sampleCount, 1);
  assert.equal(enStage.summary.value, 100);
});

test('fallback handling: empty data, empty/unrecognized input, and zero-match filters', () => {
  const engine = createEngine();
  const data = sampleData();

  const noData = engine.search('我杀怪最多的是哪一场', { jobs: [], shifts: [] }, null);
  assert.equal(noData.ok, false);
  assert.equal(noData.status, 'no_data');
  assert.equal(noData.kind, 'empty');
  assert.ok(noData.message.length > 0);

  for (const raw of ['', '   ', '今天天气真好', 'asdfghjkl']) {
    const unknown = engine.search(raw, data, 'shift-1');
    assert.equal(unknown.ok, false, raw);
    assert.equal(unknown.status, 'unrecognized', raw);
    assert.equal(unknown.spec.confidence, 0, raw);
    assert.ok(unknown.message.length > 0, raw);
  }

  const noMatch = engine.search('鲑坝 满危 狂潮 胜率', data, 'shift-1');
  assert.equal(noMatch.ok, true);
  assert.equal(noMatch.status, 'no_matches');
  assert.equal(noMatch.matchedCount, 0);
  assert.ok(noMatch.tags.some(t => t.includes('鲑坝')));
  assert.ok(noMatch.tags.some(t => t.includes('狂潮')));
});

test('search UI opens via Ctrl/Cmd+K, closes on Esc, escapes XSS, and jumps across shifts via location.hash', () => {
  const listeners = { doc: new Map(), win: new Map(), dialog: new Map(), nav: new Map() };
  const add = (map, type, fn) => { if (!map.has(type)) map.set(type, []); map.get(type).push(fn); };
  const emit = (map, type, event) => { for (const fn of map.get(type) ?? []) fn(event); };

  const inputEl = { id: 'search-input', value: '', focused: false, focus() { this.focused = true; }, select() {} };
  const resultsEl = { id: 'search-results', innerHTML: '' };
  const chipsEl = { className: 'search-chips', innerHTML: '' };
  const formEl = { id: 'search-form' };
  const dialogEl = {
    id: 'search-dialog',
    open: false,
    _html: '',
    attrs: new Map(),
    get innerHTML() { return this._html; },
    set innerHTML(v) { this._html = v; },
    showModal() { this.open = true; this.attrs.set('open', ''); },
    close() { this.open = false; this.attrs.delete('open'); },
    setAttribute(k, v) { this.attrs.set(k, v); if (k === 'open') this.open = true; },
    removeAttribute(k) { this.attrs.delete(k); if (k === 'open') this.open = false; },
    hasAttribute(k) { return this.attrs.has(k); },
    addEventListener(type, fn) { add(listeners.dialog, type, fn); },
    querySelector(sel) {
      if (sel === '#search-form') return this._html ? formEl : null;
      if (sel === '#search-input') return inputEl;
      if (sel === '#search-results') return resultsEl;
      if (sel === '.search-chips') return chipsEl;
      return null;
    }
  };
  const navBtn = {
    id: 'nav-search',
    addEventListener(type, fn) { add(listeners.nav, type, fn); }
  };

  let currentHash = '';
  const locationObj = {
    get hash() { return currentHash; },
    set hash(val) {
      const next = String(val).startsWith('#') ? String(val) : '#' + val;
      if (next !== currentHash) {
        currentHash = next;
        emit(listeners.win, 'hashchange', { type: 'hashchange' });
      }
    }
  };

  const data = sampleData();
  // Inject XSS payload into a stage name in shift-2 to verify escaping
  data.jobs[3].stage.name = '麦年海洋发电所<img src=x onerror=alert(1)>';
  let activeShift = 'shift-1';

  const windowObj = {
    SALMON_DATA: data,
    currentShiftId: () => activeShift,
    addEventListener(type, fn) { add(listeners.win, type, fn); },
    dispatchEvent(evt) { emit(listeners.win, evt.type, evt); }
  };
  const documentObj = {
    readyState: 'complete',
    querySelector(sel) {
      if (sel === '#search-dialog') return dialogEl;
      if (sel === '#nav-search') return navBtn;
      return null;
    },
    addEventListener(type, fn) { add(listeners.doc, type, fn); }
  };

  const ctx = vm.createContext({
    window: windowObj,
    document: documentObj,
    location: locationObj,
    Event: class { constructor(type) { this.type = type; } }
  });
  vm.runInContext(distSource('grade-chart.js'), ctx);
  vm.runInContext(distSource('search-engine.js'), ctx);
  vm.runInContext(distSource('search.js'), ctx);

  // Open via Ctrl+K
  let prevented = false;
  emit(listeners.doc, 'keydown', { ctrlKey: true, key: 'k', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(dialogEl.open, true);
  assert.equal(inputEl.focused, true);

  // Run cross-shift query that returns shift-2 job-4 (with XSS stage name)
  const res = windowObj.SalmonSearch.run('救人最多的一场');
  assert.equal(res.ok, true);
  assert.equal(res.items[0].job.id, 'job-4');
  assert.equal(res.items[0].job.shift, 'shift-2');
  assert.match(resultsEl.innerHTML, /data-search-job="job-4"/);
  assert.doesNotMatch(resultsEl.innerHTML, /<img src=x/);
  assert.match(resultsEl.innerHTML, /&lt;img src=x/);

  // Simulate app.js hashchange route switching shifts
  let jumpedJob = null;
  windowObj.addEventListener('hashchange', () => {
    const id = locationObj.hash.slice(1);
    const found = data.jobs.find(j => j.id === id);
    if (found) {
      activeShift = found.shift;
      jumpedJob = found;
    }
  });

  // Click result card -> closes dialog & switches shift via location.hash
  let clickPrevented = false;
  emit(listeners.dialog, 'click', {
    target: { dataset: { searchJob: 'job-4' }, getAttribute: k => (k === 'data-search-job' ? 'job-4' : null) },
    preventDefault() { clickPrevented = true; }
  });
  assert.equal(clickPrevented, true);
  assert.equal(dialogEl.open, false);
  assert.equal(locationObj.hash, '#job-4');
  assert.equal(activeShift, 'shift-2');
  assert.equal(jumpedJob.id, 'job-4');

  // Reopen via sidebar button and close via Escape
  emit(listeners.nav, 'click', {});
  assert.equal(dialogEl.open, true);
  emit(listeners.doc, 'keydown', { key: 'Escape', preventDefault() {} });
  assert.equal(dialogEl.open, false);
});

test('HTTP server serves search static assets, index.html wiring, and real imported snapshot executes cross-shift search', async t => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'salmon-search-e2e-'));
  const app = await createApp({ directory });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  t.after(async () => {
    await app.close();
    rmSync(directory, { recursive: true, force: true });
  });

  // 1. Static files served with JS content-type
  for (const file of ['search-engine.js', 'search.js']) {
    const res = await fetch(base + '/' + file);
    assert.equal(res.status, 200, file);
    assert.match(res.headers.get('content-type'), /^text\/javascript/);
    assert.ok((await res.text()).length > 200);
  }

  // 2. index.html includes sidebar button, search dialog, and script order
  const html = await fetch(base + '/').then(r => r.text());
  assert.ok(html.includes('id="nav-search"'));
  assert.ok(html.includes('id="search-dialog"'));
  const enginePos = html.indexOf('search-engine.js');
  const uiPos = html.indexOf('search.js');
  const appPos = html.indexOf('app.js');
  assert.ok(appPos > 0 && enginePos > appPos && uiPos > enginePos, 'scripts must load in order: app.js -> search-engine.js -> search.js');

  // 3. Import 2 shifts of real fixture records via HTTP API and query /api/data
  const status = await fetch(base + '/api/status').then(r => r.json());
  const f1 = fixture({ id: 'e2e-match-1', start: '2026-10-01T00:00:00Z' });
  f1.record.result.coopStage.name = '漂浮落难船';
  f1.record.result.myResult.defeatEnemyCount = 14;
  f1.record.result.myResult.goldenDeliverCount = 30;
  f1.record.result.enemyResults = [{ enemy: { name: '垫肩飞鱼' }, teamDefeatCount: 5, defeatCount: 4, popCount: 6 }];

  const f2 = fixture({ id: 'e2e-match-2', start: '2026-10-05T00:00:00Z' });
  f2.record.result.coopStage.name = '新卷堡';
  f2.record.result.myResult.defeatEnemyCount = 26;
  f2.record.result.myResult.goldenDeliverCount = 42;
  f2.record.result.enemyResults = [{ enemy: { name: '垫肩飞鱼' }, teamDefeatCount: 3, defeatCount: 1, popCount: 4 }];

  const importRes = await fetch(base + '/api/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Salmon-CSRF': status.csrf },
    body: JSON.stringify({ documents: [f1.summary, f1.record, f2.summary, f2.record] })
  });
  assert.equal(importRes.status, 200);

  const snapshot = await fetch(base + '/api/data').then(r => r.json());
  assert.equal(snapshot.shifts.length, 2);
  assert.equal(snapshot.jobs.length, 2);

  const engine = createEngine();
  const latestShiftId = snapshot.shifts[0].id;
  // Cross-shift search from latest shift (新卷堡) finds 垫肩飞鱼 max in older shift (漂浮落难船)
  const flyfishRes = engine.search('杀垫肩飞鱼最多的一场', snapshot, latestShiftId);
  assert.equal(flyfishRes.ok, true);
  assert.equal(flyfishRes.items.length, 1);
  assert.equal(flyfishRes.items[0].value, 4);
  assert.equal(flyfishRes.items[0].job.stage.name, '漂浮落难船');
  assert.notEqual(flyfishRes.items[0].job.shift, latestShiftId);

  const stageWin = engine.search('我在漂浮落难船的胜率是多少', snapshot, latestShiftId);
  assert.equal(stageWin.ok, true);
  assert.equal(stageWin.summary.value, 100);
  assert.equal(stageWin.summary.sampleCount, 1);
});
