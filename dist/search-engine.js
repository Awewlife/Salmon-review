'use strict';
window.SalmonSearchEngine = (() => {
  const DEFAULT_FILTERS = Object.freeze({
    rule: null,
    stage: null,
    weapon: null,
    special: null,
    boss: null,
    king: null,
    kingClear: null,
    teammate: null,
    event: null,
    tide: null,
    outcome: null,
    failedWave: null,
    minHazard: null,
    maxHazard: null,
    minHazardExclusive: null,
    maxHazardExclusive: null,
    grade: null
  });

  const DEFAULT_SPEC = Object.freeze({
    raw: '',
    scope: 'all',
    shiftId: null,
    period: null,
    scopeText: '',
    excludeInvalid: true,
    filters: DEFAULT_FILTERS,
    subject: 'me',
    player: null,
    metric: null,
    operation: null,
    limit: 5,
    confidence: 0,
    matchedTokens: Object.freeze([]),
    tags: Object.freeze([])
  });

  const METRICS = Object.freeze({
    'me.kills': Object.freeze({ key: 'me.kills', label: '个人击杀', unit: '只', summable: true }),
    'me.eggs': Object.freeze({ key: 'me.eggs', label: '个人搬蛋', unit: '颗', summable: true }),
    'me.assist': Object.freeze({ key: 'me.assist', label: '个人协助搬蛋', unit: '颗', summable: true }),
    'me.power': Object.freeze({ key: 'me.power', label: '个人红蛋', unit: '颗', summable: true }),
    'me.rescues': Object.freeze({ key: 'me.rescues', label: '个人救援', unit: '次', summable: true }),
    'me.deaths': Object.freeze({ key: 'me.deaths', label: '个人被救援', unit: '次', summable: true }),
    'team.eggs': Object.freeze({ key: 'team.eggs', label: '团队搬蛋', unit: '颗', summable: true }),
    'team.kills': Object.freeze({ key: 'team.kills', label: '团队击杀', unit: '只', summable: true }),
    'team.power': Object.freeze({ key: 'team.power', label: '团队红蛋', unit: '颗', summable: true }),
    'boss.me': Object.freeze({ key: 'boss.me', label: '个人击杀', unit: '只', summable: true }),
    'boss.team': Object.freeze({ key: 'boss.team', label: '团队击杀', unit: '只', summable: true }),
    'boss.appeared': Object.freeze({ key: 'boss.appeared', label: '出现数量', unit: '只', summable: true }),
    'hazard': Object.freeze({ key: 'hazard', label: '危险度', unit: '%', summable: false }),
    'gradePoint': Object.freeze({ key: 'gradePoint', label: '段位分数', unit: '', summable: true }),
    'passedWaves': Object.freeze({ key: 'passedWaves', label: '通过波次', unit: '波', summable: true }),
    'jobPoint': Object.freeze({ key: 'jobPoint', label: '打工点数', unit: 'p', summable: true }),
    'scales.gold': Object.freeze({ key: 'scales.gold', label: '金鳞片', unit: '片', summable: true }),
    'scales.silver': Object.freeze({ key: 'scales.silver', label: '银鳞片', unit: '片', summable: true }),
    'scales.bronze': Object.freeze({ key: 'scales.bronze', label: '铜鳞片', unit: '片', summable: true }),
    'scales.total': Object.freeze({ key: 'scales.total', label: '总鳞片', unit: '片', summable: true })
  });

  // The same names are used for parsing, completion and matching saved jobs.
  function withGameNames(names) {
    const terms = window.SalmonLocaleCatalog?.terms ?? {};
    return Object.freeze(Object.fromEntries(Object.entries(names).map(([name, aliases]) =>
      [name, [...new Set([...aliases, ...(terms[name] ?? [])])]])));
  }

  // Older servers can serve the search UI without the nickname endpoint.
  // A loaded file, including an empty one, always replaces these defaults.
  const fallbackNicknames = [
    '垫肩飞鱼=垃圾桶、垫肩、导弹、肩垫', '高塔鱼=塔、塔鱼、高塔', '铁球鱼=铁球', '炸弹鱼=绿帽',
    '蛇鱼=蛇', '铁板鱼=车、铁板', '鼹鼠鱼=鼹鼠', '蝙蝠鱼=伞鱼、蝙蝠',
    '柱鱼=柱子', '潜水鱼=潜水、海豚', '锅盖鱼=锅盖', '金鲑鱼=',
    '烤架鱼=烤架', '泥鲑鱼=', '直升机鲑鱼=直升机、直升機', '横纲=',
    '辰龙=竖纲', '巨颚=嘴纲', '头目联合='
  ];
  const nicknames = new Map();
  for (const line of window.SalmonidAliasText?.split(/\r?\n/) ?? fallbackNicknames) {
    const row = line.trim();
    if (!row || row.startsWith('#')) continue;
    const at = row.indexOf('=');
    if (at < 1) continue;
    const values = row.slice(at+1).split(/[、,，]/).map(s => s.trim()).filter(Boolean);
    nicknames.set(row.slice(0,at).trim(), [...new Set(values)]);
  }

  function salmonidNames(names) {
    return withGameNames(Object.fromEntries(Object.entries(names).map(([name, official]) =>
      [name, [...(nicknames.get(name) ?? []), ...official]])));
  }

  // Use the handbook classes. A Grizzco weapon belongs to its normal class
  // and also matches the cross-class 熊武器 filter. The first alias is the
  // preferred hint in Chinese, even for numeric names such as 85 and 525.
  const weaponsByClass = {
    '射击枪': {
      '.52加仑': ['52', '52加仑', '.52'],
      '.96加仑': ['96', '96加仑', '.96'],
      '专业模型枪MG': ['银喷', '銀噴', '银模'],
      '喷射清洁枪': ['蓝管', '藍管', '长枪', '长清洁', 'jet'],
      'N-ZAP85': ['85', '黑zap', '灰zap', 'zap', 'nzap'],
      '窄域标记枪': ['针管', '窄域', '針管'],
      '斯普拉射击枪': ['小绿', '小綠', '小黄', '小黃', '小绿枪', '小綠槍', 'sshot'],
      '新叶射击枪': ['新叶', '新葉', '若叶', '若葉'],
      '太空射击枪': ['大绿', '大綠', '太空枪', '太空槍', 'nova'],
      '顶尖射击枪': ['顶尖', '頂尖', '精英枪', '精英槍'],
      '广域标记枪': ['广域', '廣域', '喇叭枪'],
      'H3卷管枪': ['h3', '重管'],
      'L3卷管枪': ['l3', '轻管'],
      '开瓶喷泉枪': ['香槟', '开瓶', '開瓶', '香檳']
    },
    '滚筒': {
      '宽滚筒': ['宽刷', '宽滚', '寬滾', '寬刷'],
      '碳纤维滚筒': ['碳刷', '碳滚', '碳滾', '轻刷', '輕刷'],
      '电动马达滚筒': ['重刷', '重滚', '重滾', '大滚', '大滾', '马达', '馬達', '钢刷', '鋼刷', 'dynamo'],
      '可变式滚筒': ['钢笔', '变滚', '變滾', '变刷', '變刷', '鋼筆'],
      '斯普拉滚筒': ['中刷', '中滚', '中滾', '绿滚', '綠滾', '普通滚筒'],
      '熊先生印章滚筒': ['熊滚', '熊滾', '熊刷']
    },
    '蓄力狙击枪': {
      '14式竹筒枪·甲': ['竹狙', '竹筒', '竹子'],
      '鱿快洁α': ['鱿快洁', '魷快潔', '洗洁精', '短狙'],
      '公升4K': ['4k', '四开', '四開', '公升', '重狙'],
      '高压油管枪': ['油管', '水管', '水管狙'],
      'R-PEN/5H': ['铅笔', '鉛筆', '铅笔狙', 'rpen', '5h'],
      '斯普拉蓄力狙击枪': ['绿狙', '綠狙', '中狙', '斯普拉狙击枪'],
      '熊先生印章狙击枪': ['熊狙', '熊蓄']
    },
    '泼桶': {
      '满溢泡澡泼桶': ['浴缸', '泡澡桶', '泡泡桶', '澡盆', '泡澡'],
      '墨瀑淋': ['双管桶', '雙管桶', '双桶'],
      '爆炸泼桶': ['重桶', '爆炸桶', '爆桶', '火箭桶'],
      '飞溅泼桶': ['红桶', '紅桶', '普通桶'],
      '回旋泼桶': ['洗衣机', '洗衣機', '洗衣桶'],
      '洗笔桶': ['绿桶', '綠桶', '三角桶'],
      '熊先生印章泼桶': ['熊桶', '熊泼', '熊潑']
    },
    '旋转枪': {
      '圆珠笔': ['圆珠', '圓珠', '圆笔'],
      '审查者': ['审查', '審查', '铅笔加特林'],
      '桶装旋转枪': ['中加', '中加特林', '桶装'],
      '消防栓旋转枪': ['消防栓', '重加', '重加特林'],
      '斯普拉旋转枪': ['轻加', '輕加', '小加', '轻加特林'],
      '鹦鹉螺号47': ['鹦鹉螺', '鸚鵡螺', '螺号']
    },
    '机动枪': {
      '溅镀枪': ['牙刷', '牙刷双'],
      '四重弹跳手枪 黑': ['四滚', '四滾', '四滑', '黑四', '四滑双'],
      '灭熄FF': ['灭熄', '滅熄', 'ff双'],
      '双重清洁枪': ['红双', '紅雙', '双清', '雙清', '红双枪'],
      '开尔文525': ['525', '开尔文', '開爾文'],
      '斯普拉机动枪': ['绿双', '綠雙', '中双', '中雙'],
      '熊先生印章机动枪': ['熊双', '熊雙', '熊机动', '熊機動']
    },
    '防空伞': {
      '24式可替换伞·甲': ['竹伞', '竹傘', '24伞', '24傘', '替换伞'],
      '遮阳防空伞': ['中伞', '中傘', '遮阳伞'],
      '露营防空伞': ['重伞', '重傘', '露营伞', '露營傘', '大伞', '大傘'],
      '特工配件': ['间谍伞', '間諜傘', '特工伞', '特工傘', '轻伞'],
      '熊先生印章防空伞': ['熊伞', '熊傘', '熊先生印章防爆伞']
    },
    '爆破枪': {
      '火热爆破枪': ['热泡', '熱泡', '热爆'],
      '冲涂爆破枪': ['蜡笔', '蠟筆', '蜡笔泡'],
      '新星爆破枪': ['新星', '白泡', '月亮泡'],
      '远距爆破枪': ['长泡', '長泡', '远泡'],
      '快速爆破枪': ['快泡', '速泡'],
      '快速爆破枪 精英': ['精英泡', '长快泡', '長快泡'],
      'S-BLAST92': ['92', 's爆', 's泡', 'sblast', 's-blast'],
      '熊先生印章爆破枪': ['熊炮', '熊爆', '熊泡']
    },
    '画笔': {
      '巴勃罗': ['小巴', '小笔刷', '小筆刷', '毛笔', '毛筆'],
      '北斋': ['大笔刷', '大筆刷', '北斋刷'],
      '文森': ['文森刷', '重笔刷']
    },
    '弓': {
      'LACT-450': ['小弓', '轻弓', '輕弓', 'lact'],
      '三发猎鱼弓': ['长弓', '長弓', '三发弓', '三發弓', '中弓'],
      '邦普V': ['重弓', '邦普', '五弓', '五发弓'],
      '熊先生印章猎鱼弓': ['熊弓']
    },
    '刮水刀': {
      '巨齿刮水刀 薄荷': ['牙膏', '薄荷', '薄荷刀', '巨齿刀'],
      '工作刮水刀': ['电锯', '電鋸', '重刀', '工作刀'],
      '雨刷刮水刀': ['雨刷', '轻刀', '輕刀', '雨刷刀'],
      '熊先生印章刮水刀': ['熊刀', '熊刮']
    }
  };
  const classMembers = new Map(Object.entries(weaponsByClass).map(([group, weapons]) =>
    [group, new Set(Object.keys(weapons))]));
  classMembers.set('熊武器', new Set(Object.values(weaponsByClass)
    .flatMap(weapons => Object.keys(weapons)).filter(name => name.startsWith('熊先生印章'))));

  const ALIASES = Object.freeze({
    rules: Object.freeze({
      TEAM_CONTEST: ['团队打工竞赛','团队竞赛','打工竞赛','團隊打工競賽','團隊競賽','打工競賽','竞赛','競賽','eggstra work','バイトチームコンテスト','バチコン'],
      BIG_RUN: ['大型跑', '大跑', 'big run', 'bigrun', 'ビッグラン'],
      REGULAR: ['常规打工', '常規打工', '普通打工', '一般打工', 'regular shift', '通常バイト']
    }),
    weaponFamilies: Object.freeze({
      '射击枪': ['射击枪', '射擊槍', 'shooter', 'shooters', 'シューター'],
      '滚筒': ['滚筒', '滾筒', 'roller', 'rollers', 'ローラー'],
      '蓄力狙击枪': ['狙', '狙击枪', '狙擊槍', '蓄力狙擊槍', 'charger', 'chargers', 'チャージャー'],
      '泼桶': ['桶', '潑桶', 'sloshers', 'スロッシャー'],
      '旋转枪': ['加特林', '旋轉槍', 'splatling', 'splatlings', 'スピナー'],
      '机动枪': ['双枪', '雙槍', '機動槍', 'dualies', 'マニューバー'],
      '防空伞': ['伞', '傘', '防空傘', 'brella', 'brellas', 'シェルター'],
      '爆破枪': ['泡', '泡枪', '泡槍', '爆破槍', 'blasters', 'ブラスター'],
      '画笔': ['笔刷', '筆刷', '畫筆', 'brush', 'brushes', 'フデ'],
      '弓': ['猎鱼弓', '獵魚弓', 'stringer', 'stringers', 'ストリンガー'],
      '刮水刀': ['刀', 'splatana', 'splatanas', 'ワイパー'],
      '熊武器': ['熊先生武器', '熊先生印章武器', 'grizzco weapons', 'grizzco', 'クマサン印のブキ', 'クマ武器']
    }),
    weapons: withGameNames(Object.assign({}, ...Object.values(weaponsByClass))),
    specials: withGameNames({
      '三重龙卷风': ['三重龙卷', '三重龍捲', '三重导弹'], '喇叭镭射5.1ch': ['喇叭', '小喇叭', '5.1ch'],
      '喷射背包': ['飞机', '飛機', '背包', '喷背', '噴背'], '帝王鱿鱼': ['帝王', '大王乌贼', '大王烏賊'],
      '弹跳声呐': ['声呐', '声纳', '聲納', '音波'], '终极着陆': ['砸地', '落地', '超级跳砸'],
      '螃蟹坦克': ['螃蟹', '蟹坦'], '赞气弹': ['赞气', '讚氣', '元气弹', '元氣彈'],
      '鲨鱼坐骑': ['鲨鱼车', '鯊魚車', '鲨车', '鯊車', '鲨鱼滑板']
    }),
    bosses: salmonidNames({
      '垫肩飞鱼': ["墊肩飛魚", "flyfish", "カタパッド"],
      '高塔鱼': ["高塔魚", "stinger", "タワー"],
      '铁球鱼': ["鐵球魚", "big shot", "bigshot", "テッキュウ"],
      '炸弹鱼': ["炸彈魚", "steelhead", "バクダン"],
      '蛇鱼': ["蛇魚", "steel eel", "steeleel", "ヘビ"],
      '铁板鱼': ["鐵板魚", "scrapper", "テッパン"],
      '鼹鼠鱼': ["鼴鼠魚", "maws", "モグラ"],
      '蝙蝠鱼': ["蝙蝠魚", "drizzler", "コウモリ"],
      '柱鱼': ["柱魚", "fish stick", "fishstick", "ハシラ"],
      '潜水鱼': ["潛水魚", "flipper-flopper", "flipper", "ダイバー"],
      '锅盖鱼': ["鍋蓋魚", "slammin' lid", "slammin lid", "ナベブタ"],
      '金鲑鱼': ["金鮭魚", "goldie", "キンシャケ"],
      '烤架鱼': ["烤架魚", "griller", "グリル"],
      '泥鲑鱼': ["泥鮭魚", "mudmouth", "ドロシャケ"],
      '直升机鲑鱼': ["直升機鮭魚", "chinook", "シャケコプター"]
    }),
    kings: salmonidNames({
      '横纲': ["橫綱", "cohozuna", "ヨコヅナ"],
      '辰龙': ["辰龍", "horrorboros", "タツ"],
      '巨颚': ["巨顎", "megalodontia", "ジョー"],
      '头目联合': ["頭目聯合", "triumvirate", "オカシラ連合"]
    }),
    stages: withGameNames({
      '漂浮落难船': ['破船', '落难船', '落難船', '难破船', '難破船', '沉船', '大船', "marooner's bay", 'marooners bay', '漂浮落難船', '難破船ドン・ブラコ'],
      '鲑坝': ['大坝', '大壩', '水坝', '水壩', '鲑鱼坝', '鮭魚壩', '鮭壩', 'spawning grounds', 'シェケナダム'],
      '新卷堡': ['卷堡', '城堡', '新堡', '堡垒', '堡壘', 'sockeye station', 'アラマキ砦'],
      '麦年海洋发电所': ['发电所', '电厂', '電廠', '發電所', '发电厂', '發電廠', '发电站', '發電站', '麦年', '麥年', '麥年海洋發電所', 'gone fission hydroplant', 'hydroplant', 'ムニ・エール海洋発電所'],
      '生筋子系统交流道遗址': ['大马路', '大馬路', '生筋子', '筋子', '交流道', '高架桥', '高架橋', '高架', '高速公路', '生筋子系統交流道遺址', 'jammin\' salmon junction', 'junction', 'すじこジャンクション跡'],
      '时不知鲑烟熏工房': ['工坊', '工房', '烟熏工房', '煙燻工房', '烟熏', '煙燻', '时不知', '時不知', '時不知鮭煙燻工房', 'salmonid smokeyard', 'smokeyard', 'トキシラズいぶし工房'],
      '鲑鱼心脏斗技场': ['斗技场', '鬥技場', '竞技场', '競技場', '心脏', '心臟', '斗兽场', '鬥獸場', '鮭魚心臟鬥技場', 'bonerattle arena', 'bonerattle', 'どんぴこ闘技場'],
      '海女美术大学': ['海女', '海女大学', '海女大學', '美院', '美术大学', '美術大學', '海女美術大學', '海女美術大学', 'inkblot art academy', 'inkblot'],
      '醋饭海洋世界': ['醋饭', '醋飯', '游乐园', '遊樂園', '摩天轮', '摩天輪', '海洋世界', 'wahoo'],
      '鳗鲶区': ['鳗鲶', '鰻鯰', '鳗鱼区', '鰻魚區', 'eeltail'],
      '竹蛏疏洪道': ['竹蛏', '竹蟶', '疏洪道', '地下水道', 'undertow'],
      '鱼露遗迹': ['鱼露', '魚露', '遗迹', '遺跡', 'umami ruins'],
      '蛮颓大巨蛋': ['巨蛋', '大巨蛋', '蠻頹巨蛋', '蛮颓巨蛋', 'splatlands bowl'],
      '塔拉波特购物公园': ['塔拉波特', '购物公园', '購物公園', '商场', '商場', '购物中心', '購物中心', 'barnacle and dime']
    }),
    events: Object.freeze({
      '狂潮': ['狂潮', '光蝇', '光蠅', '光萤', '光螢', '暴走', 'rush', 'glowflies', 'ラッシュ'],
      '雾': ['雾天', '霧天', '起雾', '起霧', '浓雾', '濃霧', '大雾', '大霧', 'fog', '雾', '霧'],
      '烤架鱼进发': ['烤架鱼进发', '烤架魚進發', '烤架鱼来袭', '烤架魚來襲', '烤架局', '烤架波', 'グリル発進'],
      '走私鱼来袭': ['走私鱼来袭', '走私魚來襲', '走私鱼', '走私魚', '母舰', '母艦', '飞船', '飛船', 'mothership', 'ハコビヤ襲来'],
      '寻找金鲑鱼': ['寻找金鲑鱼', '尋找金鮭魚', '寻金', '尋金', '开井盖', '開井蓋', '井盖', '井蓋', 'goldie seeking', 'キンシャケ探し'],
      '大胖鱼大量出现': ['大胖鱼大量出现', '大胖魚大量出現', '大胖潮', '大炮波', '炮台', 'cohock charge', 'ドスコイ大量発生'],
      '巨型龙卷风': ['巨型龙卷风', '巨型龍捲風', '龙卷风', '龍捲風', 'giant tornado', 'tornado', '巨大タツマキ'],
      '泥鲑鱼喷发': ['泥鲑鱼喷发', '泥鮭魚噴發', '泥鱼波', '泥魚波', '泥鲑鱼波', '泥鮭魚波', 'mudmouth eruptions', 'ドロシャケ噴出']
    }),
    tides: Object.freeze({
      '满潮': ['满潮', '滿潮', '涨潮', '漲潮', '高潮', 'high tide', '満潮'],
      '干潮': ['干潮', '幹潮', '退潮', '低潮', 'low tide'],
      '普通': ['普通潮', '平潮', '中潮', 'normal tide']
    })
  });

  const ENTITY_NAMES = {
    weapon: ALIASES.weapons, special: ALIASES.specials, family: ALIASES.weaponFamilies,
    boss: ALIASES.bosses, king: ALIASES.kings, stage: ALIASES.stages
  };

  function presetQuestions({boss = '垫肩飞鱼', stage = '漂浮落难船', hasShift = true} = {}) {
    return [
      '我杀怪最多的是哪一场',
      '个人单场搬蛋纪录',
      `杀${boss}最多的一场`,
      '杀铁球鱼最多的一场',
      `我在${stage}的胜率是多少`,
      hasShift ? '本期搬蛋前3场' : '搬蛋前3场',
      '这期出了多少金鳞片',
      '和我一起次数最多的队友是谁'
    ];
  }
  const QUICK_QUERIES = Object.freeze(presetQuestions());

  // Match the score chart, including when the parser runs without the UI.
  const { rankStep = 100, maxLegendScore = 999 } = window.SalmonGradeChart ?? {};
  const GRADE_TABLE = [
    { rank: 0, canonical: '新手', aliases: ['新手', '实习', '實習', 'apprentice', 'かけだし'] },
    { rank: 1, canonical: '半吊子', aliases: ['半吊子', 'part-timer', 'part timer', 'はんにんまえ'] },
    { rank: 2, canonical: '独当一面', aliases: ['独当一面', '獨當一面', 'go-getter', 'go getter', 'いちにんまえ'] },
    { rank: 3, canonical: '熟练', aliases: ['熟练', '熟練', 'overachiever', 'じゅくれん'] },
    { rank: 4, canonical: '达人', aliases: ['达人', '達人', 'profreshional', 'たつじん'] },
    { rank: 5, canonical: '达人+1', aliases: ['达人+1', '達人+1', '达人1', '達人1', 'profreshional +1', 'profreshional+1', 'たつじん+1'] },
    { rank: 6, canonical: '达人+2', aliases: ['达人+2', '達人+2', '达人2', '達人2', 'profreshional +2', 'profreshional+2', 'たつじん+2'] },
    { rank: 7, canonical: '达人+3', aliases: ['达人+3', '達人+3', '达人3', '達人3', 'profreshional +3', 'profreshional+3', 'たつじん+3'] },
    { rank: 8, canonical: '传说', aliases: ['传说', '傳說', 'eggsecutive vp', 'evp', 'でんせつ'] }
  ];


  const DUAL_BOSS_TO_EVENT = Object.freeze({
    '烤架鱼': '烤架鱼进发',
    '金鲑鱼': '寻找金鲑鱼',
    '泥鲑鱼': '泥鲑鱼喷发'
  });

  const TEAMMATE_STOPWORDS = new Set([
    '我', '你', '他', '她', '们', '的', '了', '在', '是', '有', '哪', '一', '场', '局', '波',
    '杀', '怪', '蛋', '最', '多', '少', '高', '低', '前', '后', '和', '跟', '与', '同', '给',
    '胜率', '通过率', '通关率', '过关率', '成功率', '搬蛋', '交蛋', '金蛋', '红蛋', '击杀',
    '杀怪', '通过', '通关', '失败', '翻车', '纪录', '记录', '本期', '这期', '全部', '所有',
    '历史', '平均', '场均', '合计', '总共', '一共', '多少', '倒地', '救援', '被救', '救人',
    '鳞片', '金鳞片', '银鳞片', '铜鳞片', '段位', '分数', '点数', '危险度', '头目', '队友',
    '上上期', '上一期', '上期', '前一期', '这一期', '当期', '当前排班', '上个排班',
    '今晚', '今夜', '昨晚', '昨天', '今天', '前天', '本周', '上周', '这周',
    '排行', '排名', '倒数', '个人', '团队', '全队', '单场', '满潮', '干潮', '普通', '狂潮'
  ]);

  const normalize = text => String(text ?? '').normalize('NFKC').toLowerCase();
  const isAsciiWord = text => /^[a-z0-9\s'._+-]+$/.test(text);
  const isAsciiAlnum = ch => !!ch && /[a-z0-9]/.test(ch);

  function createSpec(raw = '') {
    return {
      raw: String(raw ?? '').trim(),
      scope: 'all',
      shiftId: null,
      period: null,
      scopeText: '',
      excludeInvalid: true,
      filters: { ...DEFAULT_FILTERS },
      subject: 'me',
      player: null,
      metric: null,
      operation: null,
      limit: 5,
      confidence: 0,
      matchedTokens: [],
      tags: []
    };
  }

  function cloneMetric(key, boss = null) {
    const base = METRICS[key];
    if (!base) return null;
    const out = { key: base.key, label: base.label, unit: base.unit };
    if (boss) out.boss = boss;
    return out;
  }

  function labelForSubject(metric, subject) {
    if (subject === 'teammate' && (metric?.key.startsWith('me.') || metric?.key === 'boss.me')) {
      return {...metric, label:metric.label.replace(/^个人/, '队友')};
    }
    return metric;
  }

  // Canonical names, edited aliases and NSO's localized job names share the
  // normalized key used for completion and matching (original search in #1).
  function buildAliasEntries(map, dynamicNames = []) {
    const seen = new Set();
    const entries = [];
    function add(name, canonical) {
      if (typeof name !== 'string') return;
      const alias = name.trim();
      if (!alias) return;
      const norm = normalize(alias);
      const key = `${norm}\0${canonical}`;
      if (seen.has(key)) return;
      seen.add(key);
      entries.push({ alias, norm, canonical });
    }
    for (const [canonical, list] of Object.entries(map)) {
      add(canonical, canonical);
      for (const alias of list) add(alias, canonical);
    }
    for (const name of dynamicNames) {
      if (typeof name !== 'string') continue;
      const trimmed = name.trim();
      add(trimmed, resolveCanonical(trimmed, map) ?? trimmed);
    }
    entries.sort((a, b) => b.norm.length - a.norm.length || a.norm.localeCompare(b.norm));
    return entries;
  }

  const aliasIndices = new WeakMap();
  function resolveCanonical(value, map) {
    if (!value) return null;
    let index = aliasIndices.get(map);
    if (!index) {
      index = new Map();
      for (const [canonical, aliases] of Object.entries(map)) {
        for (const name of [canonical, ...aliases]) index.set(normalize(name), canonical);
      }
      aliasIndices.set(map, index);
    }
    return index.get(normalize(value).trim()) ?? null;
  }

  function matchesEntity(actual, expected, map) {
    if (!actual || !expected) return false;
    const aNorm = normalize(actual).trim();
    const eNorm = normalize(expected).trim();
    if (!aNorm || !eNorm) return false;
    if (aNorm === eNorm) return true;
    const aCanon = resolveCanonical(actual, map);
    const eCanon = resolveCanonical(expected, map);
    if (aCanon && eCanon && aCanon === eCanon) return true;
    if (aCanon && normalize(aCanon) === eNorm) return true;
    if (eCanon && normalize(eCanon) === aNorm) return true;
    return false;
  }

  function findToken(text, tokenNorm) {
    if (!tokenNorm) return null;
    const ascii = isAsciiWord(tokenNorm);
    let from = 0;
    while (from <= text.length - tokenNorm.length) {
      const idx = text.indexOf(tokenNorm, from);
      if (idx < 0) return null;
      if (!ascii) return { start: idx, end: idx + tokenNorm.length };
      const before = idx > 0 ? text[idx - 1] : '';
      const after = idx + tokenNorm.length < text.length ? text[idx + tokenNorm.length] : '';
      const leftOk = !isAsciiAlnum(tokenNorm[0]) || !isAsciiAlnum(before);
      const rightOk = !isAsciiAlnum(tokenNorm[tokenNorm.length - 1]) || !isAsciiAlnum(after);
      if (leftOk && rightOk) return { start: idx, end: idx + tokenNorm.length };
      from = idx + 1;
    }
    return null;
  }

  function consumeSpan(text, start, end) {
    return text.slice(0, start) + ' '.repeat(end - start) + text.slice(end);
  }

  function parseChineseOrArabicNumber(str) {
    if (str === null || str === undefined) return null;
    const s = String(str).trim();
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    const digits = { '零': 0, '一': 1, '二': 2, '两': 2, '兩': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };
    if (s === '十') return 10;
    if (s.includes('十')) {
      const [tensStr, onesStr] = s.split('十');
      const tens = tensStr === '' ? 1 : digits[tensStr];
      const ones = onesStr === '' ? 0 : digits[onesStr];
      if (tens === undefined || ones === undefined) return null;
      return tens * 10 + ones;
    }
    if (digits[s] !== undefined) return digits[s];
    return null;
  }

  function clampLimit(n, fallback = 5) {
    if (!Number.isFinite(n)) return fallback;
    return Math.max(1, Math.min(50, Math.round(n)));
  }

  function getMe(job) {
    if (!job || !Array.isArray(job.players) || job.players.length === 0) return null;
    return job.players.find(p => p && p.me) ?? job.players[0] ?? null;
  }

  function numOrNull(value) {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  function gradeRankOf(job) {
    if (!job) return null;
    if (typeof window !== 'undefined' && window.SalmonGradeChart && typeof window.SalmonGradeChart.rankOf === 'function') {
      const external = window.SalmonGradeChart.rankOf(job);
      if (Number.isInteger(external) && external >= 0 && external <= 8) return external;
    }
    if (Number.isInteger(job.gradeId) && job.gradeId >= 0 && job.gradeId <= 8) return job.gradeId;
    const name = normalize(job.grade).replace(/\s+/g, '');
    if (!name) return null;
    for (const row of GRADE_TABLE) {
      for (const alias of row.aliases) {
        if (normalize(alias).replace(/\s+/g, '') === name) return row.rank;
      }
    }
    return null;
  }

  function gradeRankOfName(gradeName) {
    if (!gradeName) return null;
    const name = normalize(gradeName).replace(/\s+/g, '');
    for (const row of GRADE_TABLE) {
      for (const alias of row.aliases) {
        if (normalize(alias).replace(/\s+/g, '') === name) return row.rank;
      }
    }
    return null;
  }

  function matchesGrade(job, filterGrade) {
    if (!job || !filterGrade) return false;
    const jobRank = gradeRankOf(job);
    const targetRank = gradeRankOfName(filterGrade);
    if (jobRank !== null && targetRank !== null) return jobRank === targetRank;
    return normalize(job.grade).replace(/\s+/g, '') === normalize(filterGrade).replace(/\s+/g, '');
  }

  // Avoid broadening an unknown numbered nickname such as 三弓 to every bow.
  // Known names (e.g. 五弓) have already matched before this check.
  function numberedClass(word, before) {
    return word.length === 1 && /[一二三四五六七八九十]$/.test(before);
  }

  function matchesWeaponName(actual, expected) {
    if (!actual || !expected) return false;
    const members = classMembers.get(expected);
    if (!members) return matchesEntity(actual, expected, ALIASES.weapons);
    const name = resolveCanonical(actual, ALIASES.weapons);
    if (name) return members.has(name);
    // Preserve older imported roller names even without the translation catalog.
    return expected === '滚筒' && /滚筒|滾筒|\brollers?\b|ローラー/i.test(actual);
  }

  // Build alongside the existing vocabulary pass. Keys are the stable, hashed
  // player IDs from normalize.js. Neither nicknames nor nameplate IDs are unique.
  function recordPlayer(players, player, job) {
    const key = player.key, name = player.name?.trim();
    if (!key || !name) return;
    const time = Date.parse(job.time) || 0;
    const tag = player.appearance?.nameId?.trim().replace(/^#/, '') || '';
    let entry = players.get(key);
    if (!entry) {
      entry = {key, name, tag, time, count:0, aliases:new Set()};
      players.set(key, entry);
    }
    if (time > entry.time) Object.assign(entry, {name, tag, time});
    entry.count++;
    entry.aliases.add(name);
  }

  function playerInfo({key, name, tag, count}) {
    return {key, name, tag, count};
  }

  function playerLabel(player) {
    return `${player.name}#${player.tag}`;
  }

  const MIN_TEAMMATE_JOBS = 3;

  function indexPlayers(players) {
    const names = new Map(), initials = new Set(), prefixes = new Map();
    const ordered = [...players.values()].sort((a,b) => b.count - a.count || b.time - a.time || a.key.localeCompare(b.key));
    let maxName = 0;
    for (const player of ordered) {
      for (const alias of player.aliases) {
        const norm = normalize(alias);
        // Full-name queries and ID disambiguation include infrequent players.
        initials.add(norm[0]);
        if (!names.has(norm)) names.set(norm, new Set());
        names.get(norm).add(player);
        maxName = Math.max(maxName, norm.length);
        if (player.count < MIN_TEAMMATE_JOBS) continue;
        // Bound memory for imported records. Every prefix keeps only the
        // visible shortlist, in frequency and recency order, including '@'.
        for (let i = 0; i <= Math.min(norm.length, 32); i++) {
          const prefix = norm.slice(0,i);
          if (!prefixes.has(prefix)) prefixes.set(prefix, []);
          const list = prefixes.get(prefix);
          if (list.length < 12 && list.at(-1)?.player !== player) list.push({player,alias});
        }
      }
    }
    // Missing or duplicate nameplate numbers get an unambiguous local ID.
    // Grow the suffix only if two players have the same short key.
    const shortKeys = new Map();
    for (const p of ordered) {
      const short = p.key.slice(0,6);
      shortKeys.set(short,(shortKeys.get(short) ?? 0)+1);
    }
    for (const group of names.values()) {
      const tags = new Map();
      for (const p of group) {
        const tag = normalize(p.tag);
        if (!tag) continue;
        if (tags.has(tag)) {
          tags.get(tag).disambiguate = p.disambiguate = true;
        } else tags.set(tag,p);
      }
    }
    for (const p of ordered) {
      if (p.tag && !p.disambiguate) continue;
      const prefix = p.tag ? p.tag + '-' : '';
      const short = p.key.slice(0,6);
      p.tag = prefix + (shortKeys.get(short) > 1 ? p.key : short);
    }
    return {players, names, initials, prefixes, maxName};
  }

  function suggestPlayers(left, index) {
    const trigger = /(?:[@＠]|队友|隊友|和|跟|与|與|对比|對比|比較|比较)\s*/g;
    for (const m of left.matchAll(trigger)) {
      const explicit = /^[@＠]/.test(m[0]);
      const start = m.index + m[0].length;
      const prefix = normalize(left.slice(start).trim());
      if (!explicit && (!prefix || prefix.startsWith('@'))) continue;
      const entries = [];
      // Exact matches get priority only among eligible players. The full
      // name index is already ordered by descending shared job count.
      const exact = index.names.get(prefix);
      for (const player of exact ?? []) {
        if (player.count < MIN_TEAMMATE_JOBS) break;
        entries.push({player,alias:[...player.aliases].find(a => normalize(a) === prefix)});
        if (entries.length === 12) break;
      }
      for (const row of index.prefixes.get(prefix) ?? []) {
        if (entries.length === 12) break;
        if (!entries.some(entry => entry.player === row.player)) entries.push(row);
      }
      // A fully typed @name may also be a weapon or Salmonid nickname.
      if (explicit && exact && !entries.length) return [];
      if (!entries.length) continue;
      return entries.map(({player,alias}) => ({
        type:'teammate', canonical:player.name, player:playerInfo(player),
        insertText:'@' + playerLabel(player), alias:alias === player.name ? '' : alias,
        start:explicit ? m.index : start, end:left.length
      }));
    }
    return null;
  }

  function extractDynamicEntities(data) {
    const stages = new Set();
    const bosses = new Set();
    const kings = new Set();
    const weapons = new Set();
    const specials = new Set();
    const players = new Map();
    const stageCounts = new Map(), bossCounts = new Map();
    let hasFlyfish = false;
    const jobs = Array.isArray(data?.jobs) ? data.jobs : [];
    for (const job of jobs) {
      if (!job || job.interrupted || job.supported === false) continue;
      if (job.stage?.name && job.stage.name !== '未知') {
        stages.add(job.stage.name);
        stageCounts.set(job.stage.name, (stageCounts.get(job.stage.name) || 0) + 1);
      }
      if (Array.isArray(job.bosses)) {
        for (const b of job.bosses) {
          if (!b?.name || b.name === '未知') continue;
          bosses.add(b.name);
          const count = (b.appeared || 0) + (b.me || 0) + (b.team || 0);
          if (count > 0) {
            if (matchesEntity(b.name, '垫肩飞鱼', ALIASES.bosses)) hasFlyfish = true;
            bossCounts.set(b.name, (bossCounts.get(b.name) || 0) + count);
          }
        }
      }
      if (job.king?.name && job.king.name !== '未知') kings.add(job.king.name);
      const me = getMe(job);
      if (me) {
        if (Array.isArray(me.weapons)) {
          for (const w of me.weapons) {
            if (w?.name && w.name !== '未知') weapons.add(w.name);
          }
        }
        if (me.special?.name && me.special.name !== '未知') specials.add(me.special.name);
      }
      if (Array.isArray(job.players)) {
        const seen = new Set();
        for (const p of job.players) {
          if (!p || p.me || p === me || seen.has(p.key)) continue;
          seen.add(p.key);
          recordPlayer(players, p, job);
        }
      }
    }
    const dynamic = {weapon: weapons, special: specials, boss: bosses, king: kings, stage: stages};
    const words = {};
    for (const [type, aliases] of Object.entries(ENTITY_NAMES)) {
      words[type] = buildAliasEntries(aliases, dynamic[type]).map(entry => {
        const nickname = type === 'boss' || type === 'king'
          ? nicknames.get(entry.canonical)?.includes(entry.alias)
          : preferredAlias(type,entry.canonical) === entry.alias;
        return {...entry, type, nickname};
      });
    }
    const tokens = Object.values(words).flat().sort((a,b) => b.norm.length - a.norm.length);
    return {
      words,
      tokens,
      maxLength: tokens.reduce((n,t) => Math.max(n, t.norm.length), 0),
      people: indexPlayers(players),
      stageCounts, bossCounts, hasFlyfish
    };
  }

  // A sync or import replaces the snapshot. Never scan the job history for
  // every keystroke or each time the user reopens search.
  const vocabularies = new WeakMap();
  const noJobs = [];
  function vocabulary(data) {
    const jobs = Array.isArray(data?.jobs) ? data.jobs : noJobs;
    let index = vocabularies.get(jobs);
    if (!index || index.count !== jobs.length) {
      index = {...extractDynamicEntities(data), count: jobs.length};
      vocabularies.set(jobs, index);
    }
    return index;
  }

  function preferredAlias(type, canonical) {
    if (type === 'boss' || type === 'king') return nicknames.get(canonical)?.[0] ?? '';
    const names = ENTITY_NAMES[type];
    if (!Object.hasOwn(names, canonical)) return '';
    const first = names[canonical][0];
    return first && first !== canonical ? first : '';
  }

  function suggestion({type, canonical, alias}, start, end) {
    const names = ENTITY_NAMES[type];
    const localized = window.SalmonI18n?.t(canonical) ?? canonical;
    // Only insert text the parser can round-trip. Imported names may not be
    // translated, and UI translation can also match substrings of custom names.
    const insertText = resolveCanonical(localized, names) === canonical ? localized : canonical;
    let hint = '';
    if (normalize(alias) !== normalize(insertText)) hint = alias;
    else if (insertText === canonical) hint = preferredAlias(type, canonical);
    return {type, canonical, insertText, alias: hint, start, end};
  }

  // Reuse the completion index, including names seen only in imported jobs.
  // No player identities are needed to browse the guide.
  function guideVocabulary(data) {
    return {
      dates: calendarPeriods.filter(p => !p.evening)
        .sort((a,b) => Number(!!a.week) - Number(!!b.week) || (a.daysAgo ?? 0) - (b.daysAgo ?? 0)).map(p => p.name),
      evenings: calendarPeriods.filter(p => p.evening).map(p => p.name),
      grades: GRADE_TABLE.map(g => g.canonical),
      names(type) {
        const aliases = ENTITY_NAMES[type];
        const names = new Set(Object.keys(aliases));
        for (const word of vocabulary(data).words[type]) names.add(word.canonical);
        return [...names].map(canonical => {
          const {insertText} = suggestion({type, canonical, alias:canonical}, 0, 0);
          const nickname = preferredAlias(type, canonical);
          return {type, canonical, insertText, nickname};
        });
      }
    };
  }

  function suggest(text = '', data, caret = text.length) {
    if (!caret || !text) return [];
    const {tokens, maxLength, people} = vocabulary(data);
    const left = text.slice(0, caret);
    const picker = /(?:选[择擇]?排班|選擇?排班|排班|シフト一覧|\bshifts)$/i.exec(left);
    if (picker && !/[@＠]$/.test(left.slice(0,picker.index)) &&
        ![currentShiftCue,previousShiftCue,earlierCue,unsupportedShift].some(re => {
          const match=re.exec(left);
          return match && match.index+match[0].length===left.length;
        })) {
      return shiftOptions(data).map(item=>({...item,start:picker.index,end:caret}));
    }
    const candidates = suggestPlayers(left, people);
    if (candidates) return candidates;
    if (/(?:翻[车車]|最高|最多|高于|前|倒数|危险度|大于|小于|低于|超过|以上|以下|[<>≥≤=])\s*[\d.]*$/.test(left)) return [];
    // Match the longest suffix up to the caret. Indices refer to the original
    // input, even when the lookup key is normalized (e.g. full-width ４Ｋ).
    for (let start = Math.max(0, caret - maxLength); start < caret; start++) {
      const key = normalize(left.slice(start));
      if (/^\s/.test(key) || (isAsciiAlnum(key[0]) && isAsciiAlnum(normalize(left[start-1])))) continue;
      const found = new Map();
      let end = caret;
      for (const token of tokens) {
        const {type, canonical, norm, alias} = token;
        const pos = norm.indexOf(key);
        if (pos < 0 || (pos > 0 && key.length === 1 && !/[枪刷滚桶弓伞刀狙鱼坝壩堡]/.test(key))) continue;
        if (pos === 0 && norm.length > key.length && normalize(text.slice(start,start+norm.length)) === norm) {
          end = Math.max(end, start + norm.length);
        }
        // Keep a single typed initial useful even for nicknames shared with
        // longer stage/weapon prefixes. Exact names still take precedence.
        const score = norm === key ? (type === 'family' && key.length === 1 ? 2 : 0)
          : pos === 0 && token.nickname ? 1
          : (pos > 0 ? 6 : 4) + Number(alias !== canonical);
        const id = type + ':' + canonical;
        if (!found.has(id) || found.get(id).score > score) found.set(id, {...token, score});
      }
      if (!found.size) continue;
      const before = left.slice(0,start);
      // Expanding a class should offer all its members, including ones whose
      // names don't contain the keyword (e.g. 墨瀑淋 for 桶). Keep longer
      // overlapping names such as 桶装旋转枪 available below the group.
      const family = resolveCanonical(key, ALIASES.weaponFamilies);
      if (family) {
        if (numberedClass(key,before)) continue;
        for (const canonical of classMembers.get(family)) {
          found.set('weapon:'+canonical, {type:'weapon',canonical,alias:canonical,score:3});
        }
      }
      const stageContext = /(?:在|地图|地圖|场地|場地|\bon)\s*$/i.test(before);
      const weaponContext = /(?:用|拿到?|分到|武器|\busing)\s*$/i.test(before);
      // When 伞 is also the first character of 伞鱼, keep both available.
      // A weapon cue (用伞) or a kill cue (击杀伞) identifies the intended kind.
      const enemyContext = /(?:击杀|击倒|打倒|杀|擊殺|擊倒|殺)\s*$/.test(before);
      const preferred = type => stageContext ? type === 'stage'
        : weaponContext ? ['weapon','family','special'].includes(type)
        : enemyContext && (type === 'boss' || type === 'king');
      const limit = Math.max(12, 1 + (classMembers.get(family)?.size ?? 0));
      return [...found.values()].sort((a,b) =>
        Number(preferred(b.type)) - Number(preferred(a.type)) ||
        a.score - b.score || a.canonical.localeCompare(b.canonical,'zh-CN'))
        .slice(0,limit).map(token => suggestion(token, start, end));
    }
    return [];
  }

  function hasAnyFilter(filters) {
    if (!filters) return false;
    return Object.values(filters).some(v => v !== null && v !== undefined && v !== '');
  }

  function describeSpec(spec) {
    const s = spec || DEFAULT_SPEC;
    const f = s.filters || DEFAULT_FILTERS;
    const tags = [];
    if (s.scope === 'current_shift') tags.push('范围：当前排班');
    else if (s.scope === 'previous_shift') tags.push(s.steps===2 ? '范围：上上期' : '范围：上一期');
    else if (s.scope === 'chosen_shift') tags.push('范围：指定排班');
    else if (!s.period) tags.push('范围：全部历史');
    if (s.shiftCaption) tags.push(s.shiftCaption);
    if (s.period) tags.push(`范围：${s.period.name}`, s.period.caption);
    if (s.excludeInvalid !== false) tags.push('排除掉线与不完整局');
    if (f.rule && Object.hasOwn(ALIASES.rules, f.rule)) tags.push('模式：' + ALIASES.rules[f.rule][0]);
    if (f.stage) tags.push(`地图：${f.stage}`);
    if (f.weapon) tags.push(classMembers.has(f.weapon)
      ? `武器类别：${f.weapon}` : `武器：${f.weapon}`);
    if (f.special) tags.push(`特殊武器：${f.special}`);
    if (f.boss) tags.push(`怪物：${f.boss}`);
    if (f.king) tags.push(f.king === '__ANY__' ? '头目：任意头目战' : `头目：${f.king}`);
    if (f.kingClear === true) tags.push('头目结果：已击倒');
    else if (f.kingClear === false) tags.push('头目结果：未击倒');
    if (f.teammate) tags.push(`队友：${s.player ? playerLabel(s.player) : f.teammate}`);
    if (s.subject === 'me' && s.operation === 'profile') tags.push('统计对象为本人');
    if (s.subject === 'teammate') tags.push('统计对象为队友');
    if (s.subject === 'compare') tags.push('我与队友同场对比');
    if (f.event) tags.push(`事件：${f.event}`);
    if (f.tide) tags.push(`潮位：${f.tide}`);
    if (f.failedWave) tags.push(`结果：第 ${f.failedWave} 波失败`);
    else if (f.outcome === 'clear') tags.push('结果：通过');
    else if (f.outcome === 'fail') tags.push('结果：未通过');
    if (f.minHazard != null && f.minHazard === f.maxHazard && !f.minHazardExclusive && !f.maxHazardExclusive) {
      tags.push(`危险度 = ${f.minHazard}%`);
    } else {
      if (f.minHazard != null) tags.push(`危险度 ${f.minHazardExclusive ? '>' : '≥'} ${f.minHazard}%`);
      if (f.maxHazard != null) tags.push(`危险度 ${f.maxHazardExclusive ? '<' : '≤'} ${f.maxHazard}%`);
    }
    if (f.grade) tags.push(`段位：${f.grade}`);
    if (s.metric && s.metric.label) {
      tags.push(s.metric.boss ? `指标：${s.metric.label}（${s.metric.boss}）` : `指标：${s.metric.label}`);
    }
    const opLabels = {
      max: '方式：最高纪录',
      min: '方式：最低纪录',
      top: `方式：Top ${s.limit || 5}`,
      bottom: `方式：倒数 ${s.limit || 5}`,
      sum: '方式：合计',
      avg: '方式：平均值',
      count: '方式：计数',
      teammates: `方式：同场次数前 ${s.limit ?? DEFAULT_SPEC.limit} 名`,
      profile: '方式：平均值',
      win_rate: f.king ? '方式：头目击倒率' : '方式：通过率',
      list: '方式：对局列表'
    };
    if (s.teammateOrder) {
      tags.push(s.teammateMetric === 'eggs' ? '按队友统计场均搬蛋' : s.teammateMetric === 'kills' ? '按队友统计场均击杀'
        : f.king ? '按队友统计头目击倒率' : '按队友统计通过率');
      tags.push(s.teammateOrder === 'asc' ? opLabels.bottom : opLabels.top);
    } else if (s.operation && opLabels[s.operation]) tags.push(opLabels[s.operation]);
    return tags;
  }

  function quickQueries(data, currentShiftId) {
    const {stageCounts, bossCounts, hasFlyfish} = vocabulary(data);
    const byFrequency = (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]);
    const stage = [...stageCounts].sort(byFrequency)[0]?.[0];
    // Big Shot already has a dedicated chip, including in localized archives.
    const boss = hasFlyfish ? undefined : [...bossCounts].sort(byFrequency)
      .find(([name]) => !matchesEntity(name, '铁球鱼', ALIASES.bosses))?.[0];
    return presetQuestions({boss, stage, hasShift: Boolean(currentShiftId ?? data?.shifts?.[0]?.id)});
  }

  const currentShiftCue = /当前排班|當前排班|目前排班|本次排班|本排班|这个排班|這個排班|(?:这一期|這一期|本期|当期|當期|这期|這期)(?:的?排班)?|本轮|今シフト|このシフト|現在のシフト|(?:current|this)\s*shift/;
  const previousShiftCue = /(?:上一期|上期|前一期)(?:的?排班)?|上一次排班|上次排班|上一个排班|上一個排班|上个排班|上個排班|上轮|前回のシフト|前のシフト|(?:previous|last)\s*shift/;
  const allHistoryCue = /全部历史|全部歷史|全历史|历史记录|历史|歷史|全部|所有|all\s*time/;
  const calendarPeriods = [
    {name:'今晚', cue:/今天晚上|今日晚上|今晚|今夜|今晩|\btonight\b/, evening:true},
    {name:'昨晚', cue:/昨天晚上|昨日晚上|昨晚|昨夜|昨晩|\blast night\b/, evening:true, daysAgo:1},
    {name:'今天', cue:/今天|今日|\btoday\b/},
    {name:'前天', cue:/前天|一昨日|\bday before yesterday\b/, daysAgo:2},
    {name:'昨天', cue:/昨天|昨日|\byesterday\b/, daysAgo:1},
    {name:'本周', cue:/本周|本週|这一周|這一週|这周|這週|这个星期|今週|\bthis week\b/, week:true},
    {name:'上周', cue:/上一周|上周|上一週|上週|上个星期|先週|\blast week\b/, week:true, daysAgo:7}
  ];
  const scopeFollowsPlayer = new RegExp('^(?:' + [currentShiftCue, previousShiftCue, allHistoryCue,
    ...calendarPeriods.map(p => p.cue)].map(re => re.source).join('|') + ')');

  // Job times are instants. Anchor calendar boundaries in the same UTC+8 as
  // the overview, regardless of the browser's local time zone.
  function calendarRange(period, now) {
    const hour = 3600000, day = 24 * hour, offset = 8 * hour;
    const today = Math.floor((Number(now) + offset) / day) * day;
    const sinceMonday = period.week ? (new Date(today).getUTCDay()+6) % 7 : 0;
    const first = today - ((period.daysAgo ?? 0) + sinceMonday) * day;
    const date = ms => new Date(ms).toISOString().slice(0,10);
    const caption = period.week ? `${date(first)} – ${date(first+6*day)}`
      : date(first) + (period.evening ? ' 18:00–24:00' : '');
    return {
      name:period.name,
      start:first - offset + (period.evening ? 18 * hour : 0),
      end:first - offset + (period.week ? 7 : 1) * day,
      caption:caption + ' · UTC+8'
    };
  }

  // Parse dates before any numbers can be interpreted as a weapon, rank or
  // hazard. A missing year uses the current UTC+8 year, then the start year.
  const dateText = String.raw`(?:(?:\d{4}\s*年\s*)?\d{1,2}\s*月\s*\d{1,2}(?:\s*[日号號])?|\d{4}\.\d{1,2}\.\d{1,2}|(?:\d{4}[-/])?\d{1,2}[-/]\d{1,2})`;
  const dateJoin = '至(?!少|多)|到|[~〜–—-]|to(?=\\s*\\d)';
  // A month.day shorthand is only unambiguous in an interval. Leave decimal
  // hazards and names such as 5.1ch alone when they occur on their own.
  const monthDotDay = /\d{1,2}\.\d{1,2}/.source;
  const dateStart = dateText + '|' + monthDotDay + '(?=\\s*(?:' + dateJoin + '))';
  const dateEnd = dateText + '|' + monthDotDay + '|' + /\d{1,2}(?:\s*[日号號])?(?!\s*[年月./])/.source;
  const dateCue = new RegExp(`(?<![\\d./-])(${dateStart})(?!\\d)(?:\\s*(${dateJoin})\\s*(${dateEnd})?(?!\\d))?`);
  const incompleteDate = /(?:\d+\s*[年月日号號]|\d{4}[-/.]\d|(?<![\d.])\d+\/\d+)/;
  const earlierCue = /上\s*上\s*(?:一?期(?:的?排班)?|一?[个個次]排班|排班|轮)|前々回のシフト|\btwo shifts ago\b/;
  const unsupportedShift = /(?:上\s*){3,}(?:一?期(?:的?排班)?|一?[个個次]?排班|轮)|(?:上|前|最近|下+)\s*[零二两兩三四五六七八九十\d]+\s*(?:期|[个個次]?排班)|下+期/;

  function datePeriod(m, now) {
    const offset = 8*3600000, day = 86400000;
    function parse(value, year, month) {
      const parts = value.match(/\d+/g).map(Number);
      const d = parts.pop(), mo = parts.pop() ?? month, y = parts.pop() ?? year;
      const instant = new Date(Date.UTC(y,mo-1,d));
      if (instant.getUTCFullYear()!==y || instant.getUTCMonth()!==mo-1 || instant.getUTCDate()!==d) return null;
      return {y,mo,ms:instant.getTime(),label:instant.toISOString().slice(0,10)};
    }
    const first = parse(m[1],new Date(Number(now)+offset).getUTCFullYear());
    if (!first || (m[2] && !m[3])) return null;
    const last = m[3] ? parse(m[3],first.y,first.mo) : first;
    if (!last || last.ms < first.ms) return null;
    const label = last.ms === first.ms ? first.label : `${first.label} – ${last.label}`;
    return {name:'指定日期',text:m[0],caption:label+' · UTC+8',start:first.ms-offset,end:last.ms+day-offset};
  }

  function shiftDates(shift) {
    const format = value => {
      const ms=Date.parse(value);
      return Number.isFinite(ms) ? new Date(ms+8*3600000).toISOString().slice(0,16).replace('T',' ') : '';
    };
    const from=format(shift.start), to=format(shift.end);
    return [from,to.slice(0,4)===from.slice(0,4) ? to.slice(5) : to].filter(Boolean).join(' – ');
  }

  function shiftOptions(data) {
    return (data?.shifts ?? []).map(shift => {
      const dates=shiftDates(shift);
      const mode=ALIASES.rules[shift.rule]?.[0] ?? '';
      const stage=shift.stage?.name ?? '';
      return {type:'shift',shiftId:shift.id,dates,mode,stage,insertText:[dates,mode,stage].filter(Boolean).join(' · ')};
    });
  }

  const scopeErrors = {
    invalid_date:'请检查日期和先后顺序。可输入「12月5日」或「12月5日至12月8日」，跨年时请写明年份。',
    unsupported_shift:'请点「选排班」指定更早的排班，或输入日期区间，例如「12月5日至12月8日」。',
    select_shift:'请点「选排班」或输入「排班」后从列表选择，也可以输入日期区间。',
    missing_shift:'找不到所选排班，请重新选择排班或输入日期区间。'
  };

  function parseScope(spec, matchRegex, data, selectedId, options) {
    const read = re => matchRegex(re, m => `scope:${m[0]}`)?.[0];
    const now = options.now ?? Date.now();
    if (read(unsupportedShift) || read(/上{2,}(?:一?[周週]|个星期)/)) { spec.scopeError='unsupported_shift'; return; }
    const earlier = read(earlierCue);
    const previous = read(previousShiftCue), current = read(currentShiftCue);
    const all = read(allHistoryCue);
    const periods = calendarPeriods.filter(period => read(period.cue));
    const date = matchRegex(dateCue, m => 'scope:'+m[0]);
    const explicit = date && datePeriod(date,now);
    if ((date && !explicit) || read(incompleteDate)) { spec.scopeError='invalid_date'; return; }
    if (read(/(?:选[择擇]?|選擇?)?排班|シフト一覧|\bshifts\b/i)) { spec.scopeError='select_shift'; return; }
    if ([earlier, previous, current].filter(Boolean).length > 1 || periods.length + Number(!!date) > 1 || read(dateCue)) {
      spec.scopeConflict = true;
      return;
    }
    spec.period = explicit || (periods.length ? calendarRange(periods[0],now) : null);
    // A written scope overrides the switch. A named shift and a calendar
    // range can also be supplied together to select their intersection.
    const shifts = data?.shifts ?? [];
    const id = selectedId ?? shifts[0]?.id ?? null;
    if (earlier || previous) {
      spec.scope = 'previous_shift';
      spec.steps = earlier ? 2 : 1;
      const i = shifts.findIndex(s => s.id === id);
      const shift = i < 0 ? null : shifts[i+spec.steps];
      spec.shiftId = shift?.id ?? null;
      if (shift) spec.shiftCaption = shiftDates(shift);
    } else if (!current && !all && !spec.period && options.defaultScope === 'chosen_shift') {
      const shift = shifts.find(s => s.id === options.pickedShiftId);
      if (!shift) { spec.scopeError='missing_shift'; return; }
      spec.scope = 'chosen_shift';
      spec.shiftId = shift.id;
      spec.shiftCaption = [shiftDates(shift), ALIASES.rules[shift.rule]?.[0], shift.stage?.name].filter(Boolean).join(' · ');
    } else if (current || (!all && !spec.period && options.defaultScope === 'current_shift')) {
      spec.scope = 'current_shift';
      spec.shiftId = id;
    } else if (spec.period) {
      spec.scope = 'time_range';
    }
    spec.scopeText = [earlier || previous || current || (!spec.period && all ? '全部' : ''), spec.period?.text ?? spec.period?.name].filter(Boolean).join('');
  }

  // Resolve an exact saved nickname. A shorter nickname must not match a
  // different person just because both start with the same characters.
  const playerTail = /^(?:$|[\s，,。?？、!！#]|的|在|我|谁|跟|和|与|一起|组队|同场|打|用|使用|搬|交|杀|协助|助攻|金蛋|红蛋|击|救|被救|倒地|死|场|局|过|胜|通过|数据|表现|记录|平均|每场|最|前|比|对比|总|共|合计|累计|一共|本期|历史|段位|分数|危险度|拿|多|少|清怪|勝率|場均|の|と|より|對比|vs\b)/;
  function nameAt(text, start, people, explicit) {
    const token = text.slice(start);
    if (explicit && token.startsWith('#')) {
      const key = token.slice(1).split(/\s/,1)[0];
      const player = people.players.get(key);
      if (player) return {start, end:start+key.length+1, choices:[player]};
    }
    if (!people.initials.has(token[0])) return null;
    for (let n = Math.min(token.length, people.maxName); n >= (explicit ? 1 : 2); n--) {
      const name = token.slice(0,n), group = people.names.get(name);
      if (!group || (!explicit && TEAMMATE_STOPWORDS.has(name))) continue;
      const rest = token.slice(n);
      if (!endsPlayerName(rest)) continue;
      let choices = [...group], end = start+n;
      if (rest.startsWith('#')) {
        choices = choices.filter(p => {
          const id = normalize(p.tag);
          return rest.startsWith('#'+id) && endsPlayerName(rest.slice(id.length+1));
        });
        if (!choices.length) return null;
        end += normalize(choices[0].tag).length+1;
      }
      return {start, end, choices};
    }
    return null;
  }

  function endsPlayerName(rest) {
    return playerTail.test(rest) || scopeFollowsPlayer.test(rest) || earlierCue.exec(rest)?.index===0 || dateCue.exec(rest)?.index===0;
  }

  function namedPlayer(text, people, explicit) {
    if (explicit) {
      const mention = /@/.exec(text);
      if (mention) {
        const hit = nameAt(text, mention.index+1, people, true) ??
          nameAt(text, mention.index+1+text.slice(mention.index+1).match(/^\s*/)[0].length, people, true);
        return hit && {...hit, start:mention.index};
      }
      for (const m of text.matchAll(/(?:和|跟|与|與|同|队友|隊友|对比|對比|比较|我比)\s*/g)) {
        const hit = nameAt(text, m.index+m[0].length, people, true);
        if (hit) return hit;
      }
      // A possessive following the entire nickname is strong evidence, even
      // for one-character names and names containing a weapon nickname.
      const start = text.match(/^(?:本期|这期|当前排班|全部历史)?\s*/)[0].length;
      const possessive = nameAt(text, start, people, true);
      if (possessive && text[possessive.end] === '的' &&
          !TEAMMATE_STOPWORDS.has(text.slice(start,possessive.end))) return possessive;
      return null;
    }
    for (let i = 0; i < text.length; i++) {
      if (isAsciiAlnum(text[i]) && isAsciiAlnum(text[i-1])) continue;
      const hit = nameAt(text, i, people, false);
      if (hit) return hit;
    }
    return null;
  }

  // "With X" filters my history. "X's eggs" selects X, while comparisons
  // always pair both players on the very same jobs.
  function playerSubject(text, hit) {
    const before = text.slice(0,hit.start).trimEnd(), after = text.slice(hit.end).trimStart();
    const context = before + ' ' + after;
    const both = /我(?:和|跟|与|與)\s*(?:队友)?$/.test(before) || /^(?:和|跟|与|與)我/.test(after);
    const together = /一起|组队|同场|一块/.test(context);
    if (/对比|對比|比较|比較|谁|誰|我比|比我|相比|\bvs\.?\b|compare/.test(context) ||
      (both && !together && /搬蛋|击杀|救援|救人|红蛋|倒地|数据|表现/.test(context))) return 'compare';
    if (/他|她|对方/.test(after)) return 'teammate';
    if (together || /(?:和|跟|与|與|同)$/.test(before) || /我(?!的?队友)/.test(context)) return 'me';
    return 'teammate';
  }

  const rateCue = /胜率|勝率|通过率|通過率|通关率|通關率|过关率|成功率|击倒率|讨伐率|クリア率|討伐率|(?:win|clear|defeat)\s*rate/;

  function playerRanking(text) {
    if (text.includes('@')) return false;
    if (/(?:场均|場均|平均)/.test(text) && /搬蛋|交蛋|金蛋|击杀|擊殺|杀怪/.test(text)
      && !/协助|協助|对比|比較|比较/.test(text)
      && /队友|隊友|搭档|搭檔|谁|誰/.test(text)
      && /哪(?:一)?[个個位些名]|谁的|誰的|最[高低多少]|排行|排名|榜|前\s*[\d一二三四五六七八九十]|倒数|(?:队友|隊友)的?(?:场均|場均|平均)/.test(text)) return true;
    if (rateCue.test(text)) {
      if (/谁|誰|哪(?:一)?(?:个|個|位|些|名)\s*(?:队友|隊友|搭档|搭檔)/.test(text)) return true;
      if (!/队友|隊友|搭档|搭檔|teammates?\b|仲間/.test(text)) return false;
      return /最高|最低|最好|最差|排行|排名|前\s*[\d一二三四五六七八九十]|倒数|上位|下位|\b(?:highest|lowest|top|bottom)\b/.test(text)
        || /(?:队友|隊友|搭档|搭檔)(?:的)?\s*$/.test(text.split(rateCue)[0]);
    }
    if (/與我一起次數最多的隊友|most frequent teammate|一番多く一緒に/.test(text)) return true;
    if (!/队友|谁|搭档/.test(text)) return false;
    if (/队友(?:排行|排名)|(?:次数|场次|局数|场数)最多的队友/.test(text)) return true;
    const shared = /一起|同场|组队|搭档|联机|合作|匹配|排到|开黑|组排|遇到|(?:和|跟|与)(?:我|谁)/;
    const frequent = /最常|最经常|最频繁|最多|排行|排名|前\s*[\d一二三四五六七八九十]+/;
    return shared.test(text) && frequent.test(text) && !/搬蛋|红蛋|击杀|倒地|救|杀怪|金蛋|分数|协助/.test(text);
  }

  function parseQuery(text, data, currentShiftId, options = {}) {
    const spec = createSpec(text);
    if (!spec.raw) {
      spec.tags = describeSpec(spec);
      return spec;
    }

    let norm = normalize(spec.raw);
    let remaining = norm;
    const ranking = playerRanking(norm);
    const rankFilters = [];
    const matched = [];
    const mark = (start, end, label) => {
      remaining = consumeSpan(remaining, start, end);
      // Keep the exact ranges so picking a replacement shift can remove
      // just the old scope, preserving mentions and the rest of the question.
      if (label?.startsWith('scope:')) (spec.scopeSpans ??= []).push([start,end]);
      // Drill-down should keep the filters but replace the ranking operation.
      if (ranking && label && !/^(?:op|metric):/.test(label)) rankFilters.push(norm.slice(start,end));
      if (label) matched.push(label);
    };
    const matchRegex = (re, labelFn) => {
      const m = re.exec(remaining);
      if (!m) return null;
      const start = m.index;
      const end = m.index + m[0].length;
      mark(start, end, typeof labelFn === 'function' ? labelFn(m) : (labelFn ?? m[0]));
      return m;
    };

    const dyn = vocabulary(data);
    const selectPlayer = hit => {
      const choices = hit.choices.map(playerInfo);
      if (choices.length > 1) {
        spec.problem = 'ambiguous_teammate';
        spec.choices = choices;
        spec.resolve = {before:norm.slice(0,hit.start), after:norm.slice(hit.end)};
      } else {
        spec.player = choices[0];
        spec.filters.teammate = spec.player.name;
        spec.subject = playerSubject(norm,hit);
      }
      mark(hit.start, hit.end, 'teammate');
      norm = consumeSpan(norm, hit.start, hit.end);
    };
    // Explicit mentions take precedence even over nicknames like 本期 or 传说.
    const mention = !ranking && namedPlayer(remaining, dyn.people, true);
    if (mention) selectPlayer(mention);
    if (remaining.includes('@')) spec.problem = mention ? 'multiple_teammates' : 'unknown_teammate';

    // 1. Scope
    parseScope(spec, matchRegex, data, currentShiftId, options);
    if (spec.scopeError || spec.scopeConflict) return spec;

    for (const entry of buildAliasEntries(ALIASES.rules)) {
      const hit = findToken(remaining, entry.norm);
      if (!hit) continue;
      spec.filters.rule = entry.canonical;
      mark(hit.start, hit.end, 'rule:' + entry.canonical);
      break;
    }

    // 3. Keep open bounds explicit, including for decimal hazard levels.
    if (matchRegex(/(?:满危险度|危险度满|满危|max\s*hazard)/, m => `hazard:${m[0]}`)) {
      spec.filters.minHazard = 333;
    }
    const hazard = /(?:(危险度|危度|danger|hazard)\s*)?(?:(大于等于|小于等于|不低于|不高于|不少于|不超过|至少|至多|等于|大于|超过|高于|小于|低于|达到|达|为|是|>=|<=|==|[≥≤=<>])\s*)?(\d+(?:\.\d+)?)(\s*%)?(?:\s*(及以上|或以上|以上|起|\+|及以下|或以下|以下|以内))?(?:\s*(危险度|危度|danger|hazard))?/g;
    const bounds = spec.filters;
    for (const m of remaining.matchAll(hazard)) {
      const [, prefix, op, rawValue, percent, suffix, postfix] = m;
      const continuation = op && (bounds.minHazard != null || bounds.maxHazard != null);
      if (!prefix && !postfix && !(percent && (op || suffix)) && !continuation) continue;
      const value = Number(rawValue);
      const equal = /^(?:等于|==|=|为|是)$/.test(op);
      const upper = /^(?:小于等于|不高于|不超过|至多|小于|低于|<=|≤|<)$/.test(op) || /以下|以内/.test(suffix);
      if (equal || !upper) {
        bounds.minHazard = value;
        bounds.minHazardExclusive = /^(?:大于|超过|高于|>)$/.test(op);
      }
      if (equal || upper) {
        bounds.maxHazard = value;
        bounds.maxHazardExclusive = /^(?:小于|低于|<)$/.test(op);
      }
      mark(m.index, m.index + m[0].length, `hazard:${m[0].trim()}`);
    }

    // 4. Failed wave (e.g. "第1波失败", "W2失败", "三波翻车")
    let fw = matchRegex(/(?:第\s*([12345一二三四五])\s*波|w\s*([12345])|wave\s*([12345])|([12345一二三四五])\s*波)\s*(?:失败|翻车|灭队|团灭|输了|未通过|阵亡|fail|failed)/, m => `failedWave:${m[0]}`);
    if (!fw) {
      fw = matchRegex(/(?:失败|翻车|灭队|团灭|未通过)\s*(?:在|于)?\s*(?:第\s*([12345一二三四五])\s*波|w\s*([12345])|wave\s*([12345]))/, m => `failedWave:${m[0]}`);
    }
    if (fw) {
      const rawWave = fw[1] || fw[2] || fw[3] || fw[4];
      const waveNum = parseChineseOrArabicNumber(rawWave);
      if (waveNum >= 1 && waveNum <= 5) {
        spec.filters.outcome = 'fail';
        spec.filters.failedWave = waveNum;
      }
    }

    // Match longer names first across slots and across entity types. Reserve
    // e.g. 大绿帽 for the boss pass without hiding a separate 大绿 elsewhere.
    let equipmentText = remaining;
    for (const entry of dyn.tokens) {
      const filter = entry.type;
      if (filter === 'family' || spec.filters[filter]) continue;
      const hit = findToken(equipmentText, entry.norm);
      if (!hit) continue;
      equipmentText = consumeSpan(equipmentText, hit.start, hit.end);
      if (filter !== 'weapon' && filter !== 'special') continue;
      if (/^\.?\d+$/.test(entry.norm) &&
          (/^\s*(?:%|场(?!次)|局|名|次|个|只|颗|分)/.test(remaining.slice(hit.end)) ||
           /(?:前|倒数|第|top)\s*$/.test(remaining.slice(0,hit.start)))) continue;
      spec.filters[filter] = entry.canonical;
      mark(hit.start, hit.end, filter + ':' + entry.canonical);
      if (spec.filters.special && spec.filters.weapon) break;
    }

    // 6. Stages (alias + dynamic, longest first)
    for (const entry of dyn.words.stage) {
      const hit = findToken(remaining, entry.norm);
      if (hit) {
        spec.filters.stage = entry.canonical;
        mark(hit.start, hit.end, `stage:${entry.canonical}`);
        break;
      }
    }

    // 7. Events (explicit event aliases before bosses so "大炮波"/"烤架鱼进发"/"泥鱼波" match event first)
    const eventEntries = buildAliasEntries(ALIASES.events);
    for (const entry of eventEntries) {
      const hit = findToken(remaining, entry.norm);
      if (hit) {
        spec.filters.event = entry.canonical;
        mark(hit.start, hit.end, `event:${entry.canonical}`);
        break;
      }
    }

    // 8. Bosses (alias + dynamic, longest first, with boss vs event disambiguation)
    const bossEntries = dyn.words.boss;
    // A one-character nickname such as 车 must not consume a failure cue.
    const bossText = remaining.replace(/翻[车車]/g, '  ');
    const hasKillVerbInNorm = /(?:击杀|擊殺|杀怪|杀敌|打倒|击倒|擊倒|讨伐|討伐|消灭|干掉|处理|清怪|清|杀|kill|kills|defeat)/.test(norm);
    const hasEventCueInNorm = /(?:进发|来袭|喷发|寻找|事件|胜率|通过率|通关率|过关率|成功率|波次|几波|event)/.test(norm);
    let bossHit;
    for (const entry of bossEntries) {
      const hit = findToken(bossText, entry.norm);
      if (hit) {
        const grillerEvent = entry.canonical === '烤架鱼' && !/出现|刷出|最多|最少|数量/.test(norm);
        if (!spec.filters.event && DUAL_BOSS_TO_EVENT[entry.canonical] && !hasKillVerbInNorm && (hasEventCueInNorm || grillerEvent)) {
          spec.filters.event = DUAL_BOSS_TO_EVENT[entry.canonical];
          mark(hit.start, hit.end, `event:${spec.filters.event}`);
        } else {
          bossHit = hit;
          spec.filters.boss = entry.canonical;
          mark(hit.start, hit.end, `boss:${entry.canonical}`);
        }
        break;
      }
    }

    // 9. Kings
    const kingEntries = dyn.words.king;
    let kingHit;
    for (const entry of kingEntries) {
      const hit = findToken(remaining, entry.norm);
      if (hit) {
        kingHit = hit;
        spec.filters.king = entry.canonical;
        mark(hit.start, hit.end, `king:${entry.canonical}`);
        break;
      }
    }
    if (!kingHit) {
      const generic = matchRegex(/(?:头目鲑鱼|头目战|头目|頭目戰|頭目|オカシラ戦|king salmonid|king battle|boss战|ex-?wave|ex\s*wave|ex波|打王|王战|遇到王|打过王)/, m => `king:${m[0]}`);
      if (generic) {
        spec.filters.king = '__ANY__';
        kingHit = {start: generic.index, end: generic.index + generic[0].length};
      }
    }
    // A rate needs both outcomes. A defeat verb attached to a Boss Salmonid
    // (e.g. 打横纲时击倒高塔鱼最多) is a metric, not the result of the King battle.
    if (kingHit && !rateCue.test(remaining)) {
      const outcomes = /(未能击倒|未击倒|没击倒|没打过|没打死|没打赢|讨伐失败|打输|未通过|失败|输了|failed|fail)|讨伐成功|击倒|打倒|打败|打赢|赢了|讨伐|战胜|clear|defeat/g;
      for (const m of remaining.matchAll(outcomes)) {
        const end = m.index + m[0].length;
        if (bossHit) {
          const nextTo = hit => (end <= hit.start && !norm.slice(end, hit.start).trim())
            || (m.index >= hit.end && !norm.slice(hit.end, m.index).trim());
          if (!nextTo(kingHit) || (end <= bossHit.start && nextTo(bossHit))) continue;
        }
        spec.filters.kingClear = !m[1];
        mark(m.index, end, `kingClear:${spec.filters.kingClear}:${m[0]}`);
        break;
      }
    }

    // Let named equipment, maps and enemies consume their full names first.
    // In particular, 垃圾桶 is a Flyfish and 桶装旋转枪 is a Splatling.
    if (!spec.filters.weapon) {
      for (const entry of dyn.words.family) {
        const hit = findToken(remaining, entry.norm);
        if (!hit) continue;
        if (numberedClass(entry.norm,remaining.slice(0,hit.start))) continue;
        spec.filters.weapon = entry.canonical;
        mark(hit.start, hit.end, 'family:' + entry.canonical);
        break;
      }
    }

    // 10. Tides
    const tideEntries = buildAliasEntries(ALIASES.tides);
    for (const entry of tideEntries) {
      if (entry.norm === '普通') continue; // Require explicit "普通潮"/"平潮"/"中潮"/"normal tide"
      const hit = findToken(remaining, entry.norm);
      if (hit) {
        spec.filters.tide = entry.canonical;
        mark(hit.start, hit.end, `tide:${entry.canonical}`);
        break;
      }
    }

    // 11. Grades
    const gradeEntries = [];
    for (const row of GRADE_TABLE) {
      for (const alias of row.aliases) {
        gradeEntries.push({ norm: normalize(alias), canonical: row.canonical });
      }
    }
    gradeEntries.sort((a, b) => b.norm.length - a.norm.length);
    for (const entry of gradeEntries) {
      const hit = findToken(remaining, entry.norm);
      if (hit) {
        spec.filters.grade = entry.canonical;
        mark(hit.start, hit.end, `grade:${entry.canonical}`);
        break;
      }
    }

    // 12. Match the whole request after scope/filter removal. A specific
    // metric such as 我的场均搬蛋 must still reach the metric parser.
    const request = remaining.replace(/\s+/g,'').replace(/[?。!]+$/, '');
    const selfProfile = !mention && !ranking && !spec.problem && (
      (!hasAnyFilter(spec.filters) && /^(?:我|me|自分)$/.test(request)) ||
      /^(?:我(?:在|使用|用)?的?(?:[场場]均|平均)(?:数据|數據|表现|表現)?|我的(?:数据|數據)|myaverages|自分の平均データ)$/.test(request)
    );
    if (selfProfile) {
      spec.operation = 'profile';
      matched.push('op:profile');
    } else if (!mention && !ranking && !spec.problem) {
      // Unprefixed teammates (length >= 2, non-stopword)
      const hit = namedPlayer(remaining, dyn.people, false);
      if (hit) selectPlayer(hit);
      else {
        const raw = remaining.trim();
        const prefix = raw.match(/^(\S{1,30})的(?:场均|平均|合计|总)(?:搬蛋|击杀|救援|倒地|红蛋|助攻|被救)/)?.[1];
        if (/(?:和|跟|与|與)\s*.+?(?:一起|组队|同场|谁|对比)|(?<!救)队友\s*[^的\s]|^(?:我)?(?:和|跟|与|與).+?(?:几场|多少场|搬蛋|击杀)|对比我和/.test(raw) ||
            (rateCue.test(raw) && /^(?:我)?(?:和|跟|与|與)\s*\S+/.test(raw.split(rateCue,1)[0])) ||
            (prefix && !TEAMMATE_STOPWORDS.has(prefix) && !/我|全队|团队|打工|通过|失败|所有|排班|成功|翻车|用|本次|这次/.test(prefix))) {
          spec.problem = 'unknown_teammate';
        }
      }
    }

    // 13. Primary operations (win_rate, top, bottom, avg) BEFORE outcome so "胜率"/"通过率" don't set outcome
    let explicitOp = false;
    const rate = matchRegex(rateCue, m => 'op:win_rate:' + m[0]);
    if (rate && !ranking) {
      spec.operation = 'win_rate';
      explicitOp = true;
    }

    if (!spec.operation) {
      const bmExplicit = matchRegex(/(?:倒数|倒數|下位|bottom|worst|lowest)\s*(?:前|第)?\s*([一二两兩三四五六七八九十\d]+)\s*(?:场|局|名|个)?/, m => `op:bottom:${m[0]}`);
      if (bmExplicit) {
        spec.operation = 'bottom';
        spec.limit = clampLimit(parseChineseOrArabicNumber(bmExplicit[1]), 5);
        explicitOp = true;
      } else {
        const bmCountRe = /(?:最少|最低|最小|最差|最惨)(?:的)?\s*([一二两兩三四五六七八九十\d]+)\s*(?:场|局|名|个)/;
        const bmCount = bmCountRe.exec(remaining);
        const bmNum = bmCount ? parseChineseOrArabicNumber(bmCount[1]) : null;
        if (bmCount && Number.isFinite(bmNum) && bmNum >= 2) {
          mark(bmCount.index, bmCount.index + bmCount[0].length, `op:bottom:${bmCount[0]}`);
          spec.operation = 'bottom';
          spec.limit = clampLimit(bmNum, 5);
          explicitOp = true;
        } else if (matchRegex(/(?:倒数|\bbottom\b)/, m => `op:bottom:${m[0]}`)) {
          spec.operation = 'bottom';
          spec.limit = 5;
          explicitOp = true;
        }
      }
    }

    if (!spec.operation) {
      const tmExplicit = matchRegex(/(?:前|上位|\btop)\s*([一二两兩三四五六七八九十\d]+)\s*(?:场|局|名|个)?/, m => `op:top:${m[0]}`);
      if (tmExplicit) {
        spec.operation = 'top';
        spec.limit = clampLimit(parseChineseOrArabicNumber(tmExplicit[1]), 5);
        explicitOp = true;
      } else {
        const tmCountRe = /(?:最多|最高|最大|最好)(?:的)?\s*([一二两兩三四五六七八九十\d]+)\s*(?:场|局|名|个)/;
        const tmCount = tmCountRe.exec(remaining);
        const tmNum = tmCount ? parseChineseOrArabicNumber(tmCount[1]) : null;
        if (tmCount && Number.isFinite(tmNum) && tmNum >= 2) {
          mark(tmCount.index, tmCount.index + tmCount[0].length, `op:top:${tmCount[0]}`);
          spec.operation = 'top';
          spec.limit = clampLimit(tmNum, 5);
          explicitOp = true;
        } else if (matchRegex(/(?:排行榜|排行|排名|榜单|\bleaderboard\b|\branking\b)/, m => `op:top:${m[0]}`)) {
          spec.operation = 'top';
          spec.limit = 5;
          explicitOp = true;
        }
      }
    }

    if (!spec.operation) {
      if (matchRegex(/(?:每场平均|场均|平均|均值|average|avg|mean)/, m => `op:avg:${m[0]}`)) {
        spec.operation = 'avg';
        explicitOp = true;
      }
    }

    // Detect secondary operation cues (before consuming metrics/outcomes)
    const hasMaxCue = /(?:最多|最高|最大|纪录|最好|峰值|之最|最高值|最好成绩|\bmax\b|\bmaximum\b|\bhighest\b|\bmost\b|\brecord\b|\bbest\b)/.test(remaining);
    const hasListCue = /记录|記錄|記録|列表|场次|場次|哪些局|哪些场|\brecords\b/.test(remaining) || /历史记录/.test(norm);
    const hasMinCue = /(?:最少|最低|最小|最差|最惨|最低值|\bmin\b|\bminimum\b|\blowest\b|\bleast\b|\bfewest\b)/.test(remaining);
    const hasSumCue = /(?:合[计計]|总计|总共|一共|累计|总数|总和|共搬|共杀|共获|共得|总(?:击杀|搬蛋|救援|金蛋|红蛋)|\bsum\b|\btotal\b)/.test(remaining);
    const hasStrictMatchCountCue = /(?:多少场|几场|几局|多少局|打了几|打了多少|场数|局数|场次数量|场次数|遇到.{0,8}(?:几次|多少次)|\bcount\b|how\s+many\s+(?:games|matches|shifts))/.test(remaining);
    const hasAnyCountCue = hasStrictMatchCountCue || /(?:几次|多少次|次数)/.test(remaining);
    const hasHowMuchCue = /(?:多少|几(?:颗|只|片|次|波|点))/.test(remaining);

    // 14. Subject (team vs personal)
    const isTeam = /(?:团队|團隊|全队|全隊|队伍|全员|チーム|\bteam\b)/.test(remaining);
    let asksBossKills = false;

    // 15. Metrics (check before outcome so "通过波次" doesn't trigger outcome='clear')
    const setMetric = (key, boss = null) => {
      spec.metric = cloneMetric(key, boss);
    };

    if (!rate && !selfProfile) {
      if (matchRegex(/(?:金[鳞鱗]片?|金のウロコ|gold\s*scales?)/, m => `metric:scales.gold:${m[0]}`)) {
        setMetric('scales.gold');
      } else if (matchRegex(/(?:银鳞片|银鳞|silver\s*scales?)/, m => `metric:scales.silver:${m[0]}`)) {
        setMetric('scales.silver');
      } else if (matchRegex(/(?:铜鳞片|铜鳞|bronze\s*scales?)/, m => `metric:scales.bronze:${m[0]}`)) {
        setMetric('scales.bronze');
      } else if (matchRegex(/(?:总鳞片|鳞片|鳞|\bscales?\b)/, m => `metric:scales.total:${m[0]}`)) {
        setMetric('scales.total');
      } else if (matchRegex(/(?:打工点数|报酬点数|点数|job\s*points?|jobpoint)/, m => `metric:jobPoint:${m[0]}`)) {
        setMetric('jobPoint');
      } else if (matchRegex(/(?:通过波次|通过几波|平均波次|场均波次|波次|波数|过几波|passed\s*waves?)/, m => `metric:passedWaves:${m[0]}`)) {
        setMetric('passedWaves');
      } else if (matchRegex(/(?:被救援|被救|倒地|やられた回数|阵亡|死亡|死得|死了|死最少|死最多|变泳圈|泳圈|\brescued\b|\bdeaths?\b)/, m => `metric:me.deaths:${m[0]}`)) {
        setMetric('me.deaths');
      } else if (matchRegex(/(?:救队友|救人|救援|救起|拉人|\brescues?\b)/, m => `metric:me.rescues:${m[0]}`)) {
        setMetric('me.rescues');
      } else if (matchRegex(/(?:协助搬蛋|协助交蛋|协助金蛋|协助蛋|协助|助攻|传蛋|\bassists?\b)/, m => `metric:me.assist:${m[0]}`)) {
        setMetric('me.assist');
      } else if (matchRegex(/(?:红蛋|紅蛋|普通鲑鱼卵|普通蛋|チームのイクラ|power\s*eggs?|\bpower\b)/, m => `metric:power:${m[0]}`)) {
        setMetric(isTeam ? 'team.power' : 'me.power');
      } else if (matchRegex(/(?:搬的?蛋|交的?蛋|金蛋|金イクラ|金鲑鱼卵|搬了多少蛋|搬多少蛋|golden\s*eggs?|\beggs?\b)/, m => `metric:eggs:${m[0]}`)) {
        setMetric(isTeam ? 'team.eggs' : 'me.eggs');
      } else if (matchRegex(/(?:危险度|危度|\bdanger\b|\bhazard\b)/, m => `metric:hazard:${m[0]}`)) {
        setMetric('hazard');
      } else if (matchRegex(/(?:段位分数|段位分|最高段位|最低段位|段位最高|段位最低|打工分数|结束分数|分数|最高分|最低分|階級分數|評価ポイント|(?:grade|rank)\s*points?|grade\s*score)/, m => `metric:gradePoint:${m[0]}`)) {
        setMetric('gradePoint');
      } else if (spec.operation === 'avg' && /(?:平均|场均)\s*分(?!钟)/.test(norm)) {
        setMetric('gradePoint');
      } else if (!spec.filters.grade && !hasStrictMatchCountCue && matchRegex(/(?:段位)/, m => `metric:gradePoint:${m[0]}`)) {
        setMetric('gradePoint');
      } else if (spec.filters.boss) {
        if (matchRegex(/(?:出现数量|出现|刷出|刷新|刷了|刷最多|出最多|\bpop\b|\bappeared\b)/, m => `metric:boss.appeared:${m[0]}`)) {
          setMetric('boss.appeared', spec.filters.boss);
        } else if (matchRegex(/(?:杀怪|击杀|擊殺|杀敌|打怪|清怪|击倒|擊倒|打倒|讨伐|討伐数|消灭|干掉|处理|杀|\bkills?\b|\bdefeat\b)/, m => `metric:boss.kill:${m[0]}`)) {
          asksBossKills = true;
          setMetric(isTeam ? 'boss.team' : 'boss.me', spec.filters.boss);
        } else if (!hasAnyCountCue && !/(?:的局|的场|场次|列表|哪些场|哪些局)/.test(remaining)) {
          setMetric(isTeam ? 'boss.team' : 'boss.me', spec.filters.boss);
        }
      } else if (matchRegex(/(?:杀巨大鲑鱼|巨大鲑鱼击杀|杀boss|打boss|杀怪|击杀|擊殺|オオモノ討伐数|杀敌|打怪|清怪|杀了|杀得|\bkills?\b)/, m => `metric:kills:${m[0]}`)) {
        setMetric(isTeam ? 'team.kills' : 'me.kills');
      }
    }

    // 16. Outcome (if not win_rate and not already set by failedWave)
    if (!rate && !spec.filters.outcome) {
      if (matchRegex(/(?:未通过|没通过|没过|失败|失敗|翻车|翻車|灭队|团灭|输了|\bfail\b|\bfailed\b|\bloss\b|\blose\b)/, m => `outcome:fail:${m[0]}`)) {
        spec.filters.outcome = 'fail';
      } else if (matchRegex(/(?:通过|通关|过关|胜利|赢了|全过|\bclear\b|\bcleared\b|\bwin\b|\bwon\b)/, m => `outcome:clear:${m[0]}`)) {
        spec.filters.outcome = 'clear';
      }
    }

    // 17. Finalize operation
    const metricMeta = spec.metric ? METRICS[spec.metric.key] : null;
    const isSummable = !!metricMeta?.summable;

    if (!spec.operation) {
      if (hasMaxCue && !hasMinCue) {
        spec.operation = 'max';
        explicitOp = true;
        matched.push('op:max');
      } else if (hasMinCue) {
        spec.operation = 'min';
        explicitOp = true;
        matched.push('op:min');
      } else if (hasStrictMatchCountCue) {
        spec.operation = 'count';
        explicitOp = true;
        matched.push('op:count');
        if (spec.metric && spec.metric.boss) spec.metric = null;
      } else if (hasSumCue && spec.metric && isSummable) {
        spec.operation = 'sum';
        explicitOp = true;
        matched.push('op:sum');
      } else if (hasAnyCountCue && !asksBossKills && (!spec.metric || !isSummable || spec.metric.boss)) {
        spec.operation = 'count';
        explicitOp = true;
        matched.push('op:count');
        if (spec.metric && spec.metric.boss) spec.metric = null;
      } else if (hasSumCue) {
        spec.operation = 'count';
        explicitOp = true;
        matched.push('op:count');
      } else if (hasListCue) {
        spec.operation = 'list';
        spec.limit = 10;
        matched.push('op:list');
      } else if (spec.metric) {
        // A named Salmonid plus a kill verb asks for the total unless a
        // ranking, average, job count, list or single job was requested.
        if (asksBossKills && !/(?:单场|單場|哪一?[场場局]|一[场場局])/.test(remaining)) {
          spec.operation = 'sum';
          matched.push('op:default_sum');
        } else if (hasHowMuchCue && isSummable) {
          spec.operation = 'sum';
          explicitOp = true;
          matched.push('op:sum');
        } else {
          spec.operation = 'max';
          matched.push('op:default_max');
        }
      } else if (hasAnyFilter(spec.filters) || (spec.scopeText && /^(?:我|的|战绩|打工|对局|比赛|局|场|[\s?？。!！])*$/u.test(remaining.trim()))) {
        spec.operation = 'list';
        spec.limit = 10;
        matched.push('op:default_list');
      }
    }

    if (ranking) {
      const board = ['count','rate','eggs','kills'].includes(options.board) ? options.board :
        rate ? 'rate' : spec.metric?.key === 'me.eggs' ? 'eggs' : spec.metric?.key === 'me.kills' ? 'kills' : 'count';
      spec.teammateBoard = board;
      spec.minSharedJobs = Number.isSafeInteger(options.minSharedJobs) && options.minSharedJobs > 0
        ? options.minSharedJobs : MIN_TEAMMATE_JOBS;
      if (board !== 'count') {
        spec.teammateOrder = spec.operation === 'bottom' || hasMinCue ? 'asc' : 'desc';
        if (board === 'rate') spec.teammateRate = spec.teammateOrder;
        else spec.teammateMetric = board;
      }
      spec.resolve = board === 'rate'
        ? {before:[...rankFilters,'和'].join(' '), after:spec.filters.king ? '一起的击倒率' : '一起的通过率'}
        : {before:[...rankFilters,'我和'].join(' '), after:'对比'};
      if (!['top','bottom'].includes(spec.operation)) spec.limit = DEFAULT_SPEC.limit;
      spec.operation = 'teammates';
      spec.metric = null;
      explicitOp = true;
    } else if (spec.player) {
      const key = spec.metric?.key;
      if (key?.startsWith('team.') && spec.subject !== 'compare') spec.subject = 'me';
      if (spec.subject !== 'me') {
        if (key && !key.startsWith('me.')) spec.problem = 'unsupported_player_metric';
        if (spec.subject === 'compare' && ['win_rate','count','top','bottom','list'].includes(spec.operation) &&
            !(!key && spec.operation === 'list')) spec.problem = 'unsupported_player_metric';
        if (!key && !['win_rate','count'].includes(spec.operation) && !hasListCue) {
          spec.operation = 'profile';
        } else if (spec.subject === 'compare' && spec.operation === 'max' && !hasMaxCue) {
          spec.operation = 'avg';
        }
        if (spec.subject === 'compare' && !key && spec.operation === 'list') spec.operation = 'profile';
      }
    }

    // 18. Validate metric-requiring operations
    const metricOps = new Set(['max', 'min', 'top', 'bottom', 'sum', 'avg']);
    if (spec.operation && metricOps.has(spec.operation) && !spec.metric) {
      if (spec.filters.boss) {
        setMetric(isTeam ? 'boss.team' : 'boss.me', spec.filters.boss);
      } else {
        spec.operation = null;
        explicitOp = false;
      }
    }

    // 19. Confidence score
    const filterCount = Object.values(spec.filters).filter(v => v !== null && v !== undefined && v !== '').length;
    if (!spec.operation) {
      spec.confidence = 0;
    } else if (['win_rate','count','teammates','profile'].includes(spec.operation)) {
      spec.confidence = Number(Math.min(0.98, 0.85 + Math.min(0.13, filterCount * 0.05)).toFixed(2));
    } else if (spec.operation === 'list') {
      spec.confidence = Number(Math.min(0.92, 0.72 + Math.min(0.2, filterCount * 0.08)).toFixed(2));
    } else if (explicitOp && spec.metric) {
      spec.confidence = Number(Math.min(0.99, 0.9 + Math.min(0.09, filterCount * 0.03)).toFixed(2));
    } else if (spec.metric) {
      spec.confidence = Number(Math.min(0.85, 0.75 + Math.min(0.1, filterCount * 0.04)).toFixed(2));
    } else {
      spec.confidence = 0;
      spec.operation = null;
    }

    spec.metric = labelForSubject(spec.metric, spec.subject);
    spec.matchedTokens = matched;
    spec.tags = describeSpec(spec);
    return spec;
  }

  function normalizeSpecForExecution(spec) {
    if (!spec || typeof spec !== 'object') return createSpec('');
    const merged = {
      ...createSpec(spec.raw || ''),
      ...spec,
      filters: { ...DEFAULT_FILTERS, ...(spec.filters || {}) }
    };
    if (merged.metric && merged.metric.key && METRICS[merged.metric.key]) {
      const base = METRICS[merged.metric.key];
      merged.metric = {
        key: base.key,
        label: merged.metric.label || base.label,
        unit: merged.metric.unit !== undefined ? merged.metric.unit : base.unit,
        ...(merged.metric.boss ? { boss: merged.metric.boss } : {})
      };
    }
    if (merged.operation && (spec.confidence === undefined || spec.confidence === null)) {
      merged.confidence = 1;
    }
    merged.metric = labelForSubject(merged.metric, merged.subject);
    merged.tags = describeSpec(merged);
    return merged;
  }

  function compareJobsNewestFirst(a, b) {
    const ta = Date.parse(a?.time ?? '');
    const tb = Date.parse(b?.time ?? '');
    if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return tb - ta;
    const sa = String(a?.time ?? '');
    const sb = String(b?.time ?? '');
    if (sa !== sb) return sb.localeCompare(sa);
    const ia = Number.isFinite(a?.index) ? a.index : -1;
    const ib = Number.isFinite(b?.index) ? b.index : -1;
    if (ia !== ib) return ib - ia;
    return String(b?.id ?? '').localeCompare(String(a?.id ?? ''));
  }

  function teammateOf(job, player) {
    return player && job.players?.find(p => p && !p.me && p.key === player.key);
  }

  // Player weapon slots cover the waves actually played, including Xtrawaves.
  // A shift's weapon pool alone never qualifies a job. Older imports may
  // identify the weapon without enough slots to locate it in a specific wave.
  function weaponAssignments(job, spec) {
    const weapon = spec?.filters?.weapon;
    if (!weapon) return [];
    const owner = spec.subject === 'teammate' ? teammateOf(job, spec.player) : getMe(job);
    const slots = owner?.weapons;
    if (!Array.isArray(slots)) return [];
    const aligned = slots.length === job.waves?.length &&
      job.waves.every((w,i) => w?.number === i+1);
    const matches = [];
    slots.forEach((w,i) => {
      if (matchesWeaponName(w?.name, weapon)) {
        matches.push({name:w.name, wave:aligned ? i+1 : null, extra:aligned && i>=waveCount(job)});
      }
    });
    return matches;
  }

  function matchesFilters(job, spec) {
    const {filters, player, subject} = spec;
    if (!job || !filters) return true;
    const mate = teammateOf(job, player);
    if (filters.teammate && !mate) return false;

    if (filters.rule && job.rule !== filters.rule) return false;
    if (filters.stage) {
      if (!matchesEntity(job.stage?.name, filters.stage, ALIASES.stages)) return false;
    }
    if (filters.weapon && !weaponAssignments(job,spec).length) return false;
    if (filters.special) {
      const owner = subject === 'teammate' ? mate : getMe(job);
      if (!owner?.special || !matchesEntity(owner.special.name, filters.special, ALIASES.specials)) return false;
    }
    if (filters.boss) {
      const bosses = Array.isArray(job.bosses) ? job.bosses : [];
      const found = bosses.some(b =>
        b && matchesEntity(b.name, filters.boss, ALIASES.bosses) &&
        ((b.appeared || 0) > 0 || (b.me || 0) > 0 || (b.team || 0) > 0)
      );
      if (!found) return false;
    }
    if (filters.king) {
      if (!job.king) return false;
      if (filters.king !== '__ANY__' && !matchesEntity(job.king.name, filters.king, ALIASES.kings)) {
        return false;
      }
    }
    if (filters.kingClear !== null && filters.kingClear !== undefined) {
      if (job.king?.clear !== filters.kingClear) return false;
    }
    if (filters.event || filters.tide) {
      const waves = Array.isArray(job.waves) ? job.waves : [];
      if (!waves.some(w => w &&
        (!filters.event || matchesEntity(w.event, filters.event, ALIASES.events)) &&
        (!filters.tide || matchesEntity(w.tide, filters.tide, ALIASES.tides)))) return false;
    }
    if (filters.outcome === 'clear' && job.clear !== true) return false;
    if (filters.outcome === 'fail' && job.clear !== false) return false;
    if (filters.failedWave !== null && filters.failedWave !== undefined) {
      if (job.clear !== false || job.failedWave !== filters.failedWave) return false;
    }
    if (filters.minHazard !== null && filters.minHazard !== undefined) {
      if (!Number.isFinite(job.hazard) || job.hazard < filters.minHazard ||
          (filters.minHazardExclusive && job.hazard === filters.minHazard)) return false;
    }
    if (filters.maxHazard !== null && filters.maxHazard !== undefined) {
      if (!Number.isFinite(job.hazard) || job.hazard > filters.maxHazard ||
          (filters.maxHazardExclusive && job.hazard === filters.maxHazard)) return false;
    }
    if (filters.grade) {
      if (!matchesGrade(job, filters.grade)) return false;
    }
    return true;
  }

  const waveCount = job => job.rule === 'TEAM_CONTEST' ? 5 : 3;
  function passedWavesOf(job) {
    if (!job) return null;
    if (job.clear === true) return waveCount(job);
    if (job.clear === false) {
      const fw = Number.isInteger(job.failedWave) && job.failedWave >= 1 ? job.failedWave : 1;
      return Math.max(0, Math.min(waveCount(job), fw - 1));
    }
    return null;
  }

  function metricValue(job, metric, operation, player) {
    if (!job || !metric || !metric.key) return null;
    const owner = player ? teammateOf(job, player) : getMe(job);
    if (metric.key.startsWith('me.')) return numOrNull(owner?.[metric.key.slice(3)]);
    switch (metric.key) {
      case 'team.eggs': return numOrNull(job.eggs);
      case 'team.kills': return numOrNull(job.kills);
      case 'team.power': return numOrNull(job.power);
      case 'boss.me':
      case 'boss.team':
      case 'boss.appeared': {
        if (!Array.isArray(job.bosses) || !metric.boss) return null;
        const field = metric.key.split('.')[1];
        const entry = job.bosses.find(b => b && matchesEntity(b.name, metric.boss, ALIASES.bosses));
        if (!entry) return null;
        return numOrNull(entry[field]);
      }
      case 'hazard': return numOrNull(job.hazard);
      case 'gradePoint': {
        const score = numOrNull(job.gradePoint);
        if (score === null || score < 0) return null;
        const rank = gradeRankOf(job);
        if (operation === 'avg' && (rank === null || score > (rank === 8 ? maxLegendScore : rankStep))) return null;
        // Keep rank precedence for sorting, even at the 100 / 0 boundary.
        if (rank !== null) return rank * 10000 + score;
        return score;
      }
      case 'passedWaves': return passedWavesOf(job);
      case 'jobPoint': return numOrNull(job.jobPoint);
      case 'scales.gold': return job.scales ? numOrNull(job.scales.gold) : null;
      case 'scales.silver': return job.scales ? numOrNull(job.scales.silver) : null;
      case 'scales.bronze': return job.scales ? numOrNull(job.scales.bronze) : null;
      case 'scales.total': {
        if (!job.scales) return null;
        const g = numOrNull(job.scales.gold);
        const s = numOrNull(job.scales.silver);
        const b = numOrNull(job.scales.bronze);
        if (g === null || s === null || b === null) return null;
        return g + s + b;
      }
      default:
        return null;
    }
  }

  function formatNumber(n, maxDecimals = 1) {
    if (!Number.isFinite(n)) return '—';
    if (Number.isInteger(n)) return String(n);
    return String(Number(n.toFixed(maxDecimals)));
  }

  function formatValue(value, metric, job = null) {
    if (metric?.key === 'gradePoint') {
      if (job && Number.isFinite(job.gradePoint)) {
        return job.grade && job.grade !== '—' ? `${job.grade} ${job.gradePoint}` : String(job.gradePoint);
      }
      return formatNumber(value, 1);
    }
    const numStr = formatNumber(value, 1);
    const unit = metric?.unit ?? '';
    if (!unit) return numStr;
    if (unit === '%') return `${numStr}%`;
    return `${numStr} ${unit}`;
  }

  function metricFullLabel(metric) {
    if (!metric) return '';
    return metric.boss ? `${metric.label}（${metric.boss}）` : metric.label;
  }

  const interruption = '对局中断：没有波次结算，不计入统计';

  // The timeline and archive can describe the same job. Keep one primary
  // reason per ID and show any extra validation issues under that reason.
  function exclusionSummary(excluded, shifts) {
    const groups = new Map();
    function add(reason, count, others = []) {
      if (!count) return;
      const group = groups.get(reason) ?? {reason, count:0, also:new Map()};
      group.count += count;
      for (const other of others) {
        if (other !== reason) group.also.set(other, (group.also.get(other) ?? 0) + 1);
      }
      groups.set(reason, group);
    }
    let known = 0;
    for (const reasons of excluded.values()) {
      if (!reasons.size) continue;
      add(reasons.has(interruption) ? interruption : reasons.values().next().value, 1, reasons);
      known++;
    }
    // Older snapshots may have only shift totals. Never apply a whole
    // shift's totals to a partial date range.
    const stopped = shifts.reduce((n,s) => n + (s.interrupted ?? 0), 0);
    const other = shifts.reduce((n,s) => n + (s.excluded ?? 0), 0);
    const total = Math.max(excluded.size, stopped + other);
    const extraStops = Math.min(total - known, Math.max(0, stopped - (groups.get(interruption)?.count ?? 0)));
    add(interruption, extraStops);
    const remaining = total - known - extraStops;
    const incomplete = Math.min(other, remaining);
    add('结算或波次数据不完整', incomplete);
    add('未记录具体原因', remaining - incomplete);
    const reasons = [...groups.values()].map(({reason,count,also}) => ({
      reason,count,also:[...also].map(([reason,count]) => ({reason,count}))
    })).sort((a,b) => b.count - a.count);
    return {excludedCount:total, excludedReasons:reasons};
  }

  // Statistics use jobs. The timeline supplies the numbering shown by the
  // overview and detail routes, including gaps left by disconnected players.
  function searchScope(data, spec) {
    const byShift = ['current_shift','previous_shift','chosen_shift'].includes(spec.scope);
    const shifts = (data?.shifts ?? []).filter(s => !byShift || s.id === spec.shiftId);
    const {period} = spec;
    const inScope = j => {
      if (!j || (byShift && !spec.shiftId)) return false;
      if (!period) return !byShift || j.shift === spec.shiftId;
      const time = Date.parse(j.time);
      if (!(time >= period.start && time < period.end)) return false;
      if (!byShift || j.shift === spec.shiftId) return true;
      // Archived exclusions have timestamps but may lack a shift ID.
      return !j.shift && time >= Date.parse(shifts[0]?.start) && time < Date.parse(shifts[0]?.end);
    };
    const invalid = j => j.interrupted === true || j.supported === false;
    const indices = new Map();
    const excluded = new Map();
    function exclude(job) {
      const reasons = excluded.get(job.id) ?? new Set();
      if (job.interrupted) reasons.add(interruption);
      for (const reason of job.reasons ?? []) {
        if (typeof reason === 'string' && reason) reasons.add(reason);
      }
      excluded.set(job.id, reasons);
    }
    for (const job of data?.chartJobs ?? []) {
      if (!inScope(job)) continue;
      if (invalid(job)) exclude(job);
      else if (job.index != null) indices.set(job.id, job.index);
    }
    for (const job of data?.excluded ?? []) {
      if (inScope(job)) exclude(job);
    }
    const validJobs = [];
    for (const job of data?.jobs ?? []) {
      if (!inScope(job)) continue;
      if (spec.excludeInvalid !== false && invalid(job)) {
        exclude(job);
        continue;
      }
      const index = indices.get(job.id);
      validJobs.push(index != null && index !== job.index ? {...job, index} : job);
    }
    const summary = spec.excludeInvalid === false ? {excludedCount:0, excludedReasons:[]}
      : exclusionSummary(excluded, period ? [] : shifts);
    return { validJobs, ...summary, totalCandidateJobs: validJobs.length + summary.excludedCount };
  }

  function groupGradeScores(scored) {
    const groups = new Map();
    for (const {job} of scored) {
      const rank = gradeRankOf(job);
      const grade = GRADE_TABLE[rank]?.canonical ?? job.grade ?? '未知';
      const group = groups.get(grade) ?? {grade, rank, count: 0, sum: 0};
      group.count++;
      group.sum += job.gradePoint;
      groups.set(grade, group);
    }
    return [...groups.values()]
      .sort((a, b) => a.rank - b.rank)
      .map(g => ({...g, avg: g.sum / g.count}));
  }

  function averageGrade(groups, count) {
    // Weight each job equally on the chart's continuous scale. Rank 8 keeps
    // all points above 800, including scores well past the next 100 points.
    const total = groups.reduce((n, g) => n + g.rank * rankStep * g.count + g.sum, 0);
    const rank = Math.min(GRADE_TABLE.length - 1, Math.floor(total / (count * rankStep)));
    const points = (total - rank * rankStep * count) / count;
    return { grade: GRADE_TABLE[rank].canonical, points };
  }

  const playerProblems = {
    ambiguous_teammate:'有多位同名队友，请按编号选择。',
    unknown_teammate:'没有找到这位队友。输入 @ 从同场记录中选择。',
    multiple_teammates:'一次只能选择一位队友与你对比。',
    unsupported_player_metric:'无法按队友统计这一项。可查询搬蛋、协助搬蛋、红蛋、总击杀、救援和被救援。'
  };

  function teammateLeaders(jobs, people, spec) {
    const limit = clampLimit(spec.limit);
    const metric = spec.teammateMetric;
    const minJobs = spec.teammateOrder ? spec.minSharedJobs : 1;
    const counts = new Map();
    for (const job of jobs) {
      const seen = new Set();
      const clear = spec.teammateRate && spec.filters.king ? job.king?.clear : job.clear;
      if (spec.teammateRate && typeof clear !== 'boolean') continue;
      for (const p of job.players ?? []) {
        if (!p || p.me || seen.has(p.key) || !people.players.has(p.key)) continue;
        if (metric && !Number.isFinite(p[metric])) continue;
        seen.add(p.key);
        let row = counts.get(p.key);
        if (!row) {
          row = {player:playerInfo(people.players.get(p.key)), count:0, clears:0, total:0};
          counts.set(p.key,row);
        }
        row.count++;
        if (metric) row.total+=p[metric];
        if (clear === true) row.clears++;
      }
    }
    // Compare fractions before display rounding. More shared jobs only break
    // display-order ties, never a tie in the rank itself.
    const field = metric ? 'total' : 'clears';
    const compare = spec.teammateOrder
      ? (a,b) => (a[field]*b.count - b[field]*a.count) * (spec.teammateOrder === 'asc' ? 1 : -1)
      : (a,b) => b.count - a.count;
    const rows = [...counts.values()].filter(row => row.count >= minJobs);
    rows.sort((a,b) => compare(a,b) || b.count - a.count ||
      a.player.name.localeCompare(b.player.name) || a.player.key.localeCompare(b.player.key));
    const result = [];
    for (const [i,row] of rows.entries()) {
      const rank = i && compare(row,rows[i-1]) === 0 ? result[i-1].rank : i+1;
      if (rank > limit) break;
      result.push({...row, rank, rate:(row.clears/row.count)*100, average:metric ? row.total/row.count : null});
    }
    return {items:result, eligibleCount:rows.length};
  }

  const personalMetrics = Object.values(METRICS).filter(metric => metric.key.startsWith('me.'));
  function playerStats(jobs, spec) {
    const useMe = spec.subject !== 'teammate';
    const usePeer = spec.subject !== 'me';
    const operation = spec.operation === 'profile' ? 'avg' : spec.operation;
    const aggregate = values => {
      if (operation === 'max') return values.reduce((a,b) => Math.max(a,b));
      if (operation === 'min') return values.reduce((a,b) => Math.min(a,b));
      const sum = values.reduce((a,b) => a+b,0);
      return operation === 'sum' ? sum : sum / values.length;
    };
    const rows = [], metricJobs = [];
    for (const metric of spec.metric ? [spec.metric] : personalMetrics) {
      const mine = [], theirs = [];
      for (const job of jobs) {
        const a = useMe ? metricValue(job, metric, operation) : null;
        const b = usePeer ? metricValue(job, metric, operation, spec.player) : null;
        if ((useMe && a == null) || (usePeer && b == null)) continue;
        if (spec.metric) metricJobs.push(job);
        if (useMe) mine.push(a);
        if (usePeer) theirs.push(b);
      }
      const sampleCount = useMe ? mine.length : theirs.length;
      if (!sampleCount) continue;
      const me = useMe ? aggregate(mine) : null, teammate = usePeer ? aggregate(theirs) : null;
      rows.push({metric, sampleCount, me, teammate, delta:spec.subject === 'compare' ? me-teammate : null});
    }
    return {rows, metricJobs};
  }

  function executeQuery(rawSpec, data) {
    const spec = normalizeSpecForExecution(rawSpec);
    const tags = spec.tags;
    if (spec.scopeError || spec.scopeConflict || (spec.scope==='previous_shift' && !spec.shiftId)) {
      const status = spec.scopeError || (spec.scopeConflict ? 'scope_conflict' : 'no_previous_shift');
      const message = scopeErrors[status] ?? (spec.scopeConflict ? '请只指定一个排班和一个时间范围。'
        : '没有更早的对应排班。请点「选排班」或输入日期区间。');
      return {spec,ok:false,status,kind:'empty',items:[],tags:[],summary:null,tieCount:0,
        totalCandidateJobs:0,matchedCount:0,excludedCount:0,excludedReasons:[],message};
    }
    const {validJobs, ...scope} = searchScope(data, spec);

    if (!data?.jobs?.length) {
      return {
        ok: false,
        status: 'no_data',
        kind: 'empty',
        spec,
        ...scope,
        matchedCount: 0,
        items: [],
        tieCount: 0,
        summary: null,
        tags,
        message: '暂无可查询的打工数据。'
      };
    }

    const context = {spec, ...scope, tags, items:[], tieCount:0};
    const empty = (status, message) => ({...context, ok:status === 'no_matches', status,
      kind:'empty', matchedCount:0, summary:null, message});
    if (spec.problem === 'unsupported_player_metric' && spec.metric?.key === 'boss.me') {
      return empty(spec.problem, `NSO 只提供队友的总击杀数，无法按怪物种类细分。${spec.metric.boss}的击杀数只能查自己或全队。`);
    }
    if (spec.problem) return empty(spec.problem, playerProblems[spec.problem]);
    if (spec.filters.teammate && !spec.player) {
      const choices = vocabulary(data).people.names.get(normalize(spec.filters.teammate));
      if (!choices?.size) return empty('unknown_teammate',playerProblems.unknown_teammate);
      if (choices.size > 1) return empty('ambiguous_teammate',playerProblems.ambiguous_teammate);
      spec.player = playerInfo(choices.values().next().value);
    }
    if (!spec.operation || spec.confidence <= 0) {
      return {
        ok: false,
        status: 'unrecognized',
        kind: 'empty',
        spec,
        ...scope,
        matchedCount: 0,
        items: [],
        tieCount: 0,
        summary: null,
        tags,
        message: '暂时没看懂这个查询条件。'
      };
    }

    let matched = validJobs.filter(job => matchesFilters(job, spec));
    // A teammate profile includes contests. Its optional head-to-head
    // chart follows the same contest policy as an explicit comparison.
    let comparisonJobs = matched;
    const comparing = spec.subject === 'compare' || !!spec.teammateMetric;
    if (comparing || (spec.operation === 'profile' && spec.subject === 'teammate')) {
      const selected = spec.shiftId && data.shifts?.find(s => s.id === spec.shiftId);
      const contest = spec.filters.rule === 'TEAM_CONTEST' || selected?.rule === 'TEAM_CONTEST';
      if (!contest) comparisonJobs = matched.filter(job => job.rule !== 'TEAM_CONTEST');
      if (contest && comparing) {
        tags.push('竞赛分工不同，个人数据仅供参考');
      } else if (comparing && comparisonJobs.length !== matched.length) {
        matched = comparisonJobs;
        tags.push('对比已排除团队打工竞赛');
        if (!matched.length) {
          return {...empty('no_matches','符合条件的同场记录都来自团队打工竞赛。'),
            hint:'在问题中加上「竞赛」，即可单独对比这些场次。'};
        }
      }
    }
    if (matched.length === 0) {
      return {
        ok: true,
        status: 'no_matches',
        kind: 'empty',
        spec,
        ...scope,
        matchedCount: 0,
        items: [],
        tieCount: 0,
        summary: null,
        tags,
        message: '未找到符合条件的有效对局。'
      };
    }

    const success = {...context, ok:true, status:'ok', matchedCount:matched.length};
    if (spec.operation === 'teammates') {
      const {items,eligibleCount} = teammateLeaders(matched, vocabulary(data).people, spec);
      if (!items.length && spec.teammateOrder && spec.minSharedJobs > 1) {
        return {...empty('no_matches',`所选范围内没有同场满 ${spec.minSharedJobs} 场的队友。`),
          hint:'可以降低最少同场数，或扩大搜索范围。'};
      }
      if (!items.length) return empty('no_matches','未找到符合条件的有效对局。');
      const top = spec.teammateMetric ? items[0].average : spec.teammateRate ? items[0].rate : items[0].count;
      const tieCount = items.filter(i => i.rank === 1).length;
      const message = !spec.teammateOrder ? '按有效同场次数排名，包含随机匹配的队友。'
        : tieCount > 1 ? `共 ${eligibleCount} 名队友符合条件，${tieCount} 人并列第 1 名。`
        : `共 ${eligibleCount} 名队友符合条件。`;
      return {...success, kind:'teammates', items,
        summary:{value:top, sampleCount:matched.length, tieCount, eligibleCount}, message};
    }
    if (spec.subject === 'compare' || spec.operation === 'profile') {
      const {rows, metricJobs} = playerStats(matched,spec);
      if (!rows.length) return empty('no_matches','未找到包含该指标有效数据的对局。');
      const sampleCount = spec.metric ? rows[0].sampleCount : matched.length;
      return {...success, kind:spec.subject === 'compare' ? 'comparison' : 'profile',
        comparisonJobs:spec.metric ? metricJobs : comparisonJobs,
        summary:{sampleCount, rows,
          clears:matched.filter(j => j.clear).length, operation:spec.operation === 'profile' ? 'avg' : spec.operation},
        message:spec.subject === 'me' ? `有效对局 ${sampleCount} 场` : `有效同场 ${sampleCount} 场`};
    }
    const owner = spec.subject === 'teammate' ? spec.player : null;
    const newestMatched = [...matched].sort(compareJobsNewestFirst);

    // LIST
    if (spec.operation === 'list') {
      const limit = clampLimit(spec.limit, 10);
      const sliced = newestMatched.slice(0, limit);
      const items = sliced.map((job, idx) => {
        const value = metricValue(job, spec.metric, spec.operation, owner);
        return {
          rank: idx + 1, job, value, tied: false,
          displayValue: spec.metric ? (value == null ? '—' : formatValue(value, spec.metric, job))
            : job.clear ? '通过' : (job.failedWave ? `W${job.failedWave} 失败` : '失败')
        };
      });
      return {
        ok: true,
        status: 'ok',
        kind: 'list',
        spec,
        ...scope,
        matchedCount: matched.length,
        items,
        tieCount: 0,
        summary: {
          operation: 'list',
          label: '符合条件的对局',
          value: matched.length,
          displayValue: `${matched.length} 场`,
          shownCount: items.length
        },
        tags,
        message: `共 ${matched.length} 场匹配，展示最近 ${items.length} 场。`
      };
    }

    if (spec.operation === 'win_rate' || spec.operation === 'count') {
      const kingBattle = Boolean(spec.filters.king);
      const counting = spec.operation === 'count';
      const clears = matched.filter(j => (kingBattle ? j.king?.clear : j.clear) === true).length;
      const fails = matched.length - clears;
      const rate = (clears / matched.length) * 100;
      const avgWaves = kingBattle ? null : matched.reduce((n, j) => n + passedWavesOf(j), 0) / matched.length;
      const recentJobs = newestMatched.slice(0, 5);
      const rateLabel = kingBattle ? '头目击倒率' : '通过率';
      const displayValue = counting ? `${matched.length} 场` : `${formatNumber(rate, 1)}%`;
      const message = kingBattle
        ? `共 ${matched.length} 场头目战，击倒 ${clears} 场，未击倒 ${fails} 场。`
        : `共 ${matched.length} 场有效对局，通过 ${clears} 场，未通过 ${fails} 场。`;
      return {
        ok: true,
        status: 'ok',
        kind: 'aggregate',
        spec, ...scope,
        matchedCount: matched.length,
        items: [],
        tieCount: 0,
        recentJobs,
        summary: {
          operation: spec.operation,
          label: counting ? '对局数' : rateLabel,
          value: counting ? matched.length : rate,
          kingBattle, rate, displayValue, clears, fails,
          total: matched.length,
          sampleCount: matched.length,
          unit: counting ? '场' : '%',
          avgWaves: counting ? null : avgWaves,
          waveCount: matched.every(j => waveCount(j) === waveCount(matched[0])) ? waveCount(matched[0]) : null,
          avgWavesDisplay: counting || kingBattle ? null : `${formatNumber(avgWaves, 2)} 波`,
          recentJobs
        },
        tags, message
      };
    }

    // Metric-based operations: max, min, top, bottom, sum, avg
    const scored = [];
    for (const job of matched) {
      const value = metricValue(job, spec.metric, spec.operation, owner);
      if (value !== null) {
        scored.push({ job, value });
      }
    }

    if (scored.length === 0) {
      if (spec.metric?.key?.startsWith('scales.')) {
        return {...empty('no_matches','所选范围内没有可统计的鳞片记录。'),
          hint:'只统计结算中记录了鳞片数量的场次。可以换个排班再查。'};
      }
      return empty('no_matches','未找到包含该指标有效数据的对局。');
    }

    const byWaves = ['me.eggs','team.eggs','me.kills','team.kills','boss.me','boss.team'].includes(spec.metric.key);
    const formats = byWaves ? [
      {label:'常规打工与大型跑 · 3 波', entries:scored.filter(e => waveCount(e.job) === 3)},
      {label:'团队打工竞赛 · 5 波', entries:scored.filter(e => waveCount(e.job) === 5)}
    ].filter(group => group.entries.length) : [];
    if (formats.length === 2 && ['max','min','top','bottom'].includes(spec.operation)) {
      const groups = formats.map(({label, entries}) => ({
        label, ...scoreResult(spec, entries, {}, [])
      }));
      return {...success, kind:'grouped', matchedCount:scored.length, groups,
        message:'三波与五波场次分别排名。'};
    }
    const result = scoreResult(spec, scored, scope, tags);
    if (formats.length === 2 && result.kind === 'aggregate') {
      // Totals and means still cover the entire query. Split only the records.
      const best = formats.map(({label, entries}) => {
        const winner = entries.reduce((a,b) => a.value > b.value ||
          (a.value === b.value && compareJobsNewestFirst(a.job,b.job) < 0) ? a : b);
        return {label, job:winner.job, displayValue:formatValue(winner.value, spec.metric, winner.job)};
      });
      Object.assign(result.summary, {best, bestJob:null, bestDisplayValue:null, minDisplay:null, maxDisplay:null});
    }
    return result;
  }

  function scoreResult(spec, scored, scope, tags) {
    // MAX / MIN
    if (spec.operation === 'max' || spec.operation === 'min') {
      const isMax = spec.operation === 'max';
      let extreme = scored[0].value;
      for (const entry of scored) {
        if (isMax ? entry.value > extreme : entry.value < extreme) {
          extreme = entry.value;
        }
      }
      const winners = scored
        .filter(entry => entry.value === extreme)
        .sort((a, b) => compareJobsNewestFirst(a.job, b.job));
      const tied = winners.length > 1;
      const items = winners.map(entry => ({
        rank: 1,
        job: entry.job,
        value: entry.value,
        displayValue: formatValue(entry.value, spec.metric, entry.job),
        tied
      }));
      const mLabel = metricFullLabel(spec.metric);
      const topDisplay = items[0].displayValue;
      return {
        ok: true,
        status: 'ok',
        kind: 'ranking',
        spec,
        ...scope,
        matchedCount: scored.length,
        items,
        tieCount: items.length,
        summary: {
          operation: spec.operation,
          label: `${mLabel}${isMax ? '最高' : '最低'}`,
          metric: spec.metric,
          value: extreme,
          displayValue: topDisplay,
          count: scored.length,
          tieCount: items.length
        },
        tags,
        message: spec.filters.weapon || spec.filters.special
          ? `在匹配的 ${scored.length} 场中，${mLabel}${isMax ? '最高' : '最低'}为 ${topDisplay}。`
          : `${mLabel}${isMax ? '最高' : '最低'}纪录为 ${topDisplay}。`
      };
    }

    // TOP / BOTTOM
    if (spec.operation === 'top' || spec.operation === 'bottom') {
      const isTop = spec.operation === 'top';
      const limit = clampLimit(spec.limit, 5);
      const sorted = [...scored].sort((a, b) => {
        if (a.value !== b.value) return isTop ? b.value - a.value : a.value - b.value;
        return compareJobsNewestFirst(a.job, b.job);
      });

      const ranked = [];
      let prevValue = null;
      let prevRank = 0;
      for (let i = 0; i < sorted.length; i++) {
        const entry = sorted[i];
        const rank = (i > 0 && entry.value === prevValue) ? prevRank : (i + 1);
        prevValue = entry.value;
        prevRank = rank;
        ranked.push({ rank, job: entry.job, value: entry.value });
      }

      const cutoffIndex = Math.min(limit, ranked.length) - 1;
      const cutoffValue = ranked[cutoffIndex].value;
      const selected = [];
      for (let i = 0; i < ranked.length; i++) {
        if (i < limit || ranked[i].value === cutoffValue) {
          selected.push(ranked[i]);
        } else {
          break;
        }
      }

      const valueCounts = new Map();
      for (const item of selected) {
        valueCounts.set(item.value, (valueCounts.get(item.value) || 0) + 1);
      }

      const items = selected.map(item => ({
        rank: item.rank,
        job: item.job,
        value: item.value,
        displayValue: formatValue(item.value, spec.metric, item.job),
        tied: valueCounts.get(item.value) > 1
      }));
      const tieCount = items.filter(it => it.tied).length;
      const mLabel = metricFullLabel(spec.metric);
      return {
        ok: true,
        status: 'ok',
        kind: 'ranking',
        spec,
        ...scope,
        matchedCount: scored.length,
        items,
        tieCount,
        summary: {
          operation: spec.operation,
          label: `${mLabel}${isTop ? '前' : '倒数'} ${limit} 场`,
          metric: spec.metric,
          value: items[0].value,
          displayValue: items[0].displayValue,
          count: scored.length,
          shownCount: items.length,
          tieCount
        },
        tags,
        message: `共 ${scored.length} 场有效对局，展示${isTop ? '最高' : '最低'}的 ${items.length} 场${items.length > limit ? '（含并列）' : ''}。`
      };
    }

    // SUM / AVG
    if (spec.operation === 'sum' || spec.operation === 'avg') {
      const isGrade = spec.metric.key === 'gradePoint';
      const sortedDesc = [...scored].sort((a, b) => {
        if (a.value !== b.value) return b.value - a.value;
        return compareJobsNewestFirst(a.job, b.job);
      });
      const maxEntry = sortedDesc[0];
      const minEntry = sortedDesc[sortedDesc.length - 1];
      const gradeGroups = isGrade ? groupGradeScores(scored) : [];
      const mixed = gradeGroups.length > 1;
      const isSum = spec.operation === 'sum';
      const meanGrade = mixed && !isSum ? averageGrade(gradeGroups, scored.length) : null;
      const sum = mixed ? null : isGrade ? gradeGroups[0].sum : scored.reduce((n, e) => n + e.value, 0);
      const avg = mixed ? meanGrade?.points ?? null : sum / scored.length;
      const recent = [...scored].sort((a,b) => compareJobsNewestFirst(a.job,b.job)).slice(0,5);
      const recentJobs = recent.map(e => e.job);
      const mainVal = isSum ? sum : avg;
      const grade = meanGrade?.grade ?? gradeGroups[0]?.grade;
      const displayValue = mixed && isSum ? '按段位分别统计'
        : isGrade ? `${grade} ${formatNumber(mainVal, 1)}`
        : formatValue(mainVal, spec.metric);
      const mLabel = metricFullLabel(spec.metric);
      return {
        ok: true,
        status: 'ok',
        kind: 'aggregate',
        spec,
        ...scope,
        matchedCount: scored.length,
        items: [],
        tieCount: 0,
        recentJobs,
        summary: {
          operation: spec.operation,
          label: isSum ? `合计 · ${mLabel}` : `场均 · ${mLabel}`,
          metric: spec.metric,
          value: mainVal,
          displayValue,
          count: scored.length,
          sampleCount: scored.length,
          unit: spec.metric.unit || '',
          sum,
          avg,
          ...(isGrade && !isSum ? {avgGrade: grade} : {}),
          gradeGroups,
          min: mixed ? null : isGrade ? minEntry.job.gradePoint : minEntry.value,
          max: mixed ? null : isGrade ? maxEntry.job.gradePoint : maxEntry.value,
          minDisplay: formatValue(minEntry.value, spec.metric, minEntry.job),
          maxDisplay: formatValue(maxEntry.value, spec.metric, maxEntry.job),
          bestJob: maxEntry.job,
          bestValue: maxEntry.value,
          bestDisplayValue: formatValue(maxEntry.value, spec.metric, maxEntry.job),
          ...(spec.metric.boss ? {recentBossValues:recent.map(e => formatValue(e.value, spec.metric))} : {}),
          recentJobs
        },
        tags,
        message: meanGrade ? '跨段位时，按「分数变化」曲线的刻度逐场取平均。'
          : mixed ? '跨段位分开统计，每个段位只计算本段内的分数。'
          : isSum && spec.metric.key.startsWith('scales.') ? `共 ${scored.length} 场有鳞片记录，${mLabel}合计 ${displayValue}。`
          : isSum ? `共 ${scored.length} 场有效对局，${mLabel}合计 ${displayValue}。`
          : `共 ${scored.length} 场有效对局，场均${mLabel} ${displayValue}。`
      };
    }

    return {
      ok: false,
      status: 'unrecognized',
      kind: 'empty',
      spec,
      ...scope,
      matchedCount: 0,
      items: [],
      tieCount: 0,
      summary: null,
      tags,
      message: '暂不支持该查询方式。'
    };
  }

  function search(text, data, currentShiftId, options) {
    const spec = parseQuery(text, data, currentShiftId, options);
    return executeQuery(spec, data);
  }

  return {
    DEFAULT_SPEC,
    METRICS,
    ALIASES,
    QUICK_QUERIES,
    quickQueries,
    guideVocabulary,
    shiftOptions,
    weaponAssignments,
    suggest,
    describeSpec,
    parseQuery,
    executeQuery,
    search
  };
})();
