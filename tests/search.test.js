import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import os from 'node:os';
import path from 'node:path';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createApp } from '../server/main.js';
import { fixture } from './fixtures.js';
import { checkEnglishJobSearch } from './search-languages.js';

const distSource = name => readFileSync(new URL('../dist/' + name, import.meta.url), 'utf8');
// Keep slang examples independent of edits to the local nickname file.
const aliasText = ['垫肩飞鱼 = 垫肩、垃圾桶','高塔鱼 = 铁塔、塔','铁球鱼 = 铁球','炸弹鱼 = 绿帽','横纲 = 胖子','铁板鱼 = 车、小车'].join('\n');
const ids = res => Array.from(res.items, i => i.job.id);

function createEngine({ withGradeChart = true, aliases = aliasText } = {}) {
  const ctx = vm.createContext({ window: {SalmonidAliasText:aliases} });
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
    weapons: [{ name: '斯普拉射击枪', image: '' }, { name: '斯普拉滚筒', image: '' }, { name: '斯普拉狙击枪', image: '' }],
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

test('quick queries total gold scales for the selected shift and find the personal Big Shot record', () => {
  const e = createEngine(), data = sampleData();
  const gold = '这期出了多少金鳞片', bigShot = '杀铁球鱼最多的一场';
  for (const queries of [e.QUICK_QUERIES, e.quickQueries(data, 'shift-1')]) {
    assert.ok(queries.includes(gold) && queries.includes(bigShot));
    assert.ok(!queries.includes('倒地最少的是哪一场'));
  }
  data.jobs[2].scales.gold = 1;
  const scales = e.search(gold, data, 'shift-1');
  assert.equal(scales.spec.scope, 'current_shift');
  assert.equal(scales.spec.metric.key, 'scales.gold');
  assert.equal(scales.spec.operation, 'sum');
  assert.equal(scales.summary.value, 3);
  assert.match(scales.message, /2 场有鳞片记录/);
  assert.equal(e.search(gold, data, 'shift-2').summary.value, 1);
  const none = e.search(gold, {jobs:[makeJob()]}, 'shift-1');
  assert.equal(none.status, 'no_matches');
  assert.match(none.message, /没有可统计的鳞片记录/);
  const zero = e.search(gold, {jobs:[makeJob({scales:{gold:0,silver:1,bronze:6}})]}, 'shift-1');
  assert.equal(zero.summary.value, 0);
  assert.match(zero.message, /金鳞片合计 0 片/);
  const record = e.search(bigShot, data, 'shift-1');
  assert.equal(record.spec.operation, 'max');
  assert.equal(record.spec.metric.key, 'boss.me');
  assert.deepEqual(ids(record), ['job-3']);
  assert.equal(record.items[0].value, 4);

  // A dynamic replacement for Flyfish must not duplicate the fixed Big Shot chip.
  for (const name of ['铁球鱼', 'Big Shot']) {
    const queries = e.quickQueries({jobs:[makeJob({bosses:[{name,me:3,appeared:3}]})]});
    const bosses = queries.map(q => e.parseQuery(q, data).filters.boss);
    assert.equal(bosses.filter(boss => boss === '铁球鱼').length, 1);
  }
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

test('gradePoint compares rank before point and null metrics are never coerced to 0', () => {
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

});

test('searches English NSO names with Chinese Salmonid and stage aliases', () => {
  const engine = createEngine();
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
  checkEnglishJobSearch(engine, englishData, 's-en', 'j-en-1');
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

test('equipment, Salmonid and stage completions round-trip through the parser, including localized names', () => {
  const ctx = vm.createContext({window:{SalmonidAliasText:distSource('salmonid-aliases.txt')}});
  for (const name of ['i18n-catalog','reference-i18n','i18n','reference-data','search-engine']) {
    vm.runInContext(distSource(name + '.js'), ctx);
  }
  const {SalmonReferenceData:ref, SalmonSearchEngine:engine, SalmonI18n:i18n} = ctx.window;
  const data = {jobs:[]};
  for (const group of ref.weapons) {
    for (const [name] of group.rows) {
      if (['Splat Bomb','Ink Cannon','Egg cannon'].includes(name)) continue;
      const item = engine.suggest(name, data)[0];
      assert.equal(item?.type, group.name === 'Miscellaneous' ? 'special' : 'weapon', name);
      assert.equal(i18n.t(item.canonical,'en'), name);
    }
  }
  for (const [table,filter] of Object.entries({weapons:'weapon',specials:'special',bosses:'boss',kings:'king',stages:'stage'})) {
    for (const [name,aliases] of Object.entries(engine.ALIASES[table])) {
      for (const word of new Set([name, ...aliases])) {
        const choices = engine.suggest(word,data);
        assert.equal(choices[0]?.canonical,name,word);
        assert.equal(choices[0].insertText,name,word);
        assert.equal(choices.filter(c=>c.canonical === name).length,1,word);
        const query = filter === 'boss' ? '击倒'+word+'最多' : filter === 'king' || filter === 'stage' ? word+'胜率' : '用'+word+'的场次';
        const spec = engine.parseQuery(query,data);
        assert.equal(spec.filters[filter],name,query);
        if (filter === 'weapon') assert.equal(spec.filters.special,null,query);
      }
    }
  }
  ctx.window.SalmonI18n = {t:text=>i18n.t(text,'en')};
  assert.equal(engine.suggest('打垫肩飞',data)[0].insertText,'Flyfish');
  assert.equal(engine.suggest('用熊滚',data)[0].insertText,'Grizzco Roller');
  assert.equal(engine.suggest('我在破船',data)[0].insertText,"Marooner's Bay");
  assert.equal(engine.suggest('在海女',data)[0].insertText,'Inkblot Art Academy');
});

test('stage nicknames work in combined searches and do not override monster or event names', () => {
  const engine = createEngine();
  const names = [
    ['漂浮落难船','破船'], ['鲑坝','大坝'], ['新卷堡','城堡'], ['麦年海洋发电所','电厂'],
    ['时不知鲑烟熏工房','工房'], ['生筋子系统交流道遗址','高架桥'], ['鲑鱼心脏斗技场','斗技场'],
    ['海女美术大学','海女'], ['鳗鲶区','鳗鲶'], ['鱼露遗迹','遗迹'], ['蛮颓大巨蛋','巨蛋'],
    ['醋饭海洋世界','游乐园'], ['塔拉波特购物公园','商场'], ['竹蛏疏洪道','竹蛏']
  ];
  const data={jobs:names.map(([name],i)=>makeJob({
    id:name, stage:{name},rule:i<7?'REGULAR':'BIG_RUN',me:{weapons:[{name:'熊先生印章滚筒'}]},
    bosses:[{name:'铁球鱼',me:2,appeared:2,team:2}]
  }))};
  for (const [stage,alias] of names) {
    const option=engine.suggest('我在'+alias,data)[0];
    assert.equal(option.type,'stage');
    assert.equal(option.insertText,stage);
    assert.equal(option.start,2);
    for (const term of [stage,alias]) {
      const r=engine.search('我在'+term+'用熊滚击杀铁球最多的场次是哪一场？',data);
      assert.equal(r.spec.filters.stage,stage);
      assert.equal(r.spec.filters.weapon,'熊先生印章滚筒');
      assert.equal(r.spec.filters.boss,'铁球鱼');
      assert.deepEqual(ids(r),[stage]);
    }
  }
  assert.equal(engine.suggest('我在塔',data)[0].type,'stage');
  assert.equal(engine.suggest('击杀塔',data)[0].type,'boss');
  assert.equal(engine.parseQuery('飞船胜率',data).filters.event,'走私鱼来袭');
  const imported = {jobs:[makeJob({stage:{name:'测试临时地图'}})]};
  assert.equal(engine.suggest('我在测试临',imported)[0].insertText,'测试临时地图');
  assert.equal(engine.search('测试临时地图胜率',imported).summary.sampleCount,1);
});

function sharedArchive() {
  const shifts = [{id:'shift-1'},{id:'shift-2'}];
  const jobs = [
    ['a','小明','1001',30,12,true],
    ['a','旧名字','0001',10,44,false],
    ['b','小明','1002',14,60,true],
    ['c','小明同学','1003',19,27,true],
    ['a','小明','1001',99,99,true]
  ].map(([key,name,tag,eggs,myEggs,clear],i) => {
    const job = makeJob({id:`job-${i}`,shift:i===1?'shift-2':'shift-1',clear,me:{eggs:myEggs},
      time:`2026-10-0${6-i}T01:00:00Z`,interrupted:i===4});
    Object.assign(job.players[1],{key,name,eggs,appearance:{nameId:tag},kills:5+i,assist:i===1?null:5});
    job.players[2].key = `other-${i}`;
    job.players[3].key = `third-${i}`;
    return job;
  });
  return {shifts,jobs};
}

test('teammate completion reuses one archive pass and refreshes on same-size imports', () => {
  const e = createEngine(), data = sharedArchive();
  // Two valid jobs across shifts plus an interruption. A third valid job
  // makes both the latest nickname and the earlier alias eligible.
  assert.equal(e.suggest('@',data).length,0);
  assert.equal(e.suggest('@小明',data).length,0);
  data.jobs.push({...data.jobs[0],id:'job-added',time:'2026-10-07T01:00:00Z'});
  let reads = 0;
  const jobs = new Proxy(data.jobs, {get(target,key){
    if (/^\d+$/.test(String(key))) reads++;
    return target[key];
  }});
  const snapshot = {...data,jobs};
  e.quickQueries(snapshot);
  assert.equal(reads,jobs.length);
  for (let i=0;i<20;i++) {
    const choices = e.suggest('我和@小',snapshot);
    assert.equal(choices[0].insertText,'@小明#1001');
    assert.equal(choices[0].player.count,3);
    assert.equal(choices[0].start,2);
    assert.deepEqual(Array.from(e.suggest('我和@小明',snapshot),o=>o.player.key),['a']);
    assert.equal(e.suggest('跟小',snapshot)[0].start,1);
    assert.equal(e.suggest('@旧名',snapshot)[0].insertText,'@小明#1001');
    assert.equal(e.suggest('@',snapshot)[0].type,'teammate');
    assert.equal(e.parseQuery('小明#1002场均搬蛋',snapshot).player.key,'b');
  }
  assert.equal(reads,jobs.length,'completion and parsing should not enumerate jobs again');
  const replaced = {jobs:jobs.map((j,i)=>makeJob({id:String(i)}))};
  assert.equal(e.suggest('@小明',replaced).length,0);
  assert.equal(e.suggest('@阿明',replaced)[0].player.count,jobs.length);
  assert.equal(e.search('@#a 的场均击杀',replaced).status,'unknown_teammate');
});

test('rare exact names never displace frequent prefix matches but remain searchable and ranked', () => {
  const e=createEngine();
  const jobs=['R','Raphael','R','Raphael','铁球','Raphael','R'].map((name,i)=>{
    const key = name === 'Raphael' ? 'regular' : name === 'R' ? 'rare' : 'one';
    const job=makeJob({id:String(i),shift:'shift-'+i,continuousWithPrevious:false,supported:i!==6,
      teammate:{name,key,eggs:i}});
    if (i===0) job.players[2]={...job.players[1]}; // a duplicate slot still counts once
    return job;
  });
  const data={jobs};
  for(const query of ['@R','我和@r','跟R','与R','队友R','对比R','＠Ｒ','本期我和@R']) {
    const candidates=e.suggest(query,data);
    assert.deepEqual(Array.from(candidates,c=>c.player.key),['regular'],query);
    assert.equal(candidates[0].player.count,3);
  }
  assert.equal(e.suggest('@铁球',data).length,0);
  assert.equal(e.suggest('击杀铁球',data)[0].type,'boss');
  assert.equal(e.search('@铁球的场均搬蛋',data).summary.value,4);
  assert.equal(e.search('和R一起打的胜率',data).matchedCount,2);
  assert.equal(e.search('我和@R对比',data).matchedCount,2);
  assert.equal(e.search('队友同场排行',data).items.find(row=>row.player.key==='rare').count,2);
  assert.equal(e.search('本期@Raphael的场均搬蛋',data,'shift-1').matchedCount,1);
});

test('players are matched by ID across name changes and never merged by nickname or substring', () => {
  const e=createEngine(), d=sharedArchive();
  for (const q of ['小明的场均搬蛋','和小明一起打的胜率','我和@小明对比']) {
    const r=e.search(q,d);
    assert.equal(r.status,'ambiguous_teammate',q);
    assert.deepEqual(Array.from(r.spec.choices,c=>c.key),['a','b']);
    assert.equal(r.summary,null);
  }
  for (const q of ['@未匹配的胜率','和没人叫这个名字一起打的胜率','未保存的场均搬蛋','@小明#9999的击杀']) {
    assert.equal(e.search(q,d).status,'unknown_teammate',q);
  }
  for (const q of ['旧名字的场均搬蛋','@小明#1001的平均搬蛋','@#a 的场均搬蛋']) {
    const r=e.search(q,d);
    assert.equal(r.summary.sampleCount,2);
    assert.equal(r.summary.value,20);
    assert.equal(r.summary.bestJob.id,'job-0');
    assert.equal(r.spec.subject,'teammate');
    assert.match(r.summary.label,/队友搬蛋/);
  }
  assert.equal(e.search('@小明#1002的场均搬蛋',d).summary.value,14);
  assert.equal(e.search('@小明同学场均搬蛋',d).summary.value,19);
  assert.equal(e.search('和旧名字一起打的胜率',d).summary.value,50);
  assert.equal(e.search('和旧名字一起打时我的场均搬蛋',d).summary.value,28);
  assert.equal(e.search('和旧名字一起打时全队场均搬蛋',d).summary.value,78);
  assert.equal(e.search('本期@小明#1001场均搬蛋',d).summary.value,30);
  assert.equal(e.search('旧名字击杀最多的一场',d).items[0].value,6);
  assert.equal(e.search('旧名字总击杀',d).summary.value,11);
  assert.equal(e.search('旧名字搬蛋前1场',d).items[0].job.id,'job-0');
  assert.equal(e.search('@旧名字用滚筒的场次',d).status,'no_matches');
  assert.equal(e.search('和旧名字一起用滚筒的场次',d).matchedCount,2);
  assert.equal(e.search('@旧名字击杀铁球鱼最多',d).status,'unsupported_player_metric');
  assert.equal(e.search('@旧名字的平均分',d).status,'unsupported_player_metric');
  assert.equal(e.search('@旧名字和@小明同学对比',d).status,'multiple_teammates');
});

test('teammate Boss breakdowns explain the NSO limitation without hiding supported totals', () => {
  const e = createEngine(), d = sharedArchive();
  const result = e.search('这期 @小明#1001 杀了多少个 铁球鱼', d, 'shift-1');
  assert.equal(result.status, 'unsupported_player_metric');
  assert.match(result.message, /NSO.*队友的总击杀数.*铁球鱼.*自己或全队/);
  assert.ok(result.tags.includes('指标：队友击杀（铁球鱼）'));
  assert.match(e.search('我和旧名字谁击杀高塔鱼更多', d).message, /NSO.*高塔鱼/);
  assert.doesNotMatch(e.search('@旧名字的平均分', d).message, /NSO/);
  assert.equal(e.search('这期 @小明#1001 总击杀', d, 'shift-1').summary.value, 5);
});

test('named Salmonid kills default to the total without overriding explicit job and ranking requests', () => {
  const engine = createEngine();
  const jobs = [2, 0, 4, 9].map((me, i) => makeJob({
    id:'shot-' + i, shift:i < 2 ? 'a' : 'b', interrupted:i === 3,
    bosses:[{name:'铁球鱼',me,team:me+1,appeared:me+2}]
  }));
  const data = {jobs, shifts:[{id:'b'},{id:'a'}]};
  for (const query of ['铁球击杀','铁球鱼击杀数','击倒铁球','铁球击杀次数','铁球鱼 个人击杀','铁球总击杀','鐵球魚擊殺','Big Shot kills','テッキュウ討伐数']) {
    const r = engine.search(query,data);
    assert.equal(r.spec.operation,'sum',query);
    assert.equal(r.summary.sampleCount,3,query);
    assert.equal(r.summary.value,6,query);
    assert.equal(r.kind,'aggregate',query);
    assert.ok(r.tags.includes('方式：合计'));
    assert.deepEqual(Array.from(r.summary.recentBossValues),Array.from(r.summary.recentJobs,j=>j.bosses[0].me+' 只'));
  }
  assert.equal(engine.search('本期铁球击杀',data,'a').summary.value,2);
  assert.equal(engine.search('全队铁球击杀',data).summary.value,9);
  assert.equal(engine.search('铁球平均击杀',data).summary.value,2);
  assert.equal(engine.search('铁球击杀最多',data).summary.value,4);
  assert.equal(engine.search('铁球击杀最少',data).summary.value,0);
  assert.deepEqual(ids(engine.search('铁球击杀前2场',data)),['shot-2','shot-0']);
  assert.equal(engine.search('铁球击杀记录',data).spec.operation,'list');
  assert.equal(engine.search('遇到铁球几次',data).spec.operation,'count');
  assert.equal(engine.search('铁球击杀多少场',data).spec.operation,'count');
  assert.equal(engine.search('单场铁球击杀',data).spec.operation,'max');
  assert.equal(engine.search('铁球出现',data).spec.operation,'max');
  assert.equal(engine.search('击杀',data).spec.operation,'max');
});

test('my profile uses my six averages, valid jobs and metric-specific counts', () => {
  const e=createEngine(), d=sharedArchive();
  d.jobs[0].players[0].assist=null;
  d.jobs[1].players[0].deaths=0;
  d.jobs[2].players.reverse(); // Identify the local player by flag, not position.
  for (const q of [' 我 ', '我的场均数据', '我的場均數據', 'Me', 'My averages', '自分', '自分の平均データ']) {
    const r=e.search(q,d);
    assert.equal(r.kind,'profile',q);
    assert.equal(r.spec.subject,'me');
    assert.equal(r.spec.player,null);
    assert.ok(r.tags.includes('统计对象为本人'));
    assert.equal(r.message,'有效对局 4 场');
    assert.equal(r.excludedCount,1);
    assert.equal(r.summary.operation,'avg');
    assert.deepEqual(Object.fromEntries(r.summary.rows.map(row=>[row.metric.key,[row.me,row.sampleCount]])),{
      'me.kills':[12,4], 'me.eggs':[35.75,4], 'me.assist':[4,3],
      'me.power':[720,4], 'me.rescues':[2,4], 'me.deaths':[0.75,4]
    });
    assert.ok(r.summary.rows.every(row=>row.teammate===null && row.delta===null));
  }
});

test('my profile follows scopes without intercepting metric, list or teammate requests', () => {
  const e=createEngine(), d=sharedArchive();
  const eggs=(q,opts)=>e.search(q,d,'shift-1',opts).summary.rows.find(row=>row.metric.key==='me.eggs').me;
  assert.equal(eggs('我',{defaultScope:'current_shift'}),33);
  assert.equal(eggs('我本期的场均数据'),33);
  assert.equal(eggs('上一期我的场均数据',{defaultScope:'current_shift'}),44);
  assert.equal(eggs('我',{defaultScope:'chosen_shift',pickedShiftId:'shift-2'}),44);
  assert.equal(eggs('2026-10-06 我的场均数据'),12);
  assert.equal(eggs('我在漂浮落难船的场均数据'),35.75);
  assert.equal(e.search('我的场均搬蛋',d).summary.value,35.75);
  assert.equal(e.search('我杀怪最多的一场',d).spec.operation,'max');
  assert.equal(e.search('我用滚筒的场次',d).spec.operation,'list');
  assert.equal(e.search('我和@旧名字对比',d).kind,'comparison');
  d.jobs[3].players[1].name='我';
  const renamed={...d,jobs:[...d.jobs]};
  assert.equal(e.search('我的场均数据',renamed).spec.subject,'me');
  assert.equal(e.search('@我',renamed).spec.subject,'teammate');
  assert.deepEqual(Array.from(e.search('我',contestArchive()).comparisonJobs,j=>j.id),['r1','b1','c1','c2']);
});

test('comparison uses pairwise complete jobs and supports personal statistics, totals and differences', () => {
  const e=createEngine(),d=sharedArchive();
  const profile=e.search('@旧名字的数据',d);
  assert.equal(profile.kind,'profile');
  assert.equal(profile.message,'有效同场 2 场');
  assert.equal(profile.summary.rows.length,6);
  for(const q of ['我和旧名字对比','对比我和@小明#1001','@旧名字和我的场均表现对比']) {
    const comparison=e.search(q,d);
    assert.equal(comparison.kind,'comparison',q);
    const rows=comparison.summary.rows;
    assert.equal(rows.length,6);
    const eggs=rows.find(row=>row.metric.key==='me.eggs');
    assert.deepEqual([eggs.me,eggs.teammate,eggs.delta,eggs.sampleCount],[28,20,8,2]);
    const assists=rows.find(row=>row.metric.key==='me.assist');
    assert.deepEqual([assists.me,assists.teammate,assists.delta,assists.sampleCount],[4,5,-1,1]);
  }
  const saves=e.search('我和旧名字谁救人更多',d);
  assert.equal(saves.summary.rows.length,1);
  assert.equal(saves.summary.rows[0].metric.key,'me.rescues');
  assert.equal(saves.summary.rows[0].delta,1);
  assert.equal(e.search('我和旧名字累计搬蛋对比',d).summary.rows[0].delta,16);
  assert.equal(e.search('我和旧名字最高击杀对比',d).summary.rows[0].delta,6);
  assert.equal(e.search('我和旧名字谁击杀铁球鱼更多',d).status,'unsupported_player_metric');
  const assist=e.search('我和旧名字对比协助搬蛋',d);
  assert.equal(assist.message,'有效同场 1 场');
  assert.equal(assist.comparisonJobs.length,1);
});

test('profile and comparison radar use the same filtered shared jobs and five complete dimensions', () => {
  const e=createEngine(), d=contestArchive();
  const ctx = vm.createContext({window:{}});
  for (const name of ['metrics','radar','radar-compare']) vm.runInContext(distSource(name+'.js'),ctx);
  const {SalmonRadar:radar,SalmonRadarCompare:compare}=ctx.window;
  const profile=e.search('@阿明',d);
  assert.equal(profile.message,'有效同场 4 场');
  assert.deepEqual(Array.from(profile.comparisonJobs,j=>j.id),['r1','b1']);
  const pair=e.search('我和@阿明对比',d);
  assert.equal(pair.message,'有效同场 2 场');
  assert.deepEqual(pair.comparisonJobs,profile.comparisonJobs);
  assert.deepEqual(Array.from(e.search('竞赛@阿明',d).comparisonJobs,j=>j.id),['c1','c2']);
  assert.deepEqual(Array.from(e.search('本期我和@阿明对比',d,'c').comparisonJobs,j=>j.id),['c1','c2']);
  const id=profile.spec.player.key;
  const {me,peer}=radar.playerModels(profile.comparisonJobs,id);
  assert.equal(me.count,2);
  assert.equal(peer.count,me.count);
  assert.equal(me.rows[0].personal,30);
  assert.equal(peer.rows[0].personal,20);
  assert.equal(me.rows[0].baseline,peer.rows[0].baseline);
  assert.equal(me.method,'lead');
  assert.equal(peer.method,'lead');
  assert.equal(me.reference,100);
  assert.equal(peer.reference,100);
  assert.equal(me.max,200);
  assert.equal(peer.max,200);
  assert.equal(me.rows[4].index,2/3*200);
  assert.equal(peer.rows[4].index,0);
  const share=radar.playerModels(profile.comparisonJobs,id,{method:'share'});
  assert.equal(share.me.rows[4].index,125);
  assert.equal(share.peer.rows[4].index,62.5);
  assert.deepEqual(Array.from(me.rows,d=>d.key),['eggs','kills','power','rescues','deaths']);
  const svg=compare.comparisonPlot(me,peer,'同场对比','图例');
  assert.match(svg,/class="radar-personal"/);
  assert.match(svg,/class="radar-historical"/);
  assert.doesNotMatch(svg,/最近|历史/);
  d.jobs[1].players[3].power=null;
  const incomplete=radar.playerModels(profile.comparisonJobs,id);
  assert.equal(incomplete.me.count,1);
  assert.equal(incomplete.peer.count,1);
  assert.equal(incomplete.me.method,'share');
  assert.equal(incomplete.peer.method,'share');
  assert.equal(incomplete.me.rows[1].personal,13);
  assert.equal(radar.playerModels(profile.comparisonJobs,'unknown').peer.count,0);
});

function rankingArchive(lastCrew = 'ceg') {
  const crews = ['abc','abc','abc','abd','abd','acd','ade','bef',lastCrew];
  const jobs = crews.map((crew,i) => {
    const job = makeJob({id:'job-' + i});
    [...crew].forEach((key,j) => Object.assign(job.players[j+1], {key,name:'队员' + key}));
    return job;
  });
  return {jobs, shifts:[{id:'shift-1'}]};
}

test('most frequent teammate defaults to five, honors explicit limits and includes ties at fifth', () => {
  const e = createEngine(), data = rankingArchive();
  const query = '和我一起次数最多的队友是谁';
  const ranked = e.search(query,data);
  assert.equal(ranked.spec.limit,5);
  assert.deepEqual(Array.from(ranked.items, r => [r.rank,r.player.key,r.count]), [
    [1,'a',7],[2,'b',6],[3,'c',5],[4,'d',4],[5,'e',3]
  ]);
  assert.equal(e.search('队友排名前1',data).items.length,1);
  assert.equal(e.search('本期队友同场排行前3名',data,'shift-1').items.length,3);
  assert.equal(e.search('队友排名前10',data).items.length,7);
  assert.deepEqual(Array.from(e.search(query,rankingArchive('cfg')).items, r => r.rank), [1,2,3,4,5,5]);
  assert.equal(e.search(query,{jobs:[makeJob()]}).items.length,3);
});

function teammateRatesArchive() {
  const jobs = [];
  for (const [key,count,wins] of [['a',10,5],['b',6,5],['c',3,3],['d',2,2],['e',6,4],['f',3,2],['g',3,0]]) {
    for (let i=0; i<count; i++) {
      const shift = i < 3 ? 'shift-1' : 'shift-2';
      const teammate = {key,name:i===0 ? '旧名'+key : '同名',appearance:{nameId:'100'+key}};
      const job = makeJob({id:key+i,shift,teammate,clear:i<wins,time:`2026-10-${10+i}T01:00:00Z`});
      job.players[2] = {...teammate}; // A duplicate row must never inflate the denominator.
      job.players[3].key = 'once-'+job.id;
      jobs.push(job);
    }
  }
  jobs.push({...jobs[0],id:'invalid',interrupted:true});
  return {jobs,shifts:[{id:'shift-1'},{id:'shift-2'}]};
}

test('teammate ranking switches preserve filters, sample thresholds, ties and contest policy',()=>{
  const e=createEngine(), d=teammateRatesArchive();
  for(const job of d.jobs){
    const p=job.players[1];
    p.eggs=({a:20,b:30,c:30,d:50})[p.key]??0;
    p.kills=p.key==='a'?18:4;
    if(job.id==='b0')p.eggs=null;
    if(job.id==='b1')p.eggs=0;
    job.players[2]={...p};
  }
  const q='和我一起次数最多的队友是谁';
  const byEggs=e.search(q,d,null,{board:'eggs'});
  assert.equal(byEggs.spec.teammateBoard,'eggs');
  assert.equal(byEggs.summary.value,30);
  assert.deepEqual(Array.from(byEggs.items.slice(0,3),r=>[r.player.key,r.count,r.average]),[['c',3,30],['b',5,24],['a',10,20]]);
  assert.equal(e.search('队友场均搬蛋排行',d).items[0].player.key,'c');
  assert.equal(e.search('队友场均击杀前5名',d).items[0].player.key,'a');
  assert.equal(e.search('谁的场均搬蛋最高',d).items[0].player.key,'c');
  assert.equal(e.search('场均搬蛋最低的队友',d).items[0].average,0);
  assert.equal(e.search(q,d,null,{board:'eggs',minSharedJobs:1}).items[0].player.key,'d');
  assert.equal(e.search(q,d,null,{board:'rate'}).items[0].rate,100);
  const filtered=e.search('本期'+q,d,'shift-1',{board:'kills'});
  assert.equal(filtered.items[0].count,3);
  assert.equal(filtered.spec.scope,'current_shift');
  const {before,after}=filtered.spec.resolve;
  assert.equal(e.search(before+'@#a '+after,d,'shift-1').summary.sampleCount,3);
  assert.equal(e.search('本期队友场均击杀',d,'shift-1').items[0].count,3);
  for (const j of d.jobs) if(j.players[1].key==='a') j.rule='TEAM_CONTEST';
  assert.equal(e.search(q,d).items[0].count,10);
  assert.ok(!e.search(q,d,null,{board:'kills'}).items.some(r=>r.player.key==='a'));
  assert.equal(e.search('竞赛队友场均击杀',d).items[0].count,10);
});

test('which teammate has the highest clear rate ranks shared jobs, never the overall rate or frequency', () => {
  const e = createEngine(), data = teammateRatesArchive();
  for (const query of ['和哪个队友的通过率最高','跟谁一起打胜率最高？','我和谁的通关率最高','胜率最高的队友是谁','队友通过率排行']) {
    const result = e.search(query,data);
    assert.equal(result.kind,'teammates',query);
    assert.equal(result.spec.minSharedJobs,3);
    assert.equal(result.summary.eligibleCount,6);
    assert.equal(result.summary.value,100);
    assert.deepEqual(Array.from(result.items,r=>[r.rank,r.player.key,r.clears,r.count]),[
      [1,'c',3,3],[2,'b',5,6],[3,'e',4,6],[3,'f',2,3],[5,'a',5,10]
    ],query);
    assert.equal(result.items[4].rate,50);
  }
  assert.equal(e.search('队友胜率前2名',data).items.length,2);
  assert.equal(e.search('跟谁通过率最低',data).items[0].player.key,'g');
  assert.equal(e.search('和我一起次数最多的队友是谁',data).items[0].player.key,'a');
  assert.equal(e.search('通过率最高',data).spec.operation,'win_rate');
  assert.equal(e.search('和@旧名d一起的胜率',data).summary.sampleCount,2);
  assert.equal(e.search('和旧名d一起的通过率',data).summary.sampleCount,2);
  assert.equal(e.search('和没有这人一起的通过率',data).status,'unknown_teammate');
  assert.equal(e.search('和没有这人的通过率',data).status,'unknown_teammate');
});

test('teammate rate minimum is evaluated after shift and other filters, with explicit ties and no global fallback', () => {
  const e=createEngine(), data=teammateRatesArchive(), query='和哪个队友的通过率最高';
  const ranked=(n,scope='')=>e.search(scope+query,data,'shift-1',{minSharedJobs:n});
  assert.equal(ranked(5).items[0].player.key,'b');
  assert.equal(ranked(1).summary.tieCount,23); // Includes the 21 single-job wins.
  assert.deepEqual(Array.from(ranked(1).items.slice(0,2),r=>r.player.key),['c','d']);
  assert.equal(ranked(3,'本期').summary.tieCount,4);
  const none=ranked(5,'本期');
  assert.equal(none.status,'no_matches');
  assert.equal(none.summary,null);
  assert.match(none.message,/5 场/);
  assert.equal(ranked(3,'上一期').items[0].count,3);
  assert.equal(ranked(3,'上一期').items[0].player.key,'b');
  assert.equal(ranked(3,'鲑坝').status,'no_matches');
  const kingData = rankingArchive();
  kingData.jobs.forEach((j,i)=>{j.king={name:'横纲',clear:i>=6}});
  const king=e.search('本期破船和谁打横纲胜率最高',kingData,'shift-1');
  assert.equal(king.items[0].player.key,'e');
  assert.equal(king.items[0].clears,3);
  assert.equal(king.items[0].count,3);
  const {before,after}=king.spec.resolve;
  const detail=e.search(before+'@#e '+after,kingData,'shift-1');
  assert.equal(detail.spec.scope,'current_shift');
  assert.equal(detail.spec.filters.stage,'漂浮落难船');
  assert.equal(detail.summary.kingBattle,true);
  assert.equal(detail.summary.value,king.items[0].rate);
});

test('most frequent teammates count each ID once per valid job, support filters and preserve ties', () => {
  const e=createEngine(),d=sharedArchive();
  for (const q of ['和我一起次数最多的队友是谁','谁和我一起打得最多','我最常和谁组队','跟我一起打工场次最多的是谁']) {
    const r=e.search(q,d);
    assert.equal(r.kind,'teammates',q);
    assert.equal(r.items.length,11); // One leader and ten teammates tied for second.
    assert.ok(r.items.slice(1).every(row=>row.rank===2&&row.count===1));
    assert.equal(r.items[0].player.name,'小明');
    assert.equal(r.items[0].player.key,'a');
    assert.equal(r.items[0].count,2);
    assert.equal(r.items[0].rate,50);
  }
  const current=e.search('本期和我一起次数最多的队友是谁',d,'shift-1');
  assert.equal(current.summary.tieCount,9);
  assert.ok(current.items.every(row=>row.rank===1&&row.count===1));
  assert.equal(e.search('队友同场排行前2名',d).items.length,11);
  d.jobs[2].players[2].key='a';
  d.jobs[2].players[3].key='a';
  const dup=e.search('队友同场排行',{jobs:[...d.jobs]});
  assert.equal(dup.items[0].count,3);
  assert.equal(dup.items.some(row=>row.player.key==='me-key'),false);
});

test('short, reserved and duplicate names keep distinct, round-trippable identity labels', () => {
  const e=createEngine();
  const jobs=Array.from({length:18},(_,i)=>[1,2,3].map(round=>makeJob({id:i+'-'+round,
    teammate:{name:i===17?'鱼':i===16?'本期':'鱼'+(i%2),key:'key-000'+i,appearance:{nameId:'5555'},eggs:i}}))).flat();
  const data={jobs};
  assert.equal(e.suggest('@',data).length,12);
  assert.equal(e.suggest('@鱼',data)[0].player.key,'key-00017');
  assert.equal(e.search('鱼的场均搬蛋',data).summary.value,17);
  assert.equal(e.search('@本期的场均搬蛋',data).spec.scope,'all');
  assert.equal(e.parseQuery('本期平均分',data).scope,'current_shift');
  const same=e.suggest('@鱼0',data);
  assert.equal(same.length,8);
  for (const option of same) {
    assert.equal(e.search(option.insertText+'的场均搬蛋',data).spec.player.key,option.player.key);
  }
});

test('guide names and dates use the same vocabulary as search and pick up imported names', () => {
  const ctx = vm.createContext({window:{SalmonidAliasText:aliasText}});
  for (const file of ['i18n-catalog','reference-i18n','i18n','search-engine']) {
    vm.runInContext(distSource(file + '.js'), ctx);
  }
  const {SalmonSearchEngine:e, SalmonI18n:i18n} = ctx.window;
  const data = {jobs:[]}, guide = e.guideVocabulary(data);
  const types = {boss:'bosses', king:'kings', stage:'stages', weapon:'weapons', special:'specials', family:'weaponFamilies'};
  for (const [type, key] of Object.entries(types)) {
    const all = guide.names(type);
    assert.deepEqual(Array.from(all, item => item.canonical), Object.keys(e.ALIASES[key]));
    for (const {canonical, nickname} of all) {
      if (nickname) assert.ok(e.ALIASES[key][canonical].includes(nickname));
      const query = type === 'boss' ? `击杀${canonical}最多` : `用${canonical}的场次`;
      assert.equal(e.parseQuery(query, data).filters[type === 'family' ? 'weapon' : type], canonical, query);
    }
  }
  assert.deepEqual([...guide.dates], ['今天','昨天','前天','本周','上周']);
  assert.deepEqual([...guide.evenings], ['今晚','昨晚']);
  for (const date of [...guide.dates, ...guide.evenings]) {
    assert.equal(e.parseQuery(date + '胜率', data).period.name, date);
  }
  for (const grade of guide.grades) assert.equal(e.parseQuery(grade + '胜率', data).filters.grade, grade);
  for (const lang of ['zh-TW','en','ja']) {
    i18n.set(lang);
    for (const item of guide.names('boss')) {
      assert.equal(e.parseQuery(`击杀${item.insertText}最多`, data).filters.boss, item.canonical);
    }
  }
  const imported = {jobs:[makeJob({stage:{name:'新导入的场地'}})]};
  assert.ok(e.guideVocabulary(imported).names('stage').some(item => item.canonical === '新导入的场地'));
  assert.ok(!guide.names('stage').some(item => item.canonical === '新导入的场地'));
});

test('completion replaces only the term at the caret and uses the current archive', () => {
  const engine = createEngine();
  const data = sampleData();
  const replace = (text, caret) => {
    const item = engine.suggest(text,data,caret)[0];
    return text.slice(0,item.start) + item.insertText + text.slice(item.end);
  };
  assert.equal(replace('本期用熊滚击倒垃最多','本期用熊滚击倒垃'.length),'本期用熊滚击倒垫肩飞鱼最多');
  assert.equal(replace('打横纲时击倒高塔鱼最多','打横纲时击倒高塔'.length),'打横纲时击倒高塔鱼最多');
  assert.equal(replace('用４Ｋ胜率',3),'用公升4K胜率');
  assert.equal(replace('用小绿的场次',3),'用斯普拉射击枪的场次');
  assert.equal(replace('2场用熊伞',5),'2场用熊先生印章防空伞');
  const bears = engine.suggest('用熊',data);
  assert.equal(bears.filter(x=>x.type==='weapon').length,8);
  assert.ok(bears.some(x=>x.type==='family' && x.canonical==='熊武器'));
  assert.equal(engine.suggest('击倒垃圾',data)[0].alias,'垃圾桶');
  assert.equal(engine.suggest('打胖子',data)[0].canonical,'横纲');
  assert.equal(engine.suggest('用螃',data)[0].type,'special');
  assert.ok(engine.suggest('用滚',data).some(i=>i.canonical==='碳纤维滚筒'));
  for(const text of ['','本期平均分','危险度大于52','搬蛋最高','击倒高塔鱼最多','阿明']) {
    assert.equal(engine.suggest(text,data).length,0,text);
  }
  const imported = {jobs:[makeJob({me:{weapons:[{name:'测试新武器'}]}})]};
  assert.equal(engine.suggest('用测试新',imported)[0].insertText,'测试新武器');
  assert.ok(!engine.suggest('用测试新',data).some(i=>i.canonical==='测试新武器'));
});

test('nicknames and completed equipment names match the same job, without merging distinct weapons', () => {
  const ctx = vm.createContext({window:{SalmonidAliasText:aliasText}});
  for (const name of ['i18n-catalog','search-engine']) vm.runInContext(distSource(name+'.js'),ctx);
  const engine = ctx.window.SalmonSearchEngine;
  const jobs = ['熊先生印章滚筒','Grizzco Roller','熊先生印章防空伞','快速爆破枪','快速爆破枪 精英']
    .map(name=>makeJob({id:name,me:{weapons:[{name}],special:{name:'Booyah Bomb'}}}));
  const find = text=>ids(engine.search(text,{jobs})).sort();
  const rollers = ['熊先生印章滚筒','Grizzco Roller'].sort();
  assert.deepEqual(find('用熊滚杀垃圾桶最多'),rollers);
  assert.deepEqual(find('用熊先生印章滚筒杀垫肩飞鱼最多'),rollers);
  assert.deepEqual(find('熊滚元气弹的场次'),rollers);
  assert.deepEqual(find('用熊伞的场次'),['熊先生印章防空伞']);
  assert.deepEqual(find('用快泡的场次'),['快速爆破枪']);
  assert.equal(engine.parseQuery('危险度大于52胜率',{jobs}).filters.weapon,null);
  assert.equal(engine.parseQuery('搬蛋前52场',{jobs}).filters.weapon,null);
});

function resultRenderer(engine){
  const window={SalmonSearchEngine:engine,addEventListener(){}};
  vm.runInNewContext(distSource('search.js'),{window,document:{addEventListener(){}}});
  return window.SalmonSearch.renderResult;
}

test('weapon queries match the requested player’s actual wave slots and keep the entire job’s defeats',()=>{
  const e=createEngine(),render=resultRenderer(e);
  const gun='桶装旋转枪';
  const slots=(...names)=>names.map(name=>({name}));
  const mate={key:'p',name:'小林',me:false,weapons:slots('新叶射击枪',gun,'斯普拉滚筒'),kills:25};
  const d={shifts:[{id:'shift-1',weapons:slots(gun)}],jobs:[
    makeJob({id:'mine',me:{kills:28,weapons:slots(gun,'熊先生印章机动枪','灭熄FF')},teammate:{...mate,weapons:[]}}),
    makeJob({id:'theirs',me:{kills:35},teammate:mate}),
    makeJob({id:'pool',me:{kills:41},teammate:{...mate,weapons:[]}})
  ]};
  const r=e.search(gun+'击杀',d);
  assert.deepEqual(ids(r),['mine']);
  assert.equal(r.summary.value,28);
  assert.match(r.message,/1 场中，个人击杀最高为 28 只/);
  const html=render(r);
  assert.match(html,/你至少有一波拿到「桶装旋转枪」/);
  assert.match(html,/仅列在排班武器表中不计/);
  assert.match(html,/NSO 只提供整场击杀数，无法按波次或具体武器拆分/);
  assert.match(html,/第 1 波拿到「桶装旋转枪」/);
  assert.match(html,/整场击杀<.*>28 只</);
  const other=e.search('@小林用中加击杀最多',d);
  assert.deepEqual(ids(other),['theirs']);
  assert.equal(other.summary.value,25);
  assert.match(render(other),/该队友至少有一波拿到/);
  assert.match(render(other),/第 2 波拿到「桶装旋转枪」/);
  const compare=e.search('我和@小林用中加谁击杀更多',d);
  assert.equal(compare.summary.rows[0].me,28);
  assert.match(render(compare),/只看你至少有一波拿到/);
  assert.doesNotMatch(render(e.search('击杀最多',d)),/search-weapon-scope|search-weapon-waves|search-job-total/);
  assert.match(render(e.search('赞气弹击杀最多',d)),/获配的特殊武器「赞气弹」筛选，无需实际发动/);
  for(const q of ['中加的场次','中加平均击杀','中加杀高塔鱼最多','中加团队击杀前3场','中加胜率']){
    const result=e.search(q,d);
    assert.equal(result.matchedCount,1,q);
    assert.match(render(result),/第 1 波拿到「桶装旋转枪」/,q);
    assert.match(render(result),/无法按波次或具体武器拆分/,q);
  }
});

test('assignment labels distinguish Xtrawaves, contest waves, repeated slots and incomplete imports',()=>{
  const e=createEngine(),render=resultRenderer(e);
  const jobs=['BIG_RUN','TEAM_CONTEST'].map((rule,index)=>{
    const waves=Array.from({length:4+index},(_,i)=>({number:i+1}));
    const weapons=waves.map(w=>({name:w.number>3?'斯普拉滚筒':'斯普拉射击枪'}));
    return makeJob({id:rule,rule,waves,me:{weapons}});
  });
  const result=e.search('滚筒击杀最多',{jobs});
  assert.equal(result.kind,'grouped');
  const html=render(result);
  assert.equal(html.match(/search-weapon-scope/g).length,1);
  for(const label of ['头目加赛','第 4 波','第 5 波']){
    assert.ok(html.includes(label+'拿到「斯普拉滚筒」'),label);
  }
  const incomplete=makeJob({me:{weapons:[{name:'斯普拉滚筒'}]}});
  const partial=render(e.search('滚筒最多击杀',{jobs:[incomplete]}));
  assert.match(partial,/分配到「斯普拉滚筒」/);
  assert.doesNotMatch(partial,/第 1 波拿到/);
});

test('Salmonid nickname initials work with an old server and the loaded dictionary overrides all defaults',()=>{
  const ctx=vm.createContext({window:{}});
  vm.runInContext(distSource('search-engine.js'),ctx);
  const legacy=ctx.window.SalmonSearchEngine,d={jobs:[]};
  assert.equal(legacy.suggest('车',d)[0].canonical,'铁板鱼');
  for(const [alias,canonical] of [['竖纲','辰龙'],['嘴纲','巨颚'],['伞鱼','蝙蝠鱼'],['塔鱼','高塔鱼']]){
    assert.equal(legacy.suggest(alias,d)[0].canonical,canonical);
  }
  assert.equal(legacy.suggest('胖子',d).length,0);
  assert.equal(legacy.suggest('击杀垃',d)[0].canonical,'垫肩飞鱼');
  assert.equal(legacy.suggest('伞',d)[0].canonical,'蝙蝠鱼');
  assert.equal(legacy.suggest('用伞',d)[0].type,'family');
  assert.equal(legacy.suggest('击杀伞',d)[0].canonical,'蝙蝠鱼');
  assert.equal(legacy.suggest('在塔',d)[0].type,'stage');
  assert.equal(legacy.suggest('翻车',d).length,0);
  const custom=createEngine({aliases:'铁板鱼=车、铲车\n高塔鱼=高楼、烟囱\n横纲=拳手、胖子'});
  for(const [prefix,canonical] of [['车','铁板鱼'],['铲','铁板鱼'],['高','高塔鱼'],['烟','高塔鱼'],['拳','横纲'],['胖','横纲']]){
    const top=custom.suggest('我击杀'+prefix,d)[0];
    assert.equal(top.canonical,canonical,prefix);
    assert.equal(top.start,3);
    assert.equal(top.end,4);
    assert.equal(top.insertText,canonical);
  }
  assert.equal(custom.suggest('垃圾',d).length,0);
  assert.equal(createEngine({aliases:''}).suggest('车',d).length,0);
});

test('weapon families match full NSO names, but a full name or Grizzco shorthand stays specific', () => {
  const engine = createEngine();
  const jobs = ['斯普拉滚筒', '碳纤维滚筒', '熊先生印章滚筒', 'Carbon Roller', 'ダイナモローラー', '斯普拉射击枪']
    .map(name => makeJob({id: name, me: { weapons: [{name}] }}));
  const find = text => ids(engine.search(text, { jobs })).sort();
  assert.deepEqual(find('用滚筒的场次'), jobs.slice(0, 5).map(j => j.id).sort());
  assert.deepEqual(find('用斯普拉滚筒的场次'), ['斯普拉滚筒']);
  assert.deepEqual(find('用熊滚的场次'), ['熊先生印章滚筒']);
});

test('preferred slang is consistent between the guide, suggestions and typed searches', () => {
  const e = createEngine(), d = {jobs:[]};
  const expected = {
    stage: {新卷堡:'卷堡', 麦年海洋发电所:'发电所', 生筋子系统交流道遗址:'大马路', 时不知鲑烟熏工房:'工坊', 蛮颓大巨蛋:'巨蛋'},
    weapon: {
      '.52加仑':'52', '.96加仑':'96', 喷射清洁枪:'蓝管', 'N-ZAP85':'85', 窄域标记枪:'针管',
      太空射击枪:'大绿', 开瓶喷泉枪:'香槟', 碳纤维滚筒:'碳刷', 宽滚筒:'宽刷', 电动马达滚筒:'重刷',
      可变式滚筒:'钢笔', '14式竹筒枪·甲':'竹狙', 高压油管枪:'油管', 满溢泡澡泼桶:'浴缸', 爆炸泼桶:'重桶',
      溅镀枪:'牙刷', 双重清洁枪:'红双', '四重弹跳手枪 黑':'四滚', 开尔文525:'525', 特工配件:'间谍伞',
      '24式可替换伞·甲':'竹伞', 'S-BLAST92':'92', 巴勃罗:'小巴', 邦普V:'重弓', 三发猎鱼弓:'长弓', '巨齿刮水刀 薄荷':'牙膏'
    },
    special: {喷射背包:'飞机'}
  };
  for (const [type, names] of Object.entries(expected)) {
    const guide = new Map(e.guideVocabulary(d).names(type).map(item=>[item.canonical,item.nickname]));
    for (const [name,alias] of Object.entries(names)) {
      assert.equal(guide.get(name),alias,name);
      assert.equal(e.suggest(name,d)[0].alias,alias,name);
      assert.equal(e.suggest(alias,d)[0].canonical,name,alias);
      assert.equal(e.parseQuery(alias+'胜率',d).filters[type],name,alias);
    }
  }
  const custom = createEngine({aliases:'炸弹鱼=大绿帽、绿帽'});
  assert.equal(custom.parseQuery('击倒大绿帽最多',d).filters.weapon,null);
  for (const q of ['用大绿击倒大绿帽最多','击倒大绿帽最多的场次用大绿']) {
    const f = custom.parseQuery(q,d).filters;
    assert.equal(f.boss,'炸弹鱼');
    assert.equal(f.weapon,'太空射击枪');
  }
  assert.equal(e.parseQuery('紅雙胜率',d).filters.weapon,'双重清洁枪');
  assert.ok(!e.suggest('红双',d).some(item=>item.canonical==='溅镀枪'));
  assert.equal(e.parseQuery('三弓',d).filters.weapon,null);
  assert.equal(e.suggest('三弓',d).length,0);
  assert.equal(e.suggest('五弓',d)[0].canonical,'邦普V');
  for (const q of ['危险度85胜率','危险度大于92','第52场','搬蛋前85','击杀前92场']) {
    assert.equal(e.parseQuery(q,d).filters.weapon,null,q);
  }
});

test('each saved main weapon matches its handbook class, including localized forms and Grizzco overlap', () => {
  const ctx = vm.createContext({window:{}});
  for (const name of ['i18n-catalog','reference-i18n','i18n','reference-data','search-engine']) {
    vm.runInContext(distSource(name+'.js'),ctx);
  }
  const {SalmonReferenceData:ref, SalmonSearchEngine:e, SalmonI18n:i18n} = ctx.window;
  const classes = Array.from(ref.weapons).filter(group=>group.name!=='Miscellaneous');
  const names = classes.flatMap(group=>group.rows.map(row=>row[0]));
  const jobs = names.map(name=>makeJob({id:name,me:{weapons:[{name}]}}));
  const data = {jobs};
  const guide = e.guideVocabulary(data);
  assert.equal(guide.names('family').length, classes.length+1);
  for (const group of classes) {
    const r=e.search('用'+group.name+'的场次',data);
    const matched=jobs.filter(j=>e.weaponAssignments(j,r.spec).length).map(j=>j.id);
    assert.deepEqual(matched, Array.from(group.rows,row=>row[0]), group.name);
    assert.equal(r.matchedCount,matched.length,group.name);
    const options=e.suggest(group.name,data).filter(item=>item.type==='weapon');
    assert.equal(options.length,group.rows.length,group.name);
  }
  const bears = e.search('用熊武器的场次',data);
  assert.equal(bears.matchedCount,8);
  assert.deepEqual(ids(bears).sort(),names.filter(n=>n.startsWith('Grizzco ')).sort());
  for (const lang of ['zh-TW','en','ja']) {
    i18n.set(lang);
    for (const item of guide.names('family')) {
      assert.equal(e.parseQuery(item.insertText+'胜率',data).filters.weapon,item.canonical,item.insertText);
    }
  }
});

test('weapon class queries count jobs once and never consume more specific names or Salmonid aliases', () => {
  const e=createEngine(), slots=(...names)=>names.map(name=>({name}));
  const d={jobs:[
    makeJob({id:'slosh',me:{weapons:slots('熊先生印章泼桶','满溢泡澡泼桶','墨瀑淋')}}),
    makeJob({id:'splatling',me:{weapons:slots('桶装旋转枪','审查者','圆珠笔')}}),
    makeJob({id:'blaster',me:{weapons:slots('S-BLAST92')}}),
    makeJob({id:'dual',me:{weapons:slots('四重弹跳手枪 黑')}}),
    makeJob({id:'charger',me:{weapons:slots('公升4K')}})
  ]};
  d.jobs[1].players[1].weapons=slots('熊先生印章泼桶');
  for (const [alias,id] of [['桶','slosh'],['双枪','dual'],['泡','blaster'],['狙','charger'],['加特林','splatling'],['熊武器','slosh']]) {
    const item=e.suggest('用'+alias,d)[0];
    assert.equal(item.type,'family',alias);
    const result=e.search('用'+alias+'的场次',d);
    assert.deepEqual(ids(result),[id],alias);
    assert.ok(result.tags.includes('武器类别：'+item.canonical));
  }
  const buckets = Array.from(e.suggest('用桶',d),x=>x.canonical);
  assert.ok(buckets.indexOf('墨瀑淋')>0 && buckets.indexOf('墨瀑淋')<buckets.indexOf('桶装旋转枪'));
  assert.ok(e.suggest('用加特林',d).some(x=>x.canonical==='圆珠笔'));
  assert.equal(e.suggest('熊武器',d).filter(x=>x.type==='weapon').length,8);
  assert.equal(e.search('打垃圾桶最多',d).spec.filters.weapon,null);
  assert.equal(e.search('用桶打垃圾桶最多',d).spec.filters.boss,'垫肩飞鱼');
  assert.equal(e.search('用泡泡桶的场次',d).spec.filters.weapon,'满溢泡澡泼桶');
  assert.equal(e.search('用桶装的场次',d).spec.filters.weapon,'桶装旋转枪');
  assert.deepEqual(ids(e.search('@阿明用桶的场次',d)),['splatling']);
  assert.deepEqual(Array.from(e.weaponAssignments(d.jobs[0],e.parseQuery('桶',d)),a=>a.wave),[1,2,3]);
});

test('record lists, personal bests and current shift do not override one another', () => {
  const engine = createEngine(), data = sampleData();
  const list = engine.search('本期记录', data, 'shift-1');
  assert.equal(list.kind, 'list');
  assert.ok(list.items.every(item => item.job.shift === 'shift-1'));
  for (const text of ['搬蛋记录', '全部历史记录', '本期搬蛋列表', '头目战记录']) {
    assert.equal(engine.search(text, data, 'shift-1').kind, 'list', text);
  }
  const [first] = engine.search('搬蛋记录', data).items;
  assert.equal(first.value, first.job.players[0].eggs);
  for (const text of ['个人单场搬蛋纪录', '搬蛋最高记录']) {
    assert.equal(engine.search(text, data).spec.operation, 'max');
  }
});

test('king battle rates use the EX result and distinguish the target of a defeat verb', () => {
  const engine = createEngine();
  const jobs = [false, false, true].map((clear, i) => makeJob({
    id: 'king-' + i, king: {name: i === 2 ? '辰龙' : '横纲', clear},
    bosses: [{name: '高塔鱼', appeared: 9, me: i + 2, team: 6}]
  }));
  const data = {jobs: [...jobs, makeJob()]};
  for (const text of ['横纲胜率', '横纲讨伐率', '横纲击倒率']) {
    const r = engine.search(text, data);
    assert.equal(r.summary.rate, 0, text);
    assert.equal(r.summary.fails, 2);
    assert.equal(r.summary.label, '头目击倒率');
    assert.equal(r.summary.avgWaves, null);
  }
  const kings = engine.search('头目战胜率', data);
  assert.equal(kings.summary.clears, 1);
  assert.equal(kings.summary.total, 3);
  assert.equal(engine.search('胜率', data).summary.rate, 100);
  const most = engine.search('打横纲时击倒高塔鱼最多', data);
  assert.equal(most.spec.filters.kingClear, null);
  assert.deepEqual(ids(most), ['king-1']);
  assert.deepEqual(ids(engine.search('击倒辰龙时击倒高塔鱼最多', data)), ['king-2']);
  assert.equal(engine.parseQuery('未击倒横纲的场次', data).filters.kingClear, false);
});

test('cross-rank averages weight every job on the score chart scale while sums stay grouped', () => {
  const engine = createEngine();
  const data = {jobs: [
    makeJob({id:'low', gradeId:7, grade:'达人+3', gradePoint:99}),
    makeJob({id:'high', gradeId:8, grade:'传说', gradePoint:40}),
    makeJob({id:'high2', gradeId:8, grade:'传说', gradePoint:60})
  ]};
  for (const text of ['平均段位分数','段位分数合计']) {
    const {summary} = engine.search(text, data);
    const avg = text === '平均段位分数';
    assert.equal(summary.value, avg ? 33 : null);
    assert.equal(summary.avg, avg ? 33 : null);
    assert.equal(summary.displayValue, avg ? '传说 33' : '按段位分别统计');
    assert.equal(summary.sum, null);
    assert.equal(summary.minDisplay, '达人+3 99');
    assert.equal(summary.maxDisplay, '传说 60');
    assert.deepEqual(Array.from(summary.gradeGroups, g => [g.grade, g.count, g.avg, g.sum]),
      [['达人+3',1,99,99], ['传说',2,50,100]]);
  }
  const same = engine.search('传说平均段位分数', data).summary;
  assert.equal(same.avg, 50);
  assert.equal(same.minDisplay, '传说 40');
  assert.equal(same.maxDisplay, '传说 60');
});

test('average grade matches the chart across promotion, demotion, skipped ranks and high EVP scores', () => {
  const context = vm.createContext({window:{SalmonidAliasText:aliasText}});
  vm.runInContext(distSource('grade-chart.js'), context);
  for (const withGradeChart of [true, false]) {
    const engine = createEngine({withGradeChart});
    for (const [scores, grade, point] of [
      [[[7,80],[8,60]], '传说', 20],
      [[[8,20],[7,80]], '传说', 0],
      [[[7,60],[8,10]], '达人+3', 85],
      [[[7,99],[8,40]], '传说', 19.5],
      [[[4,60],[8,40]], '达人+2', 50],
      [[[0,0],[1,0]], '新手', 50],
      [[[7,80],[8,999]], '传说', 489.5],
      [[[8,999],[8,999]], '传说', 999]
    ]) {
      const jobs = scores.map(([gradeId, gradePoint], i) =>
        makeJob({id:String(i), gradeId, grade:'本地化名称', gradePoint}));
      const before = JSON.stringify(jobs);
      const chart = context.window.SalmonGradeChart.model(jobs);
      const mean = chart.points.reduce((s,p) => s + p.coordinate, 0) / jobs.length;
      const result = engine.search('平均分', {jobs});
      assert.equal(result.summary.avgGrade, grade);
      assert.equal(result.summary.avg, point);
      assert.equal(result.summary.value, point);
      assert.equal(result.summary.displayValue, grade + ' ' + point);
      assert.equal(result.summary.avg + (chart.mixed ? 100 * Math.min(8,Math.floor(mean / 100)) : 0), mean);
      assert.doesNotMatch(result.message,/分开统计/);
      assert.equal(JSON.stringify(jobs),before);
    }
  }
});

test('current shift average ignores gaps and invalid ranks, recognizes imported grade names', () => {
  const data = {jobs:[
    makeJob({id:'a',gradeId:null,grade:'たつじん＋３',gradePoint:80}),
    makeJob({id:'b',gradeId:null,grade:'Eggsecutive VP',gradePoint:60}),
    makeJob({id:'c',gradeId:null,grade:'未知',gradePoint:99}),
    makeJob({id:'d',gradePoint:1000}),
    makeJob({id:'e',gradeId:7,grade:'达人+3',gradePoint:101}),
    makeJob({id:'f',gradePoint:null}),
    makeJob({id:'g',gradePoint:900,interrupted:true}),
    makeJob({id:'h',gradePoint:200,shift:'shift-2'})
  ]};
  const engine = createEngine();
  for (const q of ['本期平均分','本期平均段位分数','当前排班场均分','Current shift average rank points','今シフトの平均評価ポイント']) {
    const result = engine.search(q,data,'shift-1');
    assert.equal(result.summary.displayValue,'传说 20');
    assert.equal(result.summary.sampleCount,2);
    assert.equal(result.summary.bestJob.id,'b');
  }
  assert.equal(engine.search('平均分',data).summary.displayValue,'传说 80');
  assert.equal(engine.search('达人3平均分',data).summary.displayValue,'达人+3 80');
  assert.equal(engine.search('本期平均分',data,'shift-2').summary.displayValue,'传说 200');
  assert.equal(engine.search('平均分',{jobs:data.jobs.slice(2,7)}).status,'no_matches');
});

test('hazard comparisons preserve strictness, decimal endpoints and both sides of a range', () => {
  const engine = createEngine();
  const data = { jobs: [199.9,200,200.1,225,250,null].map((hazard,i) => makeJob({id:String(i),hazard})) };
  for (const [tokens, expected] of [
    [['大于','超过','高于','>'],3], [['小于','低于','<'],1],
    [['大于等于','不少于','不低于','>=','≥'],4], [['小于等于','不超过','不高于','<=','≤'],2],
    [['等于','='],1]
  ]) {
    for (const op of tokens) {
      const r = engine.search('危险度' + op + '200%胜率', data);
      assert.equal(r.summary.sampleCount, expected, op);
    }
  }
  assert.deepEqual(ids(engine.search('危险度大于200.1且小于250的场次', data)), ['3']);
  assert.deepEqual(ids(engine.search('危险度200%以上且低于200.1%的场次', data)), ['1']);
  assert.ok(engine.search('危险度大于200胜率', data).tags.includes('危险度 > 200%'));
  assert.equal(engine.search('危险度低于0胜率', data).status, 'no_matches');
});

test('custom one-to-many names feed search, completions and guide without overriding failure cues',()=>{
  const aliases = '# 说明\r\n铁板鱼 = 车、推土车, 撞撞，车、\r\n横纲 = 一哥、二哥\n垫肩飞鱼 = ';
  const e=createEngine({aliases}), d={jobs:[]};
  const terms=e.ALIASES.bosses['铁板鱼'];
  assert.equal(terms.filter(x=>x==='车').length,1);
  assert.ok(!terms.includes('')&&!e.ALIASES.bosses['垫肩飞鱼'].includes('垃圾桶'));
  for(const term of ['车','推土车','撞撞','铁板鱼']){
    assert.equal(e.suggest('杀'+term,d)[0].canonical,'铁板鱼');
    assert.equal(e.parseQuery('杀'+term+'最多',d).filters.boss,'铁板鱼');
  }
  assert.equal(e.guideVocabulary(d).names('boss').find(x=>x.canonical==='铁板鱼').nickname,'车');
  assert.equal(e.suggest('打二哥',d)[0].canonical,'横纲');
  assert.equal(e.parseQuery('一哥胜率',d).filters.king,'横纲');
  assert.equal(e.parseQuery('击杀垫肩飞鱼最多',d).filters.boss,'垫肩飞鱼');
  assert.equal(e.suggest('三重龙卷风翻车',d).length,0);
  const failure=e.parseQuery('三重龙卷风翻车',d);
  assert.equal(failure.filters.boss,null);
  assert.equal(failure.filters.outcome,'fail');
});

function contestArchive() {
  return {shifts:[{id:'c',rule:'TEAM_CONTEST'},{id:'b',rule:'BIG_RUN'},{id:'r',rule:'REGULAR'}],jobs:[
    makeJob({id:'r1',shift:'r',me:{eggs:30,kills:13},eggs:86,kills:46}),
    makeJob({id:'b1',shift:'b',rule:'BIG_RUN',me:{eggs:30,kills:18},eggs:94,kills:50}),
    makeJob({id:'c1',shift:'c',rule:'TEAM_CONTEST',me:{eggs:45,kills:14},eggs:160,kills:75}),
    makeJob({id:'c2',shift:'c',rule:'TEAM_CONTEST',me:{eggs:36,kills:17},eggs:152,kills:64,clear:false,failedWave:5})
  ]};
}

test('three and five wave records have independent rankings, cutoff ties and aggregate bests',()=>{
  const e=createEngine(), d=contestArchive();
  for(const [query,expected] of [
    ['最大搬蛋',[30,45]],['最大击杀',[18,17]],['团队搬蛋最多',[94,160]],
    ['团队击杀最多',[50,75]],['击倒高塔鱼最多',[1,1]],['@阿明搬蛋最多',[20,20]]
  ]){
    const r=e.search(query,d);
    assert.equal(r.kind,'grouped',query);
    assert.deepEqual(Array.from(r.groups,g=>g.summary.value),expected);
    assert.equal(r.matchedCount,4);
  }
  const top=e.search('搬蛋前1场',d);
  assert.deepEqual(ids(top.groups[0]).sort(),['b1','r1']);
  assert.deepEqual(ids(top.groups[1]),['c1']);
  for(const query of ['平均搬蛋','合计搬蛋']){
    const r=e.search(query,d);
    assert.equal(r.summary.value,query.startsWith('平均')?35.25:141);
    assert.deepEqual(Array.from(r.summary.best,x=>x.job.players[0].eggs),[30,45]);
    assert.equal(r.summary.bestJob,null);
  }
  assert.equal(e.search('本期搬蛋最多',d,'c').kind,'ranking');
  assert.equal(e.search('团队打工竞赛搬蛋最多',d).summary.value,45);
  assert.equal(e.search('胜率',d).summary.waveCount,null);
  const rate=e.search('竞赛通过率',d).summary;
  assert.deepEqual([rate.waveCount,rate.avgWaves,rate.value],[5,4.5,50]);
  for(const query of ['团队竞赛第五波失败','第5波失败','W5翻车']){
    assert.deepEqual(ids(e.search(query,d)),['c2'],query);
  }
});

test('Eggstra Work comparisons require an explicit rule or a scoped contest shift, but co-play always counts',()=>{
  const d=contestArchive(),e=createEngine(),q='我和@阿明谁搬蛋更多';
  for(const query of [q,'我和@阿明谁击杀更多','我和@阿明谁红蛋更多','我和@阿明对比']){
    const r=e.search(query,d,'c');
    assert.equal(r.kind,'comparison');
    assert.equal(r.summary.sampleCount,2);
    assert.ok(r.tags.includes('对比已排除团队打工竞赛'));
  }
  assert.equal(e.search(q,d,'c').summary.rows[0].me,30);
  for(const r of [e.search('团队打工竞赛'+q,d,'r'),e.search('竞赛'+q,d),e.search('这期'+q,d,'c'),
    e.search(q,d,'c',{defaultScope:'current_shift'})]){
    assert.equal(r.summary.sampleCount,2);
    assert.equal(r.summary.rows[0].me,40.5);
    assert.ok(r.tags.includes('竞赛分工不同，个人数据仅供参考'));
  }
  assert.equal(e.search('我和@阿明同场次数',d).summary.value,4);
  assert.equal(e.search('和我一起次数最多的队友是谁',d).items[0].count,4);
  assert.equal(e.search('竞赛队友同场排行',d).items[0].count,2);
  assert.ok(e.suggest('@阿明',d).some(item=>item.player?.key==='mate-1'));
  const only={...d,jobs:d.jobs.slice(2)};
  const excluded=e.search(q,only,'c');
  assert.equal(excluded.status,'no_matches');
  assert.match(excluded.message,/团队打工竞赛/);
  assert.match(excluded.hint,/加上「竞赛」/);
  assert.equal(e.search('本期'+q,only,'c').summary.sampleCount,2);
});

test('one excluded job can have multiple reasons without inflating the total',()=>{
  const invalid={id:'invalid',shift:'c',supported:false,reasons:['结算字段不完整','波次字段不完整']};
  const d={...contestArchive(),chartJobs:[invalid],excluded:[invalid]};
  const r=createEngine().search('本期记录',d,'c');
  assert.equal(r.excludedCount,1);
  assert.deepEqual(JSON.parse(JSON.stringify(r.excludedReasons)),[
    {reason:'结算字段不完整',count:1,also:[{reason:'波次字段不完整',count:1}]}
  ]);
});

test('Big Run is a mode, and event and tide filters must match the same wave', () => {
  const engine = createEngine();
  const jobs = [
    makeJob({id:'a', rule:'BIG_RUN', waves:[{tide:'满潮',event:'普通'},{tide:'普通',event:'狂潮'}]}),
    makeJob({id:'b', clear:false, failedWave:1, waves:[{tide:'满潮',event:'狂潮'}]})
  ];
  for (const q of ['大型跑通过率', 'Big Run 胜率', 'ビッグラン胜率']) {
    const r = engine.search(q, {jobs});
    assert.equal(r.summary.rate, 100, q);
    assert.equal(r.matchedCount, 1);
    assert.equal(r.spec.filters.rule, 'BIG_RUN');
  }
  assert.equal(engine.search('常规打工通过率', {jobs}).summary.rate, 0);
  assert.equal(engine.search('大型跑通过率', {jobs:jobs.slice(1)}).status, 'no_matches');
  assert.deepEqual(ids(engine.search('满潮狂潮', {jobs})), ['b']);
  assert.equal(engine.search('大型跑满潮狂潮通过率', {jobs}).status, 'no_matches');
  const grill = engine.search('烤架鱼', sampleData());
  assert.equal(grill.kind, 'list');
  assert.equal(grill.spec.filters.event, '烤架鱼进发');
  assert.equal(grill.spec.filters.boss, null);
});


test('search scopes follow the selected overview shift and a written range overrides the switch', () => {
  const e=createEngine(), d=sampleData();
  d.shifts.push({id:'shift-3'});
  d.jobs.push(makeJob({id:'old',shift:'shift-3',eggs:73}));
  for(const q of ['这一期','这个排班的记录','当期胜率','本期平均分','這一期的記錄','今シフトの記録','current shift records']) {
    const r=e.search(q,d,'shift-2');
    assert.equal(r.spec.scope,'current_shift',q);
    assert.equal(r.spec.shiftId,'shift-2');
    assert.equal(r.matchedCount,2,q);
  }
  const options={defaultScope:'current_shift'};
  assert.equal(e.search('胜率',d,'shift-2',options).matchedCount,2);
  assert.equal(e.search('全部胜率',d,'shift-2',options).matchedCount,6);
  assert.equal(e.search('上一期胜率',d).matchedCount,2);
  for(const q of ['上一期','上期胜率','前一期的记录','上个排班平均分','previous shift records','前のシフトの記録']) {
    const r=e.search(q,d,'shift-2',options);
    assert.equal(r.spec.scope,'previous_shift',q);
    assert.equal(r.spec.shiftId,'shift-3');
    assert.equal(r.matchedCount,1,q);
    assert.ok(r.tags.includes('范围：上一期'));
  }
  for(const id of ['shift-3','deleted']) {
    const r=e.search('上一期胜率',d,id);
    assert.equal(r.status,'no_previous_shift');
    assert.equal(r.matchedCount,0);
    assert.equal(r.summary,null);
  }
  assert.equal(e.search('上一期和这一期胜率',d).status,'scope_conflict');
  assert.equal(e.search('今天和昨天胜率',d).status,'scope_conflict');
  assert.equal(e.search('没写任何条件',d,'shift-2',options).status,'unrecognized');
});

test('explicit dates use UTC+8 job starts, include the last day and never turn into numeric weapon filters',()=>{
  const e=createEngine(), now=Date.parse('2025-12-31T16:10:00Z');
  const times=['2026-12-04T15:59:59Z','2026-12-04T16:00:00Z','2026-12-05T15:59:59Z',
    '2026-12-05T16:00:00Z','2026-12-08T15:59:59.999Z','2026-12-08T16:00:00Z'];
  const jobs=times.map((time,i)=>makeJob({id:String(i),time,shift:i<3?'old':'new',me:{kills:i<3?12+i:40}}));
  const d={jobs,shifts:[{id:'new'},{id:'old'}],excluded:[
    {id:'gone',time:times[4],reasons:['波次字段不完整']},{id:'late',time:times[5]}]};
  const search=q=>e.search(q,d,'new',{now,defaultScope:'current_shift'});
  for (const day of ['12月5日','12月5号','12/05','2026-12-05','2026年12月5日','２０２６/１２/０５']){
    const r=search(day+' 击杀最多');
    assert.equal(r.spec.scope,'time_range',day);
    assert.equal(r.matchedCount,2,day);
    assert.equal(r.excludedCount,0);
    assert.equal(r.summary.value,14);
    assert.equal(r.spec.filters.weapon,null);
    assert.ok(r.tags.includes('2026-12-05 · UTC+8'));
  }
  for(const dates of ['12月5日至12月8日','12月5日到8日','12/05-12/08','12月5日～8日',
    '2026-12-05 ~ 2026-12-08','2026/12/5 － 2026/12/8','12/05–12/08','2026.12.05至2026.12.08',
    '12.5-12.8','12.05 ~ 12.08','12/5 to 12/8']){
    const r=search(dates);
    assert.deepEqual(ids(r),['4','3','2','1'],dates);
    assert.equal(r.excludedCount,1);
    assert.equal(r.totalCandidateJobs,5);
    assert.ok(r.tags.includes('2026-12-05 – 2026-12-08 · UTC+8'));
  }
  assert.deepEqual(ids(search('上一期12月5日至8日')),['2','1']);
  assert.equal(search('12月5日@阿明击杀最多').summary.value,10);
  assert.equal(search('@阿明12月5日平均击杀').summary.sampleCount,2);
  const ranking=search('12月5日至8日队友同场排行');
  assert.equal(ranking.items[0].count,4);
  assert.equal(search(ranking.spec.scopeText+'我和@阿明对比').summary.sampleCount,4);
  assert.equal(search('12月5日危险度大于149.5胜率').matchedCount,2);
  assert.equal(search('危险度大于12.5胜率').spec.filters.minHazard,12.5);
  assert.equal(search('喇叭镭射5.1ch胜率').spec.period,null);
  assert.equal(search('2026-12-05至2027-01-02胜率').matchedCount,5);
  assert.equal(search('2024年2月29日胜率').status,'no_matches');
  assert.equal(search('12月5日和昨天胜率').status,'scope_conflict');
  for(const q of ['2026-02-29','12月32日','2月30日','13/01','12月8日至5日','12月5日到','12月5日到12月','12.5-','2026-12','12月']){
    const r=search(q+'击杀最多');
    assert.equal(r.status,'invalid_date',q);
    assert.equal(r.summary,null);assert.equal(r.matchedCount,0);
    assert.equal(r.tags.length,0);
  }
});

test('two shifts back, exact IDs and picker suggestions never fall through to a different shift',()=>{
  const e=createEngine(),d=contestArchive();
  for(const s of d.shifts){
    s.start='2026-10-01T00:00:00Z';s.end='2026-10-03T00:00:00Z';s.stage={name:'鲑坝'};
  }
  for(const q of ['上上期','上上期击杀最多','上上期排班胜率','上上期的排班','上上个排班胜率','上上期队友同场排行','two shifts ago']){
    const r=e.search(q,d,'c');
    assert.equal(r.spec.shiftId,'r',q);assert.equal(r.matchedCount,1);
    assert.ok(r.tags.includes('范围：上上期'));
  }
  assert.equal(e.search('上上期击杀最多',d,'b').status,'no_previous_shift');
  assert.equal(e.search('上上期和上一期胜率',d,'c').status,'scope_conflict');
  for(const q of ['上上上期击杀最多','上两期胜率','上上周胜率','下下期搬蛋','前3期平均击杀','排班击杀最多']){
    const r=e.search(q,d,'c');
    assert.match(r.message,/选排班/,q);assert.equal(r.matchedCount,0);assert.equal(r.items.length,0);
  }
  const list=e.suggest('击杀最多排班',d);
  assert.deepEqual(Array.from(list,x=>x.shiftId),['c','b','r']);
  assert.equal(list[0].start,4);
  assert.match(list[0].insertText,/2026-10-01 08:00.*10-03 08:00.*团队打工竞赛.*鲑坝/);
  for(const q of ['当前排班','上期的排班','上上期排班']){
    assert.equal(e.suggest(q,d).some(x=>x.type==='shift'),false,q);
  }
  const options={defaultScope:'chosen_shift',pickedShiftId:'c'};
  const result=e.search('我和@阿明对比',d,'r',options);
  assert.equal(result.spec.scope,'chosen_shift');
  assert.equal(result.summary.sampleCount,2);
  assert.equal(result.summary.rows.find(row=>row.metric.key==='me.eggs').me,40.5);
  assert.deepEqual(ids(e.search('本期记录',d,'r',options)),['r1']);
  assert.equal(e.search('全部胜率',d,'r',options).matchedCount,4);
  assert.equal(e.search('2026-10-01胜率',d,'r',options).matchedCount,4);
  assert.equal(e.search('胜率',d,'r',{...options,pickedShiftId:'stale'}).status,'missing_shift');
});

test('evening and calendar windows use UTC+8, keep original numbering and count only in-window exclusions', () => {
  const e=createEngine();
  const options={now:Date.parse('2026-12-12T13:45:00Z'),defaultScope:'current_shift'};
  const times=[
    '2026-12-06T15:59:59Z','2026-12-06T16:00:00Z','2026-12-10T15:59:59Z',
    '2026-12-11T10:00:00Z','2026-12-11T15:59:59Z','2026-12-11T16:00:00Z',
    '2026-12-12T09:59:59Z','2026-12-12T10:00:00Z','2026-12-12T23:59:59+08:00',
    '2026-12-12T16:00:00Z'
  ];
  const jobs=times.map((time,i)=>makeJob({time,id:String(i),shift:i<8?'old':'current',clear:i!==8}));
  const d={jobs, shifts:[
    {id:'current',start:'2026-12-12T14:00:00Z',end:'2026-12-14T00:00:00Z',interrupted:6,excluded:3},
    {id:'old',start:'2026-12-11T00:00:00Z',end:'2026-12-12T14:00:00Z',interrupted:4}
  ],chartJobs:[
    {...jobs[8],index:12},{id:'out',shift:'current',interrupted:true,time:times[9]},
    {id:'in',shift:'current',interrupted:true,time:times[8]}
  ],excluded:[{id:'in',time:times[8]},{id:'bad',time:times[7]},{id:'outside',time:times[6]}]};
  const search=q=>e.search(q,d,'current',options);
  for(const q of ['今晚','今天晚上的记录','今晚的战绩','Tonight','今夜の記録']) {
    const r=search(q);
    assert.equal(r.spec.scope,'time_range',q);
    assert.deepEqual(ids(r),['8','7'],q);
    assert.equal(r.items[0].job.index,12);
    assert.equal(r.excludedCount,2);
    assert.equal(r.totalCandidateJobs,4);
    assert.ok(r.tags.includes('2026-12-12 18:00–24:00 · UTC+8'));
  }
  assert.equal(search('今晚胜率').summary.value,50);
  assert.deepEqual(ids(search('本期今晚')),['8']);
  assert.equal(search('上一期今晚胜率').summary.value,100);
  assert.equal(search('上一期今晚胜率').excludedCount,1);
  assert.deepEqual(ids(search('昨天晚上')),['4','3']);
  assert.deepEqual(ids(search('今天')),['8','7','6','5']);
  assert.deepEqual(ids(search('昨天')),['4','3']);
  assert.deepEqual(ids(search('前天')),['2']);
  assert.deepEqual(ids(search('上周')),['0']);
  assert.equal(search('本周胜率').matchedCount,9);
  const nextDay={now:Date.parse('2026-12-12T16:00:00Z')};
  assert.deepEqual(ids(e.search('昨晚',d,null,nextDay)),['8','7']);
  assert.equal(e.search('今晚',d,null,nextDay).status,'no_matches');
  assert.equal(e.search('今晚',d,null,nextDay).excludedCount,0);
});

test('time filters carry through teammate comparisons and never consume an explicit player name', () => {
  const d=sharedArchive(),e=createEngine();
  const r=e.search('上一期和我一起次数最多的队友是谁',d);
  assert.equal(r.spec.scopeText,'上一期');
  const next=e.search(r.spec.scopeText+'我和@#a 对比',d);
  assert.equal(next.kind,'comparison');
  assert.equal(next.summary.sampleCount,1);
  assert.equal(e.search('@旧名字上一期的场均搬蛋',d).summary.value,10);
  assert.equal(e.search('@小明#1001上一期的场均搬蛋',d).summary.value,10);
  const data={jobs:[makeJob({teammate:{key:'a',name:'今晚',eggs:17}})]};
  assert.equal(e.search('@今晚的场均搬蛋',data).summary.value,17);
  assert.equal(e.parseQuery('今晚的场均搬蛋',data).scope,'time_range');
});

test('real snapshot counts each exclusion once and uses the detail timeline for every search card', async t => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'salmon-search-scope-'));
  const app = await createApp({directory});
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await app.close(); rmSync(directory, {recursive:true, force:true}); });
  const first = fixture({id:'stop',rule:'BIG_RUN'}), good = fixture({id:'good'}), bad = fixture({id:'bad'});
  first.record.result.resultWave = -1;
  first.record.result.waveResults = [];
  good.record.result.playedTime = '2026-09-19T02:00:00Z';
  good.record.result.myResult.weapons = [{name:'碳纤维滚筒'}];
  bad.record.result.playedTime = '2026-09-19T03:00:00Z';
  delete bad.record.result.dangerRate;
  const g = first.summary.result.historyGroups.nodes[0];
  g.historyDetails.nodes = [bad,good,first].map(f => ({id:f.record.result.id}));
  g.playCount = 2;
  const other = fixture({id:'other',start:'2026-09-23T00:00:00Z'});
  const unsupported = fixture({id:'unsupported',rule:'UNKNOWN'});
  app.store.import([first.summary,first.record,good.record,bad.record,other.summary,other.record,unsupported.summary,unsupported.record]);
  const data = await (await fetch('http://127.0.0.1:' + app.server.address().port + '/api/data')).json();
  const engine = createEngine(), shift = data.shifts.find(s => s.rule === 'BIG_RUN');
  const job = data.jobs.find(j => j.shift === shift.id);
  assert.equal(job.index, 1);
  const detail = data.chartJobs.find(j => j.id === job.id);
  assert.equal(detail.index, 2);
  for (const query of ['本期记录','本期搬蛋最多','本期用滚筒的场次','本期胜率','本期平均击杀']) {
    const r = engine.search(query, data, shift.id);
    assert.equal(r.matchedCount, 1, query);
    assert.equal(r.totalCandidateJobs, 3);
    assert.equal(r.excludedCount, 2);
    assert.deepEqual(Array.from(r.excludedReasons,a=>[a.reason,a.count]).sort(),[
      ['对局中断：没有波次结算，不计入统计',1],['结算字段不完整',1]
    ]);
    const card = r.items[0]?.job ?? r.summary.recentJobs[0];
    assert.equal(card.id, detail.id);
    assert.equal(card.index, detail.index);
    if (r.summary.bestJob) assert.equal(r.summary.bestJob.index, detail.index);
  }
  const all = engine.search('搬蛋记录', data);
  assert.equal(all.excludedCount, 3);
  assert.equal(all.excludedReasons.find(a=>a.reason==='此模式暂未支持统计').count,1);
  assert.equal(all.totalCandidateJobs, data.archived);
  assert.equal(engine.search('本期记录', data, data.shifts[0].id).excludedCount, 0);
  assert.equal(engine.search('大型跑通过率', data).summary.sampleCount, 1);
  assert.equal(job.index, 1, 'do not change the statistical job index');
});


test('completion list owns keys only while active, respects IME and safely inserts a clicked term', () => {
  function element(props={}) {
    const handlers = {};
    return Object.assign({
      addEventListener(type,fn) { handlers[type] = fn; },
      emit(type,props={}) {
        const event = {target:this,preventDefault(){this.defaultPrevented=true;},...props};
        handlers[type]?.(event);
        return Boolean(event.defaultPrevented);
      },
      setAttribute(key,value){this[key]=value;},
      removeAttribute(key){delete this[key];}
    },props);
  }
  const input = element({textContent:'',focus(){},normalize(){}});
  const selection = {isCollapsed:true,removeAllRanges(){},addRange(range){this.after=range.token;}};
  const form = {id:'search-form', requestSubmit(){dialog.emit('submit',{target:form});}};
  function createRange(){
    return {
      setStart(node,start){this.node=node;this.start=start;},
      setEnd(node,end){assert.equal(node,this.node);this.end=end;},
      deleteContents(){input.textContent=this.node.data.slice(0,this.start)+this.node.data.slice(this.end);},
      insertNode(token){
        this.token=token;
        input.textContent=input.textContent.slice(0,this.start)+token.textContent+input.textContent.slice(this.start);
      },
      setStartAfter(token){assert.equal(token,this.token);},
      collapse(start){assert.ok(start);}
    };
  }
  const menu = {hidden:true}, results={};
  const list = element({children:[],replaceChildren(){this.children=[];}});
  Object.defineProperty(list,'innerHTML',{set(html){
    this.html=html;
    this.children=Array.from(html.matchAll(/id="(search-option-\d+)"/g),m=>element({id:m[1]}));
  }});
  const nodes={'#search-input':input,'#search-options':list,'.search-completion':menu,'#search-results':results};
  const dialog=element({open:false,showModal(){this.open=true;},close(){this.open=false;},querySelector:s=>nodes[s]});
  const document=element({activeElement:input,querySelector:s=>s==='#search-dialog'?dialog:null,
    getSelection:()=>selection,createRange,createElement:tag=>({tag,dataset:{}})});
  const window=element({SALMON_DATA:sampleData(),SalmonSearchEngine:createEngine()});
  vm.runInNewContext(distSource('search.js'),{window,document});
  window.SalmonSearch.open();
  nodes['#search-form']=form;
  assert.match(dialog.innerHTML,/contenteditable="plaintext-only"/);
  function type(text,pos=text.length) {
    input.textContent=text;
    selection.anchorNode={nodeType:3,parentNode:input,data:text};
    selection.anchorOffset=pos;
    input.emit('input');
  }
  const key=(key,extra)=>input.emit('keydown',{key,...extra});
  type('本期用熊');
  assert.equal(input['aria-expanded'],'true');
  assert.equal(input['aria-activedescendant'],'search-option-0');
  assert.equal(key('ArrowUp'),true);
  assert.equal(input['aria-activedescendant'],'search-option-'+(list.children.length-1));
  assert.equal(key('ArrowDown'),true);
  assert.equal(key('ArrowDown'),true);
  assert.equal(list.children[1]['aria-selected'],'true');
  const choice=window.SalmonSearchEngine.suggest('本期用熊',window.SALMON_DATA)[1];
  assert.equal(key('Tab'),true);
  assert.equal(input.textContent,'本期用'+choice.insertText);
  assert.equal(selection.after.contentEditable,'false');
  assert.equal(selection.after.dataset.type,'weapon');
  assert.equal(input['aria-expanded'],'false');
  assert.equal(key('Tab'),false);
  type('车');
  assert.equal(key('Tab'),true);
  assert.equal(input.textContent,'铁板鱼');
  assert.equal(selection.after.dataset.type,'boss');
  type('击倒垃圾最多',4);
  assert.equal(key('Enter'),true);
  assert.equal(input.textContent,'击倒垫肩飞鱼最多');
  assert.equal(selection.after.dataset.type,'boss');
  assert.match(results.innerHTML,/search-guide/);
  assert.equal(key('Enter'),true);
  assert.match(results.innerHTML,/data-search-job=/);
  for(const [word,kind] of [['用滚筒','family'],['用螃蟹','special'],['打胖子','king'],['在破船','stage']]){
    type(word);
    key('Tab');
    assert.equal(selection.after.dataset.type,kind);
    assert.equal(selection.after.contentEditable,'false');
  }
  type('用熊');
  assert.equal(key('Escape'),true);
  assert.equal(menu.hidden,true);
  assert.equal(dialog.open,true);
  type('用熊');
  assert.equal(key('Tab',{shiftKey:true}),false);
  input.emit('compositionstart');
  type('用熊滚');
  assert.equal(menu.hidden,true);
  assert.equal(key('Enter',{isComposing:true}),false);
  input.emit('compositionend');
  assert.equal(menu.hidden,false);
  assert.equal(key('Enter',{keyCode:229}),false);
  assert.equal(input.textContent,'用熊滚');
  list.emit('click',{target:{closest:()=>({dataset:{index:'0'}})}});
  assert.equal(input.textContent,'用熊先生印章滚筒');
  assert.equal(menu.hidden,true);
  const unsafe='特殊测试<img src=x onerror=alert(1)>';
  window.SALMON_DATA={jobs:[makeJob({me:{weapons:[{name:unsafe}]}})]};
  type('用特殊测试');
  assert.match(list.html,/&lt;img/);
  assert.doesNotMatch(list.html,/<img/);
  key('Tab');
  assert.equal(selection.after.textContent,unsafe);
  assert.equal(selection.after.innerHTML,undefined);
  type('用特殊测试');
  window.SalmonSearch.refresh();
  assert.equal(menu.hidden,true);
  type('用熊');
  input.emit('blur');
  assert.equal(menu.hidden,true);
});

test('search UI opens via Ctrl/Cmd+K, closes on Esc, escapes XSS, and jumps across shifts via location.hash', () => {
  const listeners = { doc: new Map(), win: new Map(), dialog: new Map() };
  const add = (map, type, fn) => { if (!map.has(type)) map.set(type, []); map.get(type).push(fn); };
  const emit = (map, type, event) => { for (const fn of map.get(type) ?? []) fn(event); };

  const inputEl = { id: 'search-input', textContent: '', focused: false, focus() { this.focused = true; } };
  const scopeToggle = {name:'search-scope',value:'all'};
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
      if (sel === 'input[name="search-scope"]:checked') return scopeToggle;
      if (sel === '#search-results') return resultsEl;
      if (sel === '.search-chips') return chipsEl;
      return null;
    }
  };
  let otherDialog = null;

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
    navigator: {platform: 'Win32'},
    SALMON_DATA: data,
    currentShiftId: () => activeShift,
    addEventListener(type, fn) { add(listeners.win, type, fn); },
    dispatchEvent(evt) { emit(listeners.win, evt.type, evt); }
  };
  const documentObj = {
    readyState: 'complete',
    getSelection:()=>({selectAllChildren(){}}),
    querySelector(sel) {
      if (sel === '#search-dialog') return dialogEl;
      if (sel === 'dialog[open]:not(#search-dialog)') return otherDialog;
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
  otherDialog = {open:true};
  emit(listeners.doc, 'keydown', { metaKey:true, key:'k', preventDefault() { assert.fail('do not steal the shortcut'); } });
  assert.equal(dialogEl.open, false);
  assert.equal(windowObj.SalmonSearch.open(), false);
  otherDialog = null;
  let prevented = false;
  emit(listeners.doc, 'keydown', { ctrlKey: true, key: 'k', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(dialogEl.open, true);
  assert.equal(inputEl.focused, true);
  assert.match(dialogEl.innerHTML,/name="search-scope" value="all" checked/);
  assert.match(dialogEl.innerHTML,/name="search-scope" value="current_shift"/);
  windowObj.SalmonSearch.run('胜率');
  assert.match(resultsEl.innerHTML,/统计 5 场/);
  scopeToggle.value='current_shift';
  emit(listeners.dialog,'change',{target:scopeToggle});
  assert.equal(inputEl.textContent,'胜率');
  assert.match(resultsEl.innerHTML,/统计 3 场/);
  windowObj.SalmonSearch.run('上一期胜率');
  scopeToggle.value='all';
  emit(listeners.dialog,'change',{target:scopeToggle});
  assert.match(resultsEl.innerHTML,/范围：上一期/);
  assert.match(resultsEl.innerHTML,/统计 2 场/);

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

  // The keyboard shortcut is also available on the job detail route.
  emit(listeners.doc, 'keydown', { metaKey:true, key:'k', preventDefault() {} });
  assert.equal(dialogEl.open, true);
  emit(listeners.doc, 'keydown', { key: 'Escape', preventDefault() {} });
  assert.equal(dialogEl.open, false);

  // Reopen after an import, then refresh while already open.
  windowObj.SALMON_DATA = {jobs:[],shifts:[]};
  windowObj.SalmonSearch.open('本期记录');
  assert.match(resultsEl.innerHTML, /暂无可查询/);
  windowObj.SalmonSearch.close();
  windowObj.SALMON_DATA = data;
  windowObj.SalmonSearch.open();
  assert.doesNotMatch(resultsEl.innerHTML, /暂无可查询/);
  assert.match(resultsEl.innerHTML, /data-search-job="job-4"/);
  activeShift = 'shift-1';
  windowObj.SalmonSearch.refresh();
  assert.match(resultsEl.innerHTML, /data-search-job="job-1"/);
  assert.doesNotMatch(resultsEl.innerHTML, /data-search-job="job-4"/);
  windowObj.SalmonSearch.run('横纲胜率');
  assert.match(resultsEl.innerHTML, /1 场击倒 \/ 1 场未击倒/);
  assert.doesNotMatch(resultsEl.innerHTML, /平均通过/);

  windowObj.SALMON_DATA = {jobs:[
    makeJob({id:'a',gradeId:7,grade:'达人+3',gradePoint:99}),
    makeJob({id:'b',gradeId:8,grade:'传说',gradePoint:40})
  ]};
  windowObj.SalmonSearch.run('平均段位分数');
  assert.match(resultsEl.innerHTML, /class="search-summary-value">传说 19\.5</);
  assert.doesNotMatch(resultsEl.innerHTML, /分开统计|按段位分别统计/);
  assert.match(resultsEl.innerHTML, /单场范围 达人\+3 99–传说 40/);
  assert.doesNotMatch(resultsEl.innerHTML, /69\.5|单场范围 99–40/);
  assert.match(resultsEl.innerHTML, /传说 · 40 分（1 场）/);
});

test('translated guidance, quick queries, filters and statistics use complete phrases and preserve the actual query', () => {
  const input = {textContent:'',focus(){}}, results = {}, clicks = {}, events = {};
  const control = () => ({
    addEventListener(name, fn) { this[name] = fn; },
    setAttribute(name, value) { this[name] = value; },
    focus() {}
  });
  const toggle = control(), panel = control();
  const tabs = ['scope','salmonids','metrics','methods','people','filters'].map(id =>
    ({...control(), id:'guide-tab-' + id, dataset:{guideTab:id}}));
  const guide = {...control(), hidden:true, contains:()=>false,
    querySelectorAll:()=>tabs, querySelector:()=>panel};
  const elements = {'#guide-toggle':toggle, '#search-guide':guide, '.search-body':{},
    '#search-input':input, '#search-results':results};
  const dialog = {
    open:false,
    querySelector(sel) { return elements[sel]; },
    showModal() { this.open = true; },
    addEventListener(name, fn) { clicks[name] = fn; }
  };
  const data = sampleData();
  const window = {
    navigator:{platform:'MacIntel'}, SALMON_DATA:data,
    addEventListener(name, fn) { events[name] = fn; },
    dispatchEvent(evt) { events[evt.type]?.(evt); }
  };
  const ctx = vm.createContext({window,Event});
  for (const name of ['i18n-catalog','reference-i18n','i18n','metrics','radar','radar-compare','search-engine']) {
    vm.runInContext(distSource(name + '.js'), ctx);
  }
  ctx.document = {
    readyState:'complete',documentElement:{dataset:{}},addEventListener(){},
    querySelector: sel => sel === '#search-dialog' ? dialog : null
  };
  vm.runInContext(distSource('search.js'), ctx);
  window.SalmonI18n.set('en');
  const {SalmonSearch:ui, SalmonSearchEngine:engine, SalmonI18n:i18n} = window;
  const check = html => {
    // Names and nameplate IDs must stay in the original player's language.
    html = html.replace(/<bdi class="search-identity" translate="no">.*?<\/bdi>/g,'');
    const texts = [...html.matchAll(/>([^<>]+)<|(?:aria-label|placeholder|title)="([^"]+)"/g)];
    for (const [,body,attr] of texts) {
      const source = (body ?? attr).trim();
      assert.doesNotMatch(i18n.t(source,'en'), /[\u3400-\u9fff]/, source);
      assert.doesNotMatch(i18n.t(source,'ja'), /[场胜败团击战队过险档个鳞鱼联级暂]/, source);
    }
  };
  ui.open(); check(dialog.innerHTML);
  assert.match(dialog.innerHTML, /aria-controls="search-guide"/);
  assert.match(dialog.innerHTML, /data-search-chip="这期出了多少金鳞片"/);
  assert.match(dialog.innerHTML, /data-search-chip="杀铁球鱼最多的一场"/);
  assert.doesNotMatch(dialog.innerHTML, /data-search-chip="倒地最少的是哪一场"/);
  window.SALMON_DATA = rankingArchive();
  clicks.click({target:{dataset:{searchChip:'和我一起次数最多的队友是谁'}}});
  assert.equal((results.innerHTML.match(/data-search-person=/g) ?? []).length,5);
  assert.match(results.innerHTML, /#5<\/strong>/);
  check(results.innerHTML);
  window.SALMON_DATA = teammateRatesArchive();
  const rateQuery = '和哪个队友的通过率最高';
  ui.run(rateQuery);
  assert.match(results.innerHTML,/按队友统计通过率/);
  assert.match(results.innerHTML,/value="3" selected/);
  assert.match(results.innerHTML,/通过 5 \/ 6 场/);
  assert.match(results.innerHTML,/83\.3%/);
  check(results.innerHTML);
  const changeMinimum = value => clicks.change({target:{id:'search-rate-min',value}});
  changeMinimum('20');
  assert.match(results.innerHTML,/没有同场满 20 场/);
  assert.match(results.innerHTML,/value="20" selected/);
  assert.doesNotMatch(results.innerHTML,/data-search-person/);
  check(results.innerHTML);
  changeMinimum('1');
  assert.equal(input.textContent,rateQuery);
  assert.match(results.innerHTML,/23 人并列第 1 名/);
  assert.match(results.innerHTML,/<summary>另有 18 人并列第 1 名/);
  assert.match(results.innerHTML,/data-search-person="22"/);
  assert.equal(ui.run(rateQuery).spec.minSharedJobs,1);
  check(results.innerHTML);
  const switchBoard=searchBoard=>clicks.click({target:{closest:sel=>sel==='[data-search-board]'?{dataset:{searchBoard}}:null}});
  switchBoard('kills');
  assert.match(results.innerHTML,/按队友统计场均击杀/);
  assert.match(results.innerHTML,/value="1" selected/);
  assert.equal(input.textContent,rateQuery);
  check(results.innerHTML);
  switchBoard('count');
  assert.doesNotMatch(results.innerHTML,/search-rate-min/);
  switchBoard('eggs');
  assert.match(results.innerHTML,/按队友统计场均搬蛋/);
  assert.match(results.innerHTML,/value="1" selected/);
  check(results.innerHTML);
  ui.run('本期通过率');
  assert.doesNotMatch(results.innerHTML,/search-rate-min/);
  assert.equal(ui.run(rateQuery).spec.minSharedJobs,3);
  window.SALMON_DATA = data;
  ui.run('本期胜率');
  const original = results.innerHTML;
  toggle.click();
  assert.equal(toggle['aria-expanded'],'true');
  assert.equal(guide.hidden,false);
  for (const tab of tabs) {
    guide.click({target:{closest:sel=>sel==='[data-guide-tab]' ? tab : null}});
    assert.equal(panel['aria-labelledby'],tab.id);
    assert.ok(panel.innerHTML.includes('data-guide-word'),tab.id);
    check(panel.innerHTML);
  }
  guide.keydown({key:'ArrowRight',target:tabs.at(-1),preventDefault(){}});
  assert.equal(tabs[0]['aria-selected'],'true');
  assert.match(panel.innerHTML,/今晚/);
  clicks.cancel({preventDefault(){}});
  assert.ok(dialog.open && guide.hidden);
  assert.equal(input.textContent,'本期胜率');
  assert.equal(results.innerHTML,original);
  toggle.click();
  ui.run('本期记录');
  assert.ok(guide.hidden);
  assert.equal(toggle['aria-expanded'],'false');
  // Clicking translated words must submit the intended terms and keep the
  // pre-existing question, even when their labels aren't parser aliases.
  const guideInput = {
    textContent:'本期', childNodes:[{textContent:'本期'}],
    append(node) { this.childNodes.push(node); this.textContent += node.textContent; },
    querySelector() { return this.childNodes.find(n=>n.dataset?.guideQuery); },
    focus() {}
  };
  ctx.document.createElement = () => ({dataset:{}});
  ctx.document.getSelection = () => ({collapse(){}});
  elements['#search-input'] = guideInput;
  toggle.click();
  for (const [term,type] of [['铁球鱼','boss'],['个人击杀'],['最多']]) {
    const button = {dataset:{guideWord:term,type},textContent:i18n.t(term,'en')};
    guide.click({target:{closest:sel=>sel==='[data-guide-word]' ? button : null}});
  }
  assert.equal(guideInput.childNodes[1].dataset.type,'boss');
  assert.equal(guideInput.childNodes[1].contentEditable,'false');
  const built = ui.run(guideInput.textContent).spec;
  assert.equal(built.scope,'current_shift');
  assert.equal(built.metric.key,'boss.me');
  assert.equal(built.metric.boss,'铁球鱼');
  assert.equal(built.operation,'max');
  elements['#search-input'] = input;
  assert.equal(i18n.t('搜索全部战绩','en'), 'Search all jobs');
  assert.equal(i18n.t('搜索全部战绩','ja'), '全バイトを検索');
  const queries = engine.quickQueries(data, 'shift-1');
  for (const raw of queries) {
    const expected = engine.parseQuery(raw, data, 'shift-1');
    for (const lang of ['zh-TW', 'en', 'ja', 'inkling']) {
      const text = i18n.t(raw, lang);
      const actual = engine.parseQuery(text, data, 'shift-1');
      for (const field of ['scope', 'filters', 'metric', 'operation', 'limit']) {
        assert.deepEqual(actual[field], expected[field], text + ' / ' + field);
      }
    }
  }
  for (const query of [...queries,'本期记录','打横纲时击倒高塔鱼最多','平均段位分数','横纲胜率','烤架鱼',
    '用滚筒的场次','滚筒击杀最多','滚筒最低击杀','赞气弹击杀','@阿明用窄域标记枪击杀最多','我和@阿明用滚筒谁击杀更多',
    '金鳞片合计','满潮狂潮胜率','危险度大于200胜率','搬蛋前1场','倒地倒数2场',
    '平均团队红蛋','危险度高于500胜率','未知问题','我和阿明对比','@阿明平均搬蛋','@阿明','@小明的胜率',
    '今晚胜率','上一期平均分','这一期的记录','上周记录','本周记录','昨晚','上一期队友排行','今天和昨天胜率',
    '上上期击杀最多','上上上期胜率','2026-10-01至2026-10-15胜率','12月32日','排班击杀最多']) {
    ui.run(query); check(results.innerHTML);
  }
  // The chart is opt-in, shares the current query and never replaces the input.
  const playerPanel = {};
  const views = ['table','radar'].map(playerView=>({
    dataset:{playerView}, 'aria-pressed':String(playerView==='table'),
    getAttribute(attr){return this[attr]}, setAttribute(attr,value){this[attr]=value}
  }));
  const methodButtons = ['lead','share'].map(radarMethod=>({
    dataset:{radarMethod},
    getAttribute(attr){return String(playerPanel.innerHTML.includes('data-radar-method="'+radarMethod+'" '+attr+'="true"'))}
  }));
  results.querySelector = selector=>selector==='#search-player-panel'?playerPanel:null;
  results.querySelectorAll = selector=>selector==='[data-player-view]'?views:selector==='[data-radar-method]'?methodButtons:[];
  window.SALMON_DATA=contestArchive();
  ui.run('@阿明');
  assert.match(results.innerHTML,/有效同场 4 场/);
  assert.match(results.innerHTML,/data-player-view="radar"/);
  check(results.innerHTML);
  views[1].onclick();
  assert.equal(views[1]['aria-pressed'],'true');
  assert.equal(input.textContent,'@阿明');
  assert.match(playerPanel.innerHTML,/五维图采用 2 场/);
  assert.match(playerPanel.innerHTML,/对比已排除 2 场团队打工竞赛/);
  assert.match(playerPanel.innerHTML,/radar-comparison-chart/);
  assert.match(playerPanel.innerHTML,/100% 持平/);
  assert.match(playerPanel.innerHTML,/同场表现指数/);
  const activeRules=()=>playerPanel.innerHTML.match(/<div aria-hidden="false">([\s\S]*?)<\/div>/)[1];
  const radarGrid=()=>playerPanel.innerHTML.match(/<polygon [^>]*class="radar-grid[^"]*"\/>/g);
  const grid=radarGrid();
  assert.equal(grid.length,4);
  assert.match(activeRules(),/总得分 ÷ 比较次数 × 200%/);
  assert.doesNotMatch(activeRules(),/最高 200%/);
  check(playerPanel.innerHTML);
  methodButtons[1].onclick();
  assert.match(playerPanel.innerHTML,/100% 均分基准/);
  assert.deepEqual(radarGrid(),grid);
  assert.match(activeRules(),/最高 200%/);
  assert.doesNotMatch(activeRules(),/总得分/);
  assert.equal(input.textContent,'@阿明');
  assert.equal(window.SalmonRadar.selectedMethod('history'),'lead');
  check(playerPanel.innerHTML);
  methodButtons[0].onclick();
  assert.match(playerPanel.innerHTML,/100% 持平/);
  assert.match(playerPanel.innerHTML,/五维图采用 2 场/);
  views[0].onclick();
  assert.doesNotMatch(playerPanel.innerHTML,/<svg/);
  assert.match(playerPanel.innerHTML,/协助搬蛋/);
  ui.run('我的场均数据');
  assert.match(results.innerHTML,/有效对局 4 场/);
  assert.match(results.innerHTML,/<th scope="col">我<\/th>/);
  assert.equal((results.innerHTML.match(/class="search-self-value"/g) ?? []).length,6);
  assert.doesNotMatch(results.innerHTML,/有效同场|search-peer-value|<th scope="col">队友/);
  check(results.innerHTML);
  views[1].onclick();
  assert.match(playerPanel.innerHTML,/五维图采用 4 场/);
  assert.match(playerPanel.innerHTML,/个人五维图/);
  assert.match(playerPanel.innerHTML,/100% 持平/);
  assert.match(playerPanel.innerHTML,/总得分 ÷ 比较次数 × 200%/);
  assert.doesNotMatch(playerPanel.innerHTML,/radar-comparison-chart|队友|对比已排除/);
  check(playerPanel.innerHTML);
  methodButtons[1].onclick();
  assert.match(playerPanel.innerHTML,/100% 均分基准/);
  check(playerPanel.innerHTML);
  views[0].onclick();
  assert.match(playerPanel.innerHTML,/search-self-value/);
  window.SALMON_DATA = data;
  const query = '本期搬蛋前3场';
  assert.ok(queries.includes(query));
  clicks.click({target:{dataset:{searchChip:query}}});
  assert.equal(input.textContent, 'Current shift top 3 by Golden Eggs');
  assert.match(results.innerHTML, /data-search-job=/);
  i18n.set('ja');
  assert.equal(input.textContent, '今シフトの金イクラ上位3回');
  assert.equal(ui.run(input.textContent).spec.raw, query);
  assert.equal(ui.run('本期记录').spec.raw,'本期记录');
  assert.equal(i18n.t('已解析查询条件','zh-TW'),'已辨識的搜尋條件');
  assert.equal(i18n.t('3 场通过 / 2 场失败','ja'),'クリア3回 / 失敗2回');
  assert.equal(i18n.t('共 2 场并列','inkling'),'2 jobs tied');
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
  for (const file of ['salmonid-aliases.js', 'search-engine.js', 'search.js']) {
    const res = await fetch(base + '/' + file);
    assert.equal(res.status, 200, file);
    assert.match(res.headers.get('content-type'), /^text\/javascript/);
    const source = await res.text();
    if (file === 'salmonid-aliases.js') {
      const ctx = vm.createContext({window:{}});
      vm.runInContext(source, ctx);
      assert.equal(ctx.window.SalmonidAliasText, distSource('salmonid-aliases.txt'));
    } else assert.ok(source.length > 200);
  }

  // 2. Only the dialog is global. The overview owns the search trigger.
  const html = await fetch(base + '/').then(r => r.text());
  assert.doesNotMatch(html, /id="nav-search"/);
  assert.ok(html.includes('id="search-dialog"'));
  const enginePos = html.indexOf('search-engine.js');
  assert.ok(html.indexOf('salmonid-aliases.js') > 0 && html.indexOf('salmonid-aliases.js') < enginePos);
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
