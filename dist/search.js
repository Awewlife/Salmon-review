'use strict';
window.SalmonSearch = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

  const dateFmt = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Hong_Kong',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  function formatTime(value) {
    if (!value) return '—';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '—' : dateFmt.format(d);
  }

  function fmtNum(value) {
    return Number.isFinite(value)
      ? value.toLocaleString('zh-CN', { maximumFractionDigits: 1 })
      : '—';
  }

  function getDialog() {
    return document.querySelector('#search-dialog');
  }

  function isDialogOpen(dialog) {
    return Boolean(dialog && (dialog.open || dialog.hasAttribute?.('open')));
  }

  function getCurrentShiftId() {
    if (typeof window.currentShiftId === 'function') {
      const active = window.currentShiftId();
      if (active) return active;
    }
    const select = document.querySelector('#shift-select');
    if (select && select.value) return select.value;
    return window.SALMON_DATA?.shifts?.[0]?.id ?? null;
  }

  function getQuickQueries() {
    const engine = window.SalmonSearchEngine;
    if (engine && typeof engine.quickQueries === 'function') {
      const list = engine.quickQueries(window.SALMON_DATA, getCurrentShiftId());
      if (Array.isArray(list) && list.length) return list;
    }
    if (Array.isArray(engine?.QUICK_QUERIES) && engine.QUICK_QUERIES.length) {
      return engine.QUICK_QUERIES;
    }
    return [];
  }

  function renderResultPill(job) {
    if (!job) return '';
    if (job.interrupted) {
      return '<span class="result disconnected">掉线</span>';
    }
    const clear = Boolean(job.clear);
    const waveLabel = clear ? 'clear!!' : `WAVE ${esc(job.failedWave ?? '?')} 失败`;
    const kingHtml = job.king
      ? `<span class="result-divider">/</span><span class="king-label ${job.king.clear ? 'king-cleared' : ''}" title="${job.king.clear ? '头目已击倒' : '头目未击倒'}">${esc(job.king.name)}<span class="sr-only">（${job.king.clear ? '已击倒' : '未击倒'}）</span></span>`
      : '';
    return `<span class="result-group"><span class="result ${clear ? '' : 'fail'}">${waveLabel}</span>${kingHtml}</span>`;
  }

  function defaultSecondary(job) {
    if (!job) return '';
    const parts = [];
    if (job.index != null) parts.push(`第 ${job.index} 场`);
    if (Number.isFinite(job.hazard)) parts.push(`危险度 ${fmtNum(job.hazard)}%`);
    if (job.rule === 'TEAM_CONTEST') parts.push('团队打工竞赛');
    if (job.grade && job.grade !== '—') {
      parts.push(Number.isFinite(job.gradePoint) ? `${job.grade} ${fmtNum(job.gradePoint)}` : String(job.grade));
    }
    return parts;
  }

  function renderWeaponScope(spec) {
    const {weapon, special} = spec?.filters ?? {};
    if (!weapon && !special) return '';
    const mate = spec.subject === 'teammate';
    const lines = [];
    if (weapon) {
      lines.push(mate
        ? `只看该队友至少有一波拿到「${weapon}」的对局，含头目加赛。仅列在排班武器表中不计。`
        : `只看你至少有一波拿到「${weapon}」的对局，含头目加赛。仅列在排班武器表中不计。`);
    }
    if (special) {
      lines.push(mate
        ? `按该队友获配的特殊武器「${special}」筛选，无需实际发动。`
        : `按你获配的特殊武器「${special}」筛选，无需实际发动。`);
    }
    const label = spec.subject === 'compare' ? '对比场次' : '筛选场次';
    return `<div class="search-weapon-scope" role="note">`
      + `<strong>${label}</strong><div>${lines.map(line=>`<span>${esc(line)}</span>`).join('')}</div>`
      + `<strong>整场统计</strong><div>NSO 只提供整场击杀数，无法按波次或具体武器拆分。</div></div>`;
  }

  function renderWeaponWaves(job, spec) {
    if (!spec?.filters?.weapon) return '';
    const slots = window.SalmonSearchEngine.weaponAssignments(job, spec);
    const labels = slots.map(({wave, extra, name}) => {
      if (!wave) return `分配到「${name}」`;
      return extra ? `头目加赛拿到「${name}」` : `第 ${wave} 波拿到「${name}」`;
    });
    return `<div class="search-weapon-waves">${[...new Set(labels)].map(text=>`<span>${esc(text)}</span>`).join('')}</div>`;
  }

  function renderJobCard(job, options = {}) {
    if (!job || !job.id) return '';
    const rankLabel = options.rankLabel ?? '';
    const tied = Boolean(options.tied);
    const displayValue = options.displayValue ?? '';
    const {spec} = options;
    const wholeJob = (spec?.filters?.weapon || spec?.filters?.special) && !options.compact &&
      !['count','win_rate'].includes(spec.operation) &&
      ['me.kills','team.kills','boss.me','boss.team'].includes(spec.metric?.key);
    const secondary = options.secondary ? [options.secondary] : defaultSecondary(job);
    const compact = Boolean(options.compact);
    return `<a class="search-result-card${compact ? ' is-compact' : ''}" href="#${esc(job.id)}" data-search-job="${esc(job.id)}">`
      + (rankLabel
        ? `<div class="search-rank-col"><span class="search-rank">${esc(rankLabel)}</span>${tied ? '<span class="search-tie-badge">并列</span>' : ''}</div>`
        : '')
      + `<div class="search-card-main">`
      + `<div class="search-card-top"><span class="search-stage-name">${esc(job.stage?.name || '未知场地')}</span><span class="search-card-time">${esc(formatTime(job.time))}</span>${renderResultPill(job)}</div>`
      + (secondary.length ? `<div class="search-card-secondary">${secondary.map(s => `<span>${esc(s)}</span>`).join(' · ')}</div>` : '')
      + renderWeaponWaves(job, spec)
      + `</div>`
      + `<div class="search-card-metric">${wholeJob && displayValue ? '<span class="search-job-total">整场击杀</span>' : ''}`
      + (options.metricLabel ? `<span class="search-job-total">${esc(options.metricLabel)}</span>` : '')
      + `${displayValue ? `<span class="search-metric-value">${esc(displayValue)}</span>` : ''}<span class="search-card-arrow" aria-hidden="true">→</span></div>`
      + `</a>`;
  }

  function renderInitialGuide() {
    return `<div class="search-guide">`
      + `<p class="search-guide-lead">支持直接用自然语言查询本地已保存的打工战绩，点击任意结果即可跳转至该场详情。</p>`
      + `<ul class="search-guide-list">`
      + `<li><strong>极值纪录</strong> <span>个人搬蛋最多、团队红蛋最高</span></li>`
      + `<li><strong>特定怪物</strong> <span>杀垫肩飞鱼最多、击倒铁球鱼前 5</span></li>`
      + `<li><strong>地图胜率</strong> <span>漂浮落难船胜率、新卷堡失败场次</span></li>`
      + `<li><strong>武器 / 队友</strong> <span>用滚筒的场次、和指定队友一起打的胜率</span></li>`
      + `<li><strong>队友对比</strong> <span>试试「我和@昵称谁救人更多」。@ 只补全累计同场至少 3 场的队友，其他人可输入完整昵称查询。</span></li>`
      + `<li><strong>特殊波次</strong> <span>烤架鱼、满潮狂潮、头目战记录</span></li>`
      + `<li><strong>时间范围</strong> <span>今晚胜率、上一期平均分、这一期的记录</span></li>`
      + `</ul>`
      + `</div>`;
  }

  const guideCategories = {
    scope: '范围', salmonids: '怪物', metrics: '指标', methods: '方式', people: '队友', filters: '其他筛选'
  };

  function renderGuideShell() {
    const tabs = Object.entries(guideCategories).map(([id, label]) =>
      `<button type="button" role="tab" id="guide-tab-${id}" data-guide-tab="${id}" aria-selected="${id === 'scope'}" tabindex="${id === 'scope' ? 0 : -1}" aria-controls="guide-page">${label}</button>`
    ).join('');
    return `<section id="search-guide" aria-label="检索说明" hidden>`
      + `<div class="guide-nav"><div role="tablist" aria-label="检索分类">${tabs}</div><span>点词条填入搜索框</span></div>`
      + `<div id="guide-page" role="tabpanel" aria-labelledby="guide-tab-scope" tabindex="0"></div></section>`;
  }

  function guideTerm(item) {
    if (typeof item === 'string') {
      return `<button type="button" class="guide-term" data-guide-word="${esc(item)}">${esc(item)}</button>`;
    }
    const {type, canonical, insertText, nickname} = item;
    const alias = nickname && (window.SalmonI18n?.locale?.() ?? 'zh-CN') === 'zh-CN'
      ? `<small>${esc(nickname)}</small>` : '';
    return `<button type="button" class="guide-term" data-type="${type}" data-guide-word="${esc(canonical)}" translate="no">`
      + `<span>${esc(insertText)}</span>${alias}</button>`;
  }

  function guideRow(title, words, note = '') {
    return `<div class="guide-row"><h3>${esc(title)}</h3><div><div class="guide-words">${words.map(guideTerm).join('')}</div>`
      + (note ? `<p>${esc(note)}</p>` : '') + `</div></div>`;
  }

  function renderGuidePage(page) {
    const engine = window.SalmonSearchEngine;
    const vocab = engine.guideVocabulary(window.SALMON_DATA);
    const metrics = Object.values(engine.METRICS);
    const group = prefix => metrics.filter(m => m.key.startsWith(prefix)).map(m => m.label);
    const row = guideRow;
    switch (page) {
      case 'scope':
        return row('排班', ['全部历史','本期','上一期','上上期','选排班'], '以总览选中的排班为准，往前数一或两期已保存的排班。输入「排班」也能按日期、模式和地图选择。')
          + row('指定日期', ['12月5日','12月5日至12月8日','12.5-12.8','2026-12-05 ~ 2026-12-08'], '按 UTC+8 的开局时间筛选，包含首尾两天。省略年份时按今年计算，跨年请写明两端年份。')
          + row('日期', vocab.dates, '日期按 UTC+8 计算，每周从周一开始。')
          + row('晚间', vocab.evenings, '只看当天 18:00 到午夜之前开始的场次。')
          + `<p class="guide-example">可以同时限定排班和时间。例如「本期今晚搬蛋前 3 场」只统计两者重叠的场次。</p>`;
      case 'salmonids':
        return row('巨大鲑鱼', vocab.names('boss'), '可用正式名或俗称。查烤架鱼击杀时请加「击杀」，单搜「烤架鱼」会查特殊波次。')
          + row('头目鲑鱼', ['头目战', ...vocab.names('king')], '「横纲胜率」统计击倒横纲的比例。「头目战胜率」包含所有头目。')
          + `<p class="guide-example">「铁球击杀」查个人累计击杀数。「铁球击杀最多」找单场纪录，「铁球击杀前 5 场」看排名。</p>`;
      case 'metrics':
        return row('个人场均', ['我','我的场均数据'], '查看所选范围内自己的六项场均数据，也可以切换到五维图。')
          + row('个人与队友', group('me.').map(s => s.replace(/^个人/,'')), '默认查自己。输入 @ 指定队友。「倒地」也可查被救援次数。')
          + row('全队', group('team.'))
          + row('指定怪物', group('boss.'), '先选怪物，再选指标。NSO 只提供队友的总击杀数。')
          + row('对局', metrics.filter(m => !m.key.includes('.')).map(m => m.label), '平均段位分数按分数曲线跨段位计算。危险度不能求和。')
          + row('鳞片', group('scales.'));
      case 'methods':
        return row('单场纪录', ['最多','最少','最高','最低'], '「搬蛋纪录」查单场最高值。「搬蛋记录」列出最近的场次。搬蛋和击杀按三波、五波分别排名。')
          + row('排名', ['前3场','倒数3场'], '数字可改为 1 到 50。末位并列的场次会一起显示。')
          + row('汇总', ['合计','平均','场均'], '例如「本期团队搬蛋合计」「上一期场均救援」。')
          + row('胜率与场数', ['通过率','胜率','头目击倒率','多少场'], '指定头目时查击倒率。场数按有效对局计算，排除掉线和不完整局。')
          + row('对局列表', ['记录','场次'], '按时间从新到旧列出最近 10 场，例如「满潮狂潮记录」。');
      case 'people':
        return row('指定队友', ['@'], '输入 @ 后选择队友，例如「@昵称 总击杀」。只补全同场至少 3 次的队友，其他人可输入完整昵称。同名时按编号选择。')
          + row('同场表现', ['和@'], '「和@昵称一起的胜率」只看你们共同参与的有效对局。')
          + row('队友对比', ['我和@'], '「我和@昵称谁搬蛋更多」对比同场的场均数据。也可以指定合计、最高或最低。')
          + `<p class="guide-example">搜索「@昵称」或「我和@昵称对比」，切换到「五维图」查看你们的同场表现。</p>`
          + row('竞赛对比', ['团队打工竞赛'], '队友对比默认排除五波竞赛。指定竞赛模式或限定到竞赛排班后，才对比竞赛场次。')
          + row('同场次数', ['和我一起次数最多的队友是谁','队友排名前10'], '默认显示前 5 名，末位并列全部保留。只同场一次的队友也参与排名。')
          + row('同场通过率', ['和哪个队友的通过率最高','队友胜率前3名'], '默认只比较所选范围内有效同场至少 3 场的队友。可调整最少同场数，同率时同场更多的排在前面。')
          + row('队友场均', ['队友场均搬蛋排行','队友场均击杀前5名'], '可以切换榜单，保留搜索范围。场均榜只统计有该项数据的同场记录，默认排除团队打工竞赛。');
      case 'filters': {
        const {rules, tides, events} = engine.ALIASES;
        const names = (title, type) => {
          const items = vocab.names(type);
          return `<details class="guide-names"><summary><span>${esc(title)}</span><small>${items.length}</small></summary>`
            + `<div class="guide-words">${items.map(guideTerm).join('')}</div></details>`;
        };
        return row('模式', Object.values(rules).map(words => words[0]))
          + row('结果', ['通过','失败','第1波失败','第2波失败','第3波失败','第4波失败','第5波失败','击倒头目','未击倒头目'])
          + row('潮位', Object.values(tides).map(words => words[0]))
          + row('特殊波次', Object.keys(events), '同时选潮位和特殊波次时，两者必须出现在同一波。')
          + row('危险度', ['危险度>200','危险度≥200','危险度=200','危险度<200','危险度≤200','满危'], '可修改数字，也可以输入「危险度大于 200 且低于 300」。')
          + row('段位', vocab.grades)
          + row('武器类别', vocab.names('family'), '可以用类别俗称查战绩，例如「用桶的胜率」「双枪搬蛋最多」。熊武器也计入各自的类别，例如熊桶同时属于泼桶和熊武器。')
          + '<p class="guide-example">主武器按玩家每波实际拿到的武器筛选，包含头目加赛。NSO 只提供整场击杀数，无法按波次或具体武器拆分。</p>'
          + names('地图','stage') + names('武器','weapon') + names('特殊武器','special');
      }
    }
  }

  function identity(player) {
    return `<bdi class="search-identity" translate="no">${esc(player.name)}<small>#${esc(player.tag)}</small></bdi>`;
  }

  function renderTags(tags, spec) {
    if (!Array.isArray(tags) || !tags.length) return '';
    const player = spec?.player;
    const boards = spec?.teammateBoard ? '<div class="search-boards" role="group" aria-label="队友排行">'
      + Object.entries({count:'同场次数',rate:spec.filters.king?'头目击倒率':'通过率',eggs:'场均搬蛋',kills:'场均击杀'}).map(([key,label]) =>
        `<button type="button" data-search-board="${key}" aria-pressed="${spec.teammateBoard === key}">${label}</button>`).join('')
      + '</div>' : '';
    const minimum = spec?.teammateOrder
      ? '<label class="search-rate-filter"><span>最少同场</span><select id="search-rate-min">'
        + [1,2,3,5,10,20].map(n => `<option value="${n}"${n === spec.minSharedJobs ? ' selected' : ''}>${n === 1 ? '不限' : n+' 场'}</option>`).join('')
        + '</select></label>'
      : '';
    return `<div class="search-tags" aria-label="已解析查询条件">${tags.map(tag =>
      player && tag.startsWith('队友：') ? `<span class="search-tag is-teammate"><span>队友</span>${identity(player)}</span>`
        : `<span class="search-tag">${esc(tag)}</span>`).join('')}</div>`
      + (boards ? `<div class="search-board-controls">${boards}${minimum}</div>` : '');
  }

  function renderExclusions(result) {
    if (!result.excludedCount) return '';
    const reasons = result.excludedReasons ?? [];
    const detail = reasons.map(({reason, count, also}) =>
      `<span class="exclusion-line"><span>${esc(reason === '对局中断：没有波次结算，不计入统计' ? '对局中断，没有波次结算' : reason)}</span><b>${esc(count)} 场</b></span>`
      + also.map(item => `<span class="exclusion-detail">其中 ${esc(item.count)} 场还存在${esc(item.reason)}的问题</span>`).join('')
    ).join('');
    return `<span class="search-excluded-note"><span>搜索范围内有 ${esc(result.excludedCount)} 场未纳入统计</span>`
      + `<button type="button" class="exclusion-help" aria-label="未纳入统计的原因" aria-describedby="exclusion-tip">?</button>`
      + `<span id="exclusion-tip" role="tooltip" hidden><strong>未纳入统计的原因</strong>${detail}`
      + `<span class="exclusion-scope">按排班和时间范围统计，每场只计一次。此处尚未筛选队友、地图等条件。</span></span></span>`;
  }

  function bindExclusionHelp(results) {
    const button = results.querySelector?.('.exclusion-help');
    if (!button) return;
    const tip = results.querySelector('#exclusion-tip');
    const hide = () => { tip.hidden = true; };
    const show = () => {
      tip.hidden = false;
      const rect = button.getBoundingClientRect();
      const top = rect.top - tip.offsetHeight - 8;
      tip.style.top = Math.max(8, top >= 8 ? top : Math.min(rect.bottom + 8, window.innerHeight - tip.offsetHeight - 8)) + 'px';
      tip.style.left = Math.max(10, Math.min(rect.right - tip.offsetWidth, window.innerWidth - tip.offsetWidth - 10)) + 'px';
    };
    button.onpointerenter = button.onfocus = button.onclick = show;
    button.onblur = hide;
    button.onpointerleave = e => { if (e.pointerType === 'mouse') hide(); };
  }

  function renderHeadline(result) {
    const badges = [];
    if (Number(result.tieCount) > 1) {
      badges.push(`<span class="search-tie-badge">共 ${esc(result.tieCount)} 场并列</span>`);
    }
    if (Number(result.excludedCount) > 0) {
      badges.push(renderExclusions(result));
    }
    const text = result.message ? `<span class="search-headline-text">${esc(result.message)}</span>` : '';
    if (!text && !badges.length) return '';
    const self = result.spec?.subject === 'me';
    const canPlot = self ? window.SalmonRadar?.plot : window.SalmonRadar?.playerModels && window.SalmonRadarCompare?.comparisonPlot;
    const views = result.comparisonJobs && canPlot
      ? `<div class="search-player-views" role="group" aria-label="${self ? '个人数据显示方式' : '同场数据显示方式'}">`
        + '<button type="button" data-player-view="table" aria-controls="search-player-panel" aria-pressed="true">数据表</button>'
        + '<button type="button" data-player-view="radar" aria-controls="search-player-panel" aria-pressed="false">五维图</button></div>'
      : '';
    return `<div class="search-headline">${text}${badges.length ? `<div class="search-headline-meta">${badges.join('')}</div>` : ''}${views}</div>`;
  }

  function renderAggregate(result) {
    const summary = result.summary;
    if (!summary) return '';
    const target = result.spec?.subject === 'teammate' ? result.spec.player : null;
    const metaPills = [];
    if (Number.isFinite(summary.sampleCount)) {
      metaPills.push(`<span>统计 ${esc(summary.sampleCount)} 场</span>`);
    }
    if (Number.isFinite(summary.clears) || Number.isFinite(summary.fails)) {
      metaPills.push(summary.kingBattle
        ? `<span>${esc(summary.clears)} 场击倒 / ${esc(summary.fails)} 场未击倒</span>`
        : `<span>${esc(summary.clears)} 场通过 / ${esc(summary.fails)} 场失败</span>`);
    }
    if (Number.isFinite(summary.avgWaves)) {
      const denominator = summary.waveCount == null ? '' : ' / ' + summary.waveCount;
      metaPills.push(`<span>平均通过 ${esc(fmtNum(summary.avgWaves))}${esc(denominator)} 波</span>`);
    }
    if (summary.gradeGroups?.length > 1) {
      for (const group of summary.gradeGroups) {
        const points = summary.operation === 'sum' ? group.sum : group.avg;
        metaPills.push(`<span>${esc(group.grade)} · ${esc(fmtNum(points))} 分（${esc(group.count)} 场）</span>`);
      }
    }
    if (summary.minDisplay && summary.maxDisplay) {
      metaPills.push(`<span>单场范围 ${esc(summary.minDisplay)}–${esc(summary.maxDisplay)}</span>`);
    }

    let html = `<section class="search-summary-card">`
      + `<div class="search-summary-label">${esc(summary.label || '统计结果')}</div>`
      + `<div class="search-summary-value">${esc(summary.displayValue ?? '—')}</div>`
      + (metaPills.length ? `<div class="search-summary-meta">${metaPills.join('')}</div>` : '')
      + `</section>`;

    if (summary.best) {
      html += summary.best.map(({label, job, displayValue}) =>
        `<div class="search-subblock"><div class="search-subblock-title">${esc(label)}</div>`
        + renderJobCard(job, {spec:result.spec, rankLabel:'最高单场', displayValue}) + '</div>'
      ).join('');
    } else if (summary.bestJob && summary.bestJob.id) {
      const bestVal = summary.bestDisplayValue
        || (Number.isFinite(summary.max)
          ? `${fmtNum(summary.max)}${summary.unit ? summary.unit : ''}`
          : `${(summary.bestJob.players?.find(p => p.me) ?? summary.bestJob.players?.[0])?.eggs ?? summary.bestJob.eggs ?? '—'} 蛋`);
      html += `<div class="search-subblock">`
        + `<div class="search-subblock-title">最高单场</div>`
        + `<div class="search-result-list">${renderJobCard(summary.bestJob, {
          spec: result.spec,
          rankLabel: '最高单场',
          displayValue: bestVal
        })}</div>`
        + `</div>`;
    }

    if (Array.isArray(summary.recentJobs) && summary.recentJobs.length) {
      html += `<div class="search-subblock">`
        + `<div class="search-subblock-title">相关对局（点击跳转）</div>`
        + `<div class="search-result-list search-recent-list">${summary.recentJobs.map((job, i) => {
          if (summary.recentBossValues) {
            return renderJobCard(job, {spec:result.spec, compact:true,
              metricLabel:summary.metric.boss, displayValue:summary.recentBossValues[i]});
          }
          const person = target ? job.players?.find(p => p.key === target.key)
            : job.players?.find(p => p.me) ?? job.players?.[0];
          const metricText = person && Number.isFinite(person.eggs) && Number.isFinite(person.kills)
            ? `搬蛋 ${person.eggs} · 击杀 ${person.kills}`
            : (Number.isFinite(job.eggs) ? `团队 ${job.eggs} 蛋` : '');
          return renderJobCard(job, { spec:result.spec, displayValue: metricText, compact: true });
        }).join('')}</div>`
        + `</div>`;
    }

    return html;
  }

  function renderItems(result) {
    const items = Array.isArray(result.items) ? result.items : [];
    if (!items.length) return '';
    return `<div class="search-result-list">${items.map(item => renderJobCard(item.job, {
      spec: result.spec,
      rankLabel: item.rank != null ? `#${item.rank}` : '',
      tied: Boolean(item.tied),
      displayValue: item.displayValue ?? '',
      secondary: item.secondary || ''
    })).join('')}</div>`;
  }

  function renderEmpty(result) {
    const status = result.status || 'no_matches';
    const fallbackMessages = {
      no_data: '当前还没有可查询的本地战绩记录。',
      no_matches: '没有找到符合条件的对局记录。',
      unrecognized: '暂时没看懂这个查询条件。'
    };
    const hints = {
      no_data: '请先在「数据与同步」中导入记录或连接账号同步战绩。',
      no_matches: '可以放宽地图、怪物、波次或排班范围条件，或点击上方快捷示例重试。',
      unrecognized: '试试加上具体指标（如杀怪、搬蛋、胜率）或地图/怪物名称，也可以直接点击上方快捷示例。'
    };
    const message = result.message || fallbackMessages[status] || fallbackMessages.no_matches;
    const hint = result.hint || hints[status] || hints.no_matches;
    const excludedNote = Number(result.excludedCount) > 0
      ? `<p class="search-empty-note">${renderExclusions(result)}</p>`
      : '';
    return `<div class="search-empty" role="status">`
      + `<p class="search-empty-title">${esc(message)}</p>`
      + `<p class="search-empty-hint">${esc(hint)}</p>`
      + excludedNote
      + `</div>`;
  }

  function renderTeammates(result) {
    const choosing = result.status === 'ambiguous_teammate';
    const rows = choosing ? result.spec.choices.map(player => ({player, count:player.count})) : result.items;
    const byRate = result.spec.teammateRate;
    const action = byRate ? '查看同场记录' : result.spec.filters.rule === 'TEAM_CONTEST' ? '对比竞赛表现'
      : result.spec.period || ['previous_shift','chosen_shift'].includes(result.spec.scope) ? '对比该时段表现'
      : result.spec.scope === 'current_shift' ? '对比本期表现' : '对比同场表现';
    const metric = result.spec.teammateMetric;
    const cards = rows.map(({player, rank, count, clears, rate, average}, i) =>
      `<button type="button" class="search-person" data-search-person="${i}">`
      + (rank ? `<strong>#${rank}</strong>` : '')
      + identity(player)
      + (metric
        ? `<span class="search-person-count">统计 ${count} 场</span><strong class="search-person-rate">${fmtNum(average)} ${metric === 'eggs' ? '颗' : '只'}</strong>`
        : byRate
        ? `<span class="search-person-count">${result.spec.filters.king ? '击倒' : '通过'} ${clears} / ${count} 场</span><strong class="search-person-rate">${fmtNum(rate)}%</strong>`
        : `<span class="search-person-count">同场 ${count} 场</span>`
          + (Number.isFinite(rate) ? `<span>通过率 ${fmtNum(rate)}%</span>` : ''))
      + `<span class="search-person-action">${choosing ? '选择' : action}</span></button>`
    );
    const limit = choosing ? cards.length : result.spec.limit;
    // Short ranges can have hundreds of perfect records. Keep every tie
    // accessible without pushing the entire list into the initial view.
    const more = cards.length > limit
      ? `<details class="search-rate-ties"><summary>另有 ${cards.length-limit} 人并列第 ${rows[limit].rank} 名</summary>`
        + `<div class="search-result-list">${cards.slice(limit).join('')}</div></details>` : '';
    return `<div class="search-result-list">${cards.slice(0,limit).join('')}${more}</div>`;
  }

  function renderPlayerStats(result) {
    const {rows, operation} = result.summary;
    const compare = result.kind === 'comparison';
    const self = result.spec.subject === 'me';
    const label = {avg:'场均',sum:'合计',max:'最高单场',min:'最低单场'}[operation];
    const header = `<tr><th scope="col">${label}</th>` + (self || compare ? '<th scope="col">我</th>' : '')
      + (self ? '' : '<th scope="col">队友</th>') + (compare ? '<th scope="col">我 − 队友</th>' : '') + '</tr>';
    const body = rows.map(({metric, sampleCount, me, teammate, delta}) => {
      const difference = delta === 0 ? '0' : Math.abs(delta) < 0.05
        ? (delta > 0 ? '+<0.1' : '−<0.1') : (delta > 0 ? '+' : '−') + fmtNum(Math.abs(delta));
      return `<tr><th scope="row"><span>${esc(metric.label.replace(/^个人/,''))}</span>`
        + `<small>${sampleCount} 场</small></th>`
        + (self ? `<td class="search-self-value">${fmtNum(me)}</td>` : compare ? `<td>${fmtNum(me)}</td>` : '')
        + (self ? '' : `<td class="search-peer-value">${fmtNum(teammate)}</td>`)
        + (compare ? `<td>${esc(difference)}</td>` : '') + '</tr>';
    }).join('');
    return `<div class="search-comparison"><table><thead>${header}</thead><tbody>${body}</tbody></table></div>`
      + (compare && rows.length > 1 ? '<p class="search-comparison-note">只对比双方都有该项结算的同场记录。</p>' : '');
  }

  function renderPlayerRadar(result) {
    const jobs = result.comparisonJobs;
    if (!jobs.length) {
      return '<div class="search-empty"><p>符合条件的同场记录都来自团队打工竞赛。</p>'
        + '<p>在问题中加上「竞赛」，即可单独对比这些场次。</p></div>';
    }
    const radar = window.SalmonRadar;
    const self = result.spec.subject === 'me';
    const options = {method:radar.selectedMethod('player')};
    const {me, peer} = self ? {me:radar.model(jobs, options)} : radar.playerModels(jobs, result.spec.player.key, options);
    if (!me.count) return '<div class="search-empty">暂无完整的四人结算数据，无法绘制五维图。</div>';
    const plot = self ? radar.plot(me, {personal:true})
      : window.SalmonRadarCompare.comparisonPlot(me, peer, '我与队友的同场五维图', '绿色实线代表我，紫色虚线代表队友。');
    const rows = me.rows.map((d, i) => `<tr><th scope="row">${d.key === 'deaths' ? '生存' : esc(d.label)}</th>`
      + `<td>${fmtNum(d.index)}%</td>`
      + (peer ? `<td class="search-peer-value">${fmtNum(peer.rows[i].index)}%</td>` : '') + '</tr>').join('');
    const contestNote = self || result.kind !== 'profile' ? ''
      : jobs.length < result.matchedCount ? `<span>对比已排除 ${result.matchedCount - jobs.length} 场团队打工竞赛。</span>`
      : jobs.some(j => j.rule === 'TEAM_CONTEST') ? '<span>竞赛分工不同，个人数据仅供参考</span>' : '';
    const shareNotes = '<p>全队场均的四分之一为 100%。被救援越少，生存指数越高，最高 200%。</p>';
    const indexNotes = self ? radar.leadNotes.slice(0,3).map(note=>`<p>${note}</p>`).join('')
      : `<p>双方每场各与另外三人比较，领先得 1 分，平手得半分，落后得 0 分。被救援越少，生存得分越高。</p><p>${radar.performanceIndex.formula}</p>`;
    const notes = me.count < 2 ? shareNotes : `<div class="search-radar-rules">
      <div aria-hidden="${!me.lead}">${indexNotes}</div>
      <div aria-hidden="${me.lead}">${shareNotes}</div>
    </div>`;
    return `<div class="search-player-radar">
      ${radar.figure(me, plot)}
      <div class="search-radar-values">
        <div class="radar-legend"><span><i class="radar-key personal"></i>我</span>${peer ? '<span><i class="radar-key historical"></i>队友</span>' : ''}<span><i class="radar-key ${self ? 'baseline' : 'reference'}"></i>${me.lead?radar.performanceIndex.parity:'100% 均分基准'}</span></div>
        <div class="search-comparison"><table><thead><tr><th scope="col">${me.lead?radar.performanceIndex.label:'指数'}</th><th scope="col">我</th>${peer ? '<th scope="col">队友</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>
      </div>
      <div class="search-radar-notes"><strong>五维图采用 ${me.count} 场完整的四人结算。</strong>${contestNote}
        ${notes}
      </div>
      ${window.SalmonRadarExport?.controls(jobs,{id:'search-radar',available:true})??''}
    </div>`;
  }

  function bindPlayerViews(results, result) {
    const panel = results.querySelector?.('#search-player-panel');
    if (!panel) return;
    const buttons = results.querySelectorAll('[data-player-view]');
    const viewKey = result.spec.player?.key ?? selfRadarKey;
    function refreshRadar() {
      panel.innerHTML = renderPlayerRadar(result);
      window.SalmonRadar.bindMethod(results, 'player', refreshRadar);
      if (panel.querySelector?.('[data-radar-export-menu]')) {
        const player = result.spec.subject === 'me' ? null : result.spec.player;
        const scope = result.tags.filter(t => t.startsWith('范围：')).join(' · ');
        window.SalmonRadarExport.bind(result.comparisonJobs,null,window.SALMON_DATA.player??'',{
          root:panel,method:window.SalmonRadar.selectedMethod('player'),
          search:{key:player?.key,name:player?.name,scope}
        });
      }
    }
    const select = button => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      const radar = button.dataset.playerView === 'radar';
      radarPlayerKey = radar ? viewKey : null;
      if (radar) refreshRadar();
      else panel.innerHTML = renderPlayerStats(result);
      for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
    };
    for (const button of buttons) {
      button.onclick = () => select(button);
      if (button.dataset.playerView === 'radar' && viewKey === radarPlayerKey) select(button);
    }
  }

  function renderResult(result) {
    if (!result) return renderInitialGuide();
    const tagsHtml = renderTags(result.tags, result.spec)
      + (result.ok ? renderWeaponScope(result.spec) : '');
    if (result.status === 'ambiguous_teammate' && result.spec.choices) {
      return tagsHtml + renderHeadline(result) + renderTeammates(result);
    }
    if (result.spec?.problem || result.spec?.scopeError || result.spec?.scopeConflict || result.status === 'no_previous_shift') {
      return tagsHtml + renderHeadline(result);
    }
    const isEmpty = !result.ok || result.kind === 'empty'
      || result.status === 'no_data'
      || result.status === 'no_matches'
      || result.status === 'unrecognized';

    if (isEmpty) {
      return `${tagsHtml}${renderEmpty(result)}`;
    }

    const headlineHtml = renderHeadline(result);
    if (result.kind === 'grouped') {
      return tagsHtml + headlineHtml + result.groups.map(group =>
        `<section class="search-subblock"><h3 class="search-mode-heading">${esc(group.label)}</h3>`
        + renderHeadline(group) + renderItems(group) + '</section>'
      ).join('');
    }
    if (result.kind === 'teammates') return tagsHtml + headlineHtml + renderTeammates(result);
    if (result.kind === 'comparison' || result.kind === 'profile') {
      return tagsHtml + headlineHtml + `<div id="search-player-panel">${renderPlayerStats(result)}</div>`;
    }
    if (result.kind === 'aggregate' && result.summary) {
      return `${tagsHtml}${headlineHtml}${renderAggregate(result)}`;
    }

    const listHtml = renderItems(result);
    if (!listHtml) {
      return `${tagsHtml}${renderEmpty(result)}`;
    }
    return `${tagsHtml}${headlineHtml}${listHtml}`;
  }

  function renderChipsMarkup(queries) {
    return queries
      .map(q => `<button type="button" class="search-chip" data-search-chip="${esc(q)}">${esc(q)}</button>`)
      .join('');
  }

  function findClosest(target, selector, attrName) {
    if (!target) return null;
    if (typeof target.closest === 'function') return target.closest(selector);
    let node = target;
    while (node) {
      if (node.getAttribute && node.getAttribute(attrName) !== null) return node;
      if (node.dataset && attrName === 'data-search-job' && node.dataset.searchJob) return node;
      if (node.dataset && attrName === 'data-search-chip' && node.dataset.searchChip) return node;
      node = node.parentNode;
    }
    return null;
  }

  function jumpToJob(jobId) {
    if (!jobId) return;
    close();
    const targetHash = '#' + jobId;
    if (location.hash === targetHash) {
      const evt = typeof HashChangeEvent === 'function'
        ? new HashChangeEvent('hashchange')
        : new Event('hashchange');
      window.dispatchEvent(evt);
    } else {
      location.hash = jobId;
    }
  }

  let wiredDialog = null;
  let chipSelection = null;
  let completion = null;
  let searchGuide = null;
  let playerResult = null;
  const selfRadarKey = Symbol('self');
  let radarPlayerKey = null;
  let pickedShiftId = null;

  function updateShiftButton(dialog) {
    const button = dialog.querySelector('#search-shift-picker');
    if (!button) return;
    const options = window.SalmonSearchEngine.shiftOptions(window.SALMON_DATA);
    const item = options.find(s=>s.shiftId===pickedShiftId);
    button.disabled = !options.length;
    button.setAttribute('aria-pressed',String(!!pickedShiftId));
    button.textContent = item ? [item.dates.slice(5,10).replace('-','/'),item.stage].filter(Boolean).join(' · ') : '选排班';
    button.title = item?.insertText ?? '选排班';
  }

  function replaceWrittenScope(input) {
    for (const node of [...input.childNodes]) {
      const value = node.dataset?.guideQuery ?? node.data;
      if (!value || value.normalize('NFKC').length !== value.length) continue;
      const {scopeSpans} = window.SalmonSearchEngine.parseQuery(value,window.SALMON_DATA,getCurrentShiftId());
      if (!scopeSpans?.length) continue;
      if (node.dataset?.guideQuery) { node.remove(); continue; }
      const leading = value.length - value.trimStart().length;
      for (const [start,end] of scopeSpans.sort((a,b)=>b[0]-a[0])) {
        node.deleteData(leading+start,end-start);
      }
    }
  }

  function focusQuery(input) {
    if (!input) return;
    input.focus();
    if (input.textContent) document.getSelection()?.selectAllChildren(input);
  }

  // A completed name is a non-editable inline element. Only offer replacements
  // in the plain text at the caret, never across an existing name.
  function editableText(input) {
    const selection = document.getSelection();
    if (!selection?.isCollapsed || document.activeElement !== input) return null;
    input.normalize();
    let {anchorNode: node, anchorOffset: offset} = selection;
    if (node === input) {
      node = input.childNodes[offset - 1];
      offset = node?.length;
    }
    if (node?.nodeType !== 3 || node.parentNode !== input || !offset) return null;
    return {node, offset};
  }

  function nameToken(item) {
    const token = document.createElement('span');
    token.contentEditable = 'false';
    token.className = 'search-token';
    token.dataset.type = item.type;
    if (item.player) token.dataset.playerKey = item.player.key;
    token.textContent = item.insertText;
    return token;
  }

  function insertName(input, node, item) {
    const token = nameToken(item);
    const range = document.createRange();
    range.setStart(node, item.start);
    range.setEnd(node, item.end);
    range.deleteContents();
    range.insertNode(token);
    range.setStartAfter(token);
    range.collapse(true);
    input.focus({preventScroll:true});
    const selection = document.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function bindCompletion(dialog) {
    const input = dialog.querySelector('#search-input');
    const menu = dialog.querySelector('.search-completion');
    const list = dialog.querySelector('#search-options');
    if (!input || !menu || !list) return null;
    const labels = {weapon:'武器', special:'特殊武器', family:'武器类别', boss:'巨大鲑鱼', king:'头目鲑鱼', stage:'地图', teammate:'队友'};
    let items = [], active = 0, composing = false, source = null;
    const shiftButton = dialog.querySelector('#search-shift-picker');

    function dismiss() {
      if (menu.hidden) return false;
      menu.hidden = true;
      shiftButton?.setAttribute('aria-expanded','false');
      items = [];
      source = null;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      list.replaceChildren();
      return true;
    }

    function select(index) {
      list.children[active]?.setAttribute('aria-selected', 'false');
      active = (index + items.length) % items.length;
      const row = list.children[active];
      row.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', row.id);
      // Scroll only the list, not the search dialog or the underlying page.
      if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
      else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
      }
    }

    function update() {
      dismiss();
      if (composing) return;
      const run = editableText(input);
      if (!run) return;
      items = window.SalmonSearchEngine?.suggest(run.node.data, window.SALMON_DATA, run.offset) ?? [];
      if (!items.length) return;
      source = run.node;
      showOptions();
    }

    function showOptions() {
      const shifts = items[0]?.type === 'shift';
      shiftButton?.setAttribute('aria-expanded',String(shifts));
      list.innerHTML = items.map((item, index) =>
        `<div class="search-option" id="search-option-${index}" role="option" data-index="${index}" aria-selected="false">`
        + (item.type === 'shift'
          ? `<span class="search-shift-dates">${esc(item.dates)}</span><span class="search-shift-mode">${esc(item.mode)}</span><span class="search-shift-stage">${esc(item.stage)}</span>`
          : (item.player ? identity(item.player) : `<span class="search-option-name" translate="no">${esc(item.insertText)}</span>`)
        + (item.alias ? `<span class="search-option-alias" translate="no">${esc(item.alias)}</span>` : '')
        + (item.player ? `<span class="search-option-alias">同场 ${item.player.count} 场</span>` : '')
        + `<span class="search-option-type">${labels[item.type]}</span>`) + '</div>'
      ).join('');
      menu.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      select(shifts ? Math.max(0,items.findIndex(s=>s.shiftId===pickedShiftId)) : 0);
    }

    function openShifts() {
      dismiss();
      items = window.SalmonSearchEngine.shiftOptions(window.SALMON_DATA);
      if (!items.length) return;
      input.focus({preventScroll:true});
      dialog.querySelector('.search-body').scrollTop = 0;
      showOptions();
    }
    shiftButton?.addEventListener('click',openShifts);

    function accept(index) {
      const item = items[index];
      if (item?.type === 'shift') {
        if (source?.parentNode === input) {
          source.deleteData(item.start,item.end-item.start);
          document.getSelection()?.collapse(source,item.start);
        }
        replaceWrittenScope(input);
        pickedShiftId = item.shiftId;
        const checked = dialog.querySelector('input[name="search-scope"]:checked');
        if (checked) checked.checked = false;
        updateShiftButton(dialog);
        run(input.textContent);
        return;
      }
      if (!item || source?.parentNode !== input) return dismiss();
      chipSelection = null;
      insertName(input, source, item);
      dismiss();
    }

    function enter() {
      const item = items[active];
      if (item?.type === 'shift') return accept(active);
      const submit = !item || source.data.slice(item.start, item.end) === item.insertText;
      if (item) accept(active);
      if (submit) dialog.querySelector('#search-form').requestSubmit();
    }

    input.addEventListener('compositionstart', () => { composing = true; dismiss(); });
    input.addEventListener('compositionend', () => { composing = false; update(); });
    input.addEventListener('beforeinput', e => {
      if (!composing && !e.isComposing && ['insertParagraph','insertLineBreak'].includes(e.inputType)) {
        e.preventDefault();
        enter();
      }
    });
    input.addEventListener('input', e => { if (!e.isComposing) update(); });
    input.addEventListener('click', update);
    input.addEventListener('blur', dismiss);
    input.addEventListener('keyup', e => {
      if (!e.isComposing && ['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) update();
    });
    input.addEventListener('keydown', e => {
      if (composing || e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        enter();
      } else if (!items.length) {
        return;
      } else if (e.key === 'Escape') {
        e.preventDefault();
        dismiss();
      } else if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) {
        dismiss();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        select(active + (e.key === 'ArrowDown' ? 1 : -1));
      } else if (e.key === 'Tab') {
        e.preventDefault();
        accept(active);
      }
    });
    // Keep focus and the original selection range when clicking a suggestion.
    list.addEventListener('mousedown', e => e.preventDefault());
    list.addEventListener('click', e => {
      const row = e.target.closest('[role="option"]');
      if (row) accept(Number(row.dataset.index));
    });
    dialog.addEventListener('close', () => { composing = false; dismiss(); });
    return { dismiss, update, openShifts, isComposing: () => composing };
  }

  // Guide buttons append rather than replacing selected text. Opening search
  // selects the old query, which may already contain an ID-bound teammate.
  function appendGuideWord(input, button) {
    chipSelection = null;
    const word = button.dataset.guideWord;
    const pickPlayer = word.endsWith('@') && !button.dataset.type;
    const label = button.firstElementChild?.textContent ?? button.textContent;
    // Keep ranking limits and hazard bounds editable in every language.
    const bound = word.match(/^危险度([<>≥≤=]\d+)$/)?.[1];
    const suffix = pickPlayer ? '@' : bound ?? '';
    const raw = word.slice(0, word.length - suffix.length);
    const visible = label.slice(0, label.length - suffix.length).trimEnd();
    if (!input.textContent) input.replaceChildren();
    if (button.dataset.type || (visible !== raw && !/^(前|倒数)\d+场$/.test(raw))) {
      // A translated label isn't necessarily a valid search keyword.
      const token = nameToken({type:button.dataset.type ?? 'keyword', insertText:visible});
      token.dataset.guideQuery = raw;
      input.append(token);
    } else if (raw) {
      input.append(visible);
    }
    if (suffix) input.append(suffix);
    if (pickPlayer || !window.matchMedia?.('(pointer:coarse)').matches) {
      input.focus({preventScroll:true});
      document.getSelection()?.collapse(input, input.childNodes.length);
      if (pickPlayer) completion?.update();
    }
    input.scrollTop = input.scrollHeight;
  }

  function bindGuide(dialog) {
    const toggle = dialog.querySelector('#guide-toggle');
    const guide = dialog.querySelector('#search-guide');
    if (!toggle || !guide) return null;
    const tabs = [...guide.querySelectorAll('[role="tab"]')];
    const panel = guide.querySelector('#guide-page');
    let current = tabs[0];

    function show(tab) {
      current = tab;
      for (const t of tabs) {
        t.setAttribute('aria-selected', String(t === tab));
        t.tabIndex = t === tab ? 0 : -1;
      }
      panel.setAttribute('aria-labelledby', tab.id);
      panel.innerHTML = renderGuidePage(tab.dataset.guideTab);
      panel.scrollTop = 0;
    }

    function dismiss() {
      if (guide.hidden) return false;
      if (guide.contains(document.activeElement)) toggle.focus({preventScroll:true});
      guide.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      return true;
    }

    toggle.addEventListener('click', () => {
      if (dismiss()) return;
      completion?.dismiss();
      guide.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      show(current);
      dialog.querySelector('.search-body').scrollTop = 0;
    });
    guide.addEventListener('click', e => {
      const tab = e.target.closest('[data-guide-tab]');
      if (tab) show(tab);
      const button = e.target.closest('[data-guide-word]');
      if (button?.dataset.guideWord === '选排班') {
        dismiss();
        completion?.openShifts();
      } else if (button) appendGuideWord(dialog.querySelector('#search-input'), button);
    });
    guide.addEventListener('keydown', e => {
      if (e.target !== current) return;
      const i = tabs.indexOf(current);
      const next = {ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:tabs.length-1}[e.key];
      if (next == null) return;
      e.preventDefault();
      show(tabs[(next + tabs.length) % tabs.length]);
      current.focus();
    });
    dialog.addEventListener('close', dismiss);
    return {dismiss, refresh:() => { if (!guide.hidden) show(current); }};
  }

  function ensureDialogContent(dialog) {
    const chipsHtml = renderChipsMarkup(getQuickQueries());
    if (!dialog.querySelector('#search-form')) {
      dialog.innerHTML = `<header class="search-header">`
        + `<h2 id="search-title">搜索战绩</h2>`
        + `<button id="guide-toggle" type="button" aria-expanded="false" aria-controls="search-guide"><span aria-hidden="true">?</span>检索说明</button>`
        + `<button type="button" class="close-chat" data-search-close aria-label="关闭战绩搜索">×</button>`
        + `</header>`
        + `<div class="search-body">`
        + `<form id="search-form" class="search-form" role="search">`
        + `<div id="search-input" contenteditable="plaintext-only" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="search-options" aria-placeholder="输入 @ 选择队友，也可以输入地图、武器或怪物的俗称" spellcheck="false" enterkeyhint="search" aria-label="输入搜索问题"></div>`
        + `<button type="submit" class="button primary">搜索</button>`
        + `<div class="search-completion" hidden>`
        + `<div id="search-options" role="listbox" aria-label="名称补全"></div>`
        + `<div class="search-option-help"><span>↑ ↓ 选择</span><span>Tab / Enter 补全</span><span>Esc 收起</span></div></div>`
        + `</form>`
        + `<div class="search-scope"><span id="search-scope-label">范围</span>`
        + `<div class="search-scope-switch" role="radiogroup" aria-labelledby="search-scope-label" aria-describedby="search-scope-note">`
        + `<label><input type="radio" name="search-scope" value="all" checked><span>全部</span></label>`
        + `<label><input type="radio" name="search-scope" value="current_shift"><span>当期</span></label></div>`
        + `<button type="button" id="search-shift-picker" aria-controls="search-options" aria-haspopup="listbox" aria-expanded="false">选排班</button>`
        + `<span id="search-scope-note">问题中的排班或日期优先。</span></div>`
        + renderGuideShell()
        + `<div class="search-chips" role="group" aria-label="快捷示例问题">${chipsHtml}</div>`
        + `<div id="search-results" aria-live="polite">${renderInitialGuide()}</div>`
        + `</div>`;
    } else {
      const chipsWrap = dialog.querySelector('.search-chips');
      if (chipsWrap) chipsWrap.innerHTML = chipsHtml;
    }

    updateShiftButton(dialog);
    if (wiredDialog !== dialog) {
      wiredDialog = dialog;
      completion = bindCompletion(dialog);
      searchGuide = bindGuide(dialog);
      const hideTip = () => {
        const tip = dialog.querySelector('#exclusion-tip');
        if (tip) tip.hidden = true;
      };
      dialog.querySelector('.search-body')?.addEventListener?.('scroll', hideTip);
      window.addEventListener('resize', hideTip);

      dialog.addEventListener('change', e => {
        if (e.target?.id === 'search-rate-min') {
          run(dialog.querySelector('#search-input').textContent, {minSharedJobs:Number(e.target.value)});
          dialog.querySelector('#search-rate-min')?.focus({preventScroll:true});
          return;
        }
        if (e.target?.name !== 'search-scope') return;
        pickedShiftId = null;
        updateShiftButton(dialog);
        run(dialog.querySelector('#search-input').textContent, {keepGuide:true});
      });

      dialog.addEventListener('submit', e => {
        const form = findClosest(e.target, '#search-form', 'id');
        if (!form && e.target?.id !== 'search-form') return;
        e.preventDefault();
        if (completion?.isComposing()) return;
        const input = dialog.querySelector('#search-input');
        run(input.textContent);
      });

      dialog.addEventListener('click', e => {
        if (e.target === dialog) {
          close();
          return;
        }
        const closeBtn = findClosest(e.target, '[data-search-close]', 'data-search-close');
        if (closeBtn) {
          close();
          return;
        }
        const chip = findClosest(e.target, '[data-search-chip]', 'data-search-chip');
        if (chip) {
          const query = chip.dataset?.searchChip ?? chip.getAttribute?.('data-search-chip') ?? chip.textContent ?? '';
          chipSelection = { query, label: window.SalmonI18n?.t(query) ?? query };
          run(chipSelection.label);
          return;
        }
        const board = findClosest(e.target, '[data-search-board]', 'data-search-board')?.dataset?.searchBoard;
        if (board && playerResult) {
          run(dialog.querySelector('#search-input').textContent, {board});
          dialog.querySelector('.search-boards [aria-pressed="true"]')?.focus({preventScroll:true});
          return;
        }
        const row = findClosest(e.target, '[data-search-person]', 'data-search-person');
        if (row && playerResult) {
          const index = Number(row.dataset.searchPerson);
          const {spec,items} = playerResult;
          const player = spec.choices?.[index] ?? items[index]?.player;
          if (!player) return;
          const input = dialog.querySelector('#search-input');
          const rule = window.SalmonSearchEngine.ALIASES.rules[spec.filters.rule]?.[0] ?? '';
          const {before, after} = spec.resolve ?? {before:spec.scopeText + rule + '我和', after:'对比'};
          const token = nameToken({type:'teammate',player,insertText:'@' + player.name + '#' + player.tag});
          input.replaceChildren(before, token, after);
          run(input.textContent);
          return;
        }
        const card = findClosest(e.target, '[data-search-job]', 'data-search-job');
        if (card) {
          e.preventDefault();
          const jobId = card.dataset?.searchJob ?? card.getAttribute?.('data-search-job');
          jumpToJob(jobId);
        }
      });

      dialog.addEventListener('cancel', e => {
        e.preventDefault();
        if (!completion?.isComposing() && !completion?.dismiss() && !searchGuide?.dismiss()) close();
      });
    }
  }

  function run(rawText, {keepGuide = false, minSharedJobs, board} = {}) {
    completion?.dismiss();
    if (!keepGuide) searchGuide?.dismiss();
    const previousSpec = playerResult?.spec;
    playerResult = null;
    const text = String(rawText ?? '').trim();
    if (text !== chipSelection?.label) chipSelection = null;
    const dialog = getDialog();
    const input = dialog?.querySelector('#search-input');
    const resultsEl = dialog?.querySelector('#search-results');

    // Keep accepted names intact when submitting, reopening or refreshing.
    if (input && input.textContent !== String(rawText ?? '')) {
      input.textContent = String(rawText ?? '');
    }

    if (!text && !pickedShiftId) {
      if (resultsEl) resultsEl.innerHTML = renderInitialGuide();
      return null;
    }

    const engine = window.SalmonSearchEngine;
    let result;
    if (engine && typeof engine.search === 'function') {
      // The visible nameplate can change on sync. Bind selected tokens to the
      // stable player key and never switch to a different player with that name.
      const query = input?.querySelector?.('[data-player-key],[data-guide-query]')
        ? Array.from(input.childNodes, node => {
          if (node.dataset?.playerKey) return '@#' + node.dataset.playerKey + ' ';
          return node.dataset?.guideQuery ?? node.textContent;
        }).join('')
        : text;
      const defaultScope = pickedShiftId ? 'chosen_shift' : dialog?.querySelector('input[name="search-scope"]:checked')?.value ?? 'all';
      const question = chipSelection?.query ?? (query || '记录');
      if (previousSpec?.raw === question.trim()) {
        minSharedJobs ??= previousSpec.minSharedJobs;
        board ??= previousSpec.teammateBoard;
      }
      result = engine.search(question, window.SALMON_DATA, getCurrentShiftId(), {defaultScope,pickedShiftId,minSharedJobs,board});
      if (result.spec.teammateBoard || result.spec.choices) playerResult = result;
    } else {
      result = {
        ok: false,
        status: 'no_data',
        spec: { raw: text },
        kind: 'empty',
        totalCandidateJobs: 0,
        excludedCount: 0,
        matchedCount: 0,
        items: [],
        tieCount: 0,
        summary: null,
        tags: [],
        message: '搜索引擎尚未加载完成，请稍后重试。'
      };
    }

    if (resultsEl) {
      resultsEl.innerHTML = renderResult(result);
      bindExclusionHelp(resultsEl);
      if (result.comparisonJobs) bindPlayerViews(resultsEl, result);
      const body = dialog.querySelector('.search-body');
      if (body) body.scrollTop = 0;
    }
    return result;
  }

  function refresh() {
    const dialog = getDialog();
    if (!isDialogOpen(dialog)) return;
    ensureDialogContent(dialog);
    searchGuide?.refresh();
    run(dialog.querySelector('#search-input')?.textContent, {keepGuide:true});
  }

  function anotherDialogOpen() {
    return Boolean(document.querySelector('dialog[open]:not(#search-dialog)'));
  }

  function open(initialQuery) {
    const dialog = getDialog();
    if (!dialog || anotherDialogOpen()) return false;
    ensureDialogContent(dialog);

    if (!isDialogOpen(dialog)) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
        try { dialog.open = true; } catch {}
      }
    }

    const input = dialog.querySelector('#search-input');
    // Imports, sync and shift changes may have happened while closed.
    run(typeof initialQuery === 'string' ? initialQuery : input?.textContent);
    focusQuery(input);
    return true;
  }

  function close() {
    radarPlayerKey = null;
    completion?.dismiss();
    const dialog = getDialog();
    if (!dialog || !isDialogOpen(dialog)) return;
    if (typeof dialog.close === 'function' && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
      try { dialog.open = false; } catch {}
    }
  }

  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || completion?.isComposing() || anotherDialogOpen()) return;
    const key = typeof e.key === 'string' ? e.key.toLowerCase() : '';
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === 'k') {
      e.preventDefault();
      const dialog = getDialog();
      if (isDialogOpen(dialog)) {
        focusQuery(dialog.querySelector('#search-input'));
      } else {
        open();
      }
      return;
    }
    if (key === 'escape') {
      const dialog = getDialog();
      if (isDialogOpen(dialog)) {
        e.preventDefault();
        const tip = dialog.querySelector('#exclusion-tip');
        if (tip && !tip.hidden) tip.hidden = true;
        else if (!searchGuide?.dismiss()) close();
      }
    }
  });

  window.addEventListener('salmon-language-change', () => {
    completion?.dismiss();
    searchGuide?.refresh();
    const input = getDialog()?.querySelector('#search-input');
    if (!chipSelection || !input || input.textContent !== chipSelection.label) return;
    chipSelection.label = window.SalmonI18n.t(chipSelection.query);
    input.textContent = chipSelection.label;
  });

  window.addEventListener('hashchange', () => {
    const dialog = getDialog();
    if (isDialogOpen(dialog)) close();
  });

  return { open, close, run, refresh, renderResult };
})();
