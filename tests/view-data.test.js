import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {normalize} from '../server/normalize.js';
import {fixture} from './fixtures.js';

const source=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const snapshot={jobs:[],shifts:[],player:'测试玩家',generated:'2026-09-30T00:00:00Z',excluded:[]};
function cache(storage){const c={window:{SalmonReference:{section:()=>null}},sessionStorage:storage};vm.createContext(c);vm.runInContext(source('view-data.js'),c);vm.runInContext(source('preferences.js'),c);return c}

test('tab display cache restores only a valid snapshot and tolerates corrupt or unavailable storage',()=>{
  let saved=null;const storage={getItem:()=>saved,setItem:(key,value)=>{saved=value}};
  const first=cache(storage);assert.equal(first.window.SALMON_DATA,null);
  first.window.SalmonViewData.save(snapshot);
  assert.equal(cache(storage).window.SALMON_DATA.player,'测试玩家');
  saved='{invalid';assert.equal(cache(storage).window.SALMON_DATA,null);
  saved=JSON.stringify({jobs:[],csrf:'not a snapshot'});assert.equal(cache(storage).window.SALMON_DATA,null);
  const blocked=cache({getItem(){throw Error('blocked')},setItem(){throw Error('quota')}});
  assert.equal(blocked.window.SALMON_DATA,null);assert.doesNotThrow(()=>blocked.window.SalmonViewData.save(snapshot));
});

test('unchanged snapshots leave the DOM intact; changed data preserves selected shift and scroll; invalid data is rejected',()=>{
  const c=cache({getItem:()=>JSON.stringify(snapshot),setItem(){}}),elements=new Map(),scrolls=[];
  c.document={querySelector(selector){if(!elements.has(selector))elements.set(selector,{innerHTML:'',classList:{toggle(){}}});return elements.get(selector)}};
  Object.assign(c.window,{scrollX:0,scrollY:620,scrollTo:(...xy)=>scrolls.push(xy),addEventListener(){}});
  c.location={hash:''};vm.runInContext(source('app.js'),c);
  vm.runInContext('overview=()=>{app.innerHTML="chart:"+shiftId+":"+DATA.jobs.length}',c);
  const first={...snapshot,jobs:[{id:'one',shift:'old-shift',players:[{name:'me'}]}],shifts:[{id:'old-shift'}]};
  c.window.replaceData(first);assert.equal(elements.get('#app').innerHTML,'chart:old-shift:1');
  const before=scrolls.length;
  c.window.replaceData({...first,generated:'2026-09-30T01:00:00Z'});
  assert.equal(scrolls.length,before);assert.equal(elements.get('#app').innerHTML,'chart:old-shift:1');
  assert.throws(()=>c.window.replaceData({jobs:null}),/格式异常/);
  assert.equal(elements.get('#app').innerHTML,'chart:old-shift:1');
  c.window.replaceData({...first,jobs:[...first.jobs,{id:'two',shift:'new-shift',players:[{name:'me'}]}],shifts:[{id:'new-shift'},...first.shifts]});
  assert.equal(elements.get('#app').innerHTML,'chart:old-shift:2');assert.deepEqual(scrolls.at(-1),[0,620]);
});

test('startup without a cached snapshot distinguishes loading from an empty archive',()=>{
  const c=cache({getItem:()=>null,setItem(){}}),elements=new Map();
  c.document={querySelector(selector){if(!elements.has(selector))elements.set(selector,{innerHTML:'',classList:{toggle(){}}});return elements.get(selector)}};
  Object.assign(c.window,{addEventListener(){},scrollTo(){}});c.location={hash:''};
  vm.runInContext(source('app.js'),c);
  assert.match(elements.get('#app').innerHTML,/正在读取本机战绩/);
  c.window.replaceData(snapshot);assert.match(elements.get('#app').innerHTML,/开始你的打工复盘/);
});


function overviewContext(platform){
  const c=cache({getItem:()=>null,setItem(){}}),elements=new Map();
  c.document={querySelector(selector){
    if(!elements.has(selector))elements.set(selector,{innerHTML:'',classList:{toggle(){}},querySelectorAll:()=>[]});
    return elements.get(selector);
  },querySelectorAll:()=>[]};
  Object.assign(c.window,{navigator:{platform},addEventListener(){},scrollTo(){},SalmonRecords:{render:()=>''}});
  c.location={hash:''};c.SalmonRadarView={mount(){}};
  vm.runInContext(source('metrics.js'),c);c.SalmonStats=c.window.SalmonStats;
  vm.runInContext(source('app.js'),c);vm.runInContext("overviewMode='radar'",c);
  return {c,elements};
}

test('overview search stays beside the shift picker after a shift change and uses the platform shortcut',()=>{
  for(const [platform,shortcut,keys] of [['Win32','Ctrl+K','Control+k'],['MacIntel','⌘K','Meta+k']]){
    const {c,elements}=overviewContext(platform);
    const {record:{result:raw}}=fixture();
    const shifts=['first','second'].map(id=>({id,rule:'REGULAR',stage:raw.coopStage,weapons:[],start:raw.playedTime,end:'2026-09-21T00:00:00Z',loaded:1,total:1,complete:true}));
    const jobs=shifts.map(s=>({...normalize(raw,s,()=>''),id:'job-'+s.id,index:1}));
    const opened=[];
    c.window.SalmonSearch={open:()=>opened.push(c.window.currentShiftId()),refresh(){}};
    c.window.replaceData({...snapshot,jobs,shifts});
    const html=elements.get('#app').innerHTML;
    assert.match(html,/本期打工复盘[\s\S]*id="overview-search"[\s\S]*搜索全部战绩[\s\S]*id="shift-select"/);
    assert.ok(html.includes('aria-keyshortcuts="'+keys+'"'));
    assert.ok(html.includes('>'+shortcut+'</kbd>'));
    elements.get('#overview-search').onclick();
    elements.delete('#overview-search');
    elements.get('#shift-select').onchange({target:{value:'second'}});
    elements.get('#overview-search').onclick();
    assert.deepEqual(opened,['first','second']);
  }
});

test('Big Run is identified in the shift picker, overview and detail even without EX-WAVE special data',()=>{
  const {c,elements}=overviewContext();
  const {record:{result:raw}}=fixture({rule:'BIG_RUN'});
  raw.waveResults.push({waveNumber:4,waterLevel:1,goldenPopCount:12});
  raw.bossResult={boss:{name:'头目联合'},hasDefeatBoss:true};
  const shift={id:'big',rule:'BIG_RUN',stage:raw.coopStage,weapons:[],start:raw.playedTime,end:'2026-09-21T00:00:00Z',loaded:1,total:1,complete:true};
  const job={...normalize(raw,shift,()=>''),index:1};
  c.window.replaceData({...snapshot,jobs:[job],shifts:[shift]});
  const app=elements.get('#app');
  assert.match(app.innerHTML,/大型跑 · 示例场地/);assert.match(app.innerHTML,/最新排班 \/ 大型跑/);
  c.location.hash='#'+job.id;vm.runInContext('route()',c);
  assert.doesNotMatch(app.innerHTML,/id="overview-search"/);
  assert.match(app.innerHTML,/JOB REPORT \/ #01 · 大型跑/);
  assert.match(app.innerHTML,/EX-WAVE.*头目联合.*未知/);
});

test('Eggstra Work has its own dated shift, five wave cards and team record in place of rank',()=>{
  const {c,elements}=overviewContext();
  const {record:{result:raw}}=fixture({rule:'TEAM_CONTEST'});
  raw.afterGrade=null;raw.afterGradePoint=null;
  const shift={id:'contest',rule:'TEAM_CONTEST',stage:raw.coopStage,weapons:[],start:raw.playedTime,end:'2026-09-21T00:00:00Z',loaded:1,total:1,complete:true};
  const job={...normalize(raw,shift,()=>''),index:1};
  vm.runInContext(source('grade-chart.js'),c);
  vm.runInContext(source('personal-records.js'),c);
  c.window.replaceData({...snapshot,jobs:[job],shifts:[shift]});
  const app=elements.get('#app');
  assert.match(app.innerHTML,/09\/19 — 09\/21 · 团队打工竞赛 · 示例场地/);
  assert.match(app.innerHTML,/平均通过 <strong>5<\/strong> \/ 5 波/);
  assert.match(app.innerHTML,/单场团队搬蛋.*150 颗/);
  assert.match(app.innerHTML,/>本期纪录<\/h2>/);
  assert.doesNotMatch(app.innerHTML,/最高段位分数|data-overview-mode="score"/);
  c.location.hash='#'+job.id;vm.runInContext('route()',c);
  assert.match(app.innerHTML,/JOB REPORT \/ #01 · 团队打工竞赛/);
  assert.match(app.innerHTML,/WAVE 4[\s\S]*WAVE 5/);
  assert.doesNotMatch(app.innerHTML,/EX-WAVE/);
});

test('overview performance chart opens the selected match for pointer and keyboard activation',()=>{
  const c=cache({getItem:()=>null,setItem(){}}),elements=new Map();
  const hits=[{dataset:{chartJob:'job-normal'}},{dataset:{chartJob:'job-interrupted'}}];
  c.document={querySelector(selector){if(!elements.has(selector))elements.set(selector,{innerHTML:'',style:{},classList:{toggle(){}}});return elements.get(selector)},querySelectorAll:()=>hits};
  Object.assign(c.window,{addEventListener(){},scrollTo(){}});c.location={hash:''};
  c.openTrend=()=>assert.fail('chart points must not open trend dialog');
  vm.runInContext(source('app.js'),c);vm.runInContext('wireChart([])',c);
  hits[0].onclick();assert.equal(c.location.hash,'job-normal');
  hits[1].onclick();assert.equal(c.location.hash,'job-interrupted');
  for(const key of ['Enter',' ']){
    let prevented=false;c.location.hash='';
    hits[0].onkeydown({key,preventDefault(){prevented=true}});
    assert.equal(c.location.hash,'job-normal');assert.equal(prevented,true);
  }
});


test('overview modes align every match horizontally at narrow and wide container widths',()=>{
  const c=cache({getItem:()=>null,setItem(){}}),elements=new Map();
  c.document={querySelector(selector){if(!elements.has(selector))elements.set(selector,{innerHTML:'',classList:{toggle(){}}});return elements.get(selector)}};
  Object.assign(c.window,{innerWidth:1920,addEventListener(){},scrollTo(){}});c.location={hash:''};
  vm.runInContext(source('metrics.js'),c);vm.runInContext(source('grade-chart.js'),c);
  c.SalmonStats=c.window.SalmonStats;c.SalmonGradeChart=c.window.SalmonGradeChart;
  vm.runInContext(source('app.js'),c);
  const jobs=[620,60,80,40].map((gradePoint,i)=>({id:'job-'+i,index:i+1,gradePoint,gradeId:[8,4,4,5][i],grade:['传说','达人','达人','达人+1'][i],clear:true,continuousWithPrevious:i>0,players:[{key:'me',eggs:20+i,kills:10,deaths:0}]}));
  const centers=svg=>[...svg.matchAll(/<rect class="chart-hit[^>]+>/g)].map(([tag])=>Number(tag.match(/ x="([^"]+)"/)[1])+Number(tag.match(/ width="([^"]+)"/)[1])/2);
  for(const data of [jobs,jobs.map(j=>({...j,gradeId:8,grade:'传说'})),[jobs[0]]]){
    for(const width of [310,760,1478]){
      c.fixtureJobs=data;c.fixtureWidth=width;
      const performance=vm.runInContext('chart(fixtureJobs,{width:fixtureWidth})',c),score=c.SalmonGradeChart.render(data,{width});
      const a=centers(performance),b=centers(score);
      assert.equal(a.length,data.length);assert.equal(b.length,data.length);
      a.forEach((x,i)=>assert(Math.abs(x-b[i])<0.02,`node ${i} at width ${width}`));
      assert(performance.includes(`viewBox="0 0 ${width} 280"`));assert.match(performance,/style="height:280px"/);
    }
  }
});
