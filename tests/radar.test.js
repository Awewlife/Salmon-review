import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const ctx={window:{}};vm.createContext(ctx);
for(const file of ['metrics','radar'])vm.runInContext(readFileSync(new URL('../dist/'+file+'.js',import.meta.url),'utf8'),ctx);
const {model,render}=ctx.window.SalmonRadar;
const keys=['eggs','kills','power','rescues','deaths'];
const job=(values)=>({players:values.map((v,i)=>({key:'p'+i,me:i===0,...Object.fromEntries(keys.map(k=>[k,v]))}))});
test('radar divides personal average by team quarter average, not average of match percentages',()=>{
 const m=model([job([10,10,10,10]),job([90,0,0,10])],{method:'share'});
 assert.equal(m.count,2);assert.equal(m.rows.length,5);
 for(const d of m.rows){assert.equal(d.personal,50);assert.equal(d.baseline,17.5);assert.ok(Math.abs(d.percent-285.714285714)<1e-8)}
 assert.equal(m.max,300);
});
test('all-zero valid matches are zero percent with a visible 100 percent baseline',()=>{
 const m=model([job([0,0,0,0])]);assert.equal(m.count,1);assert.equal(m.max,100);
 assert.ok(m.rows.every(d=>d.percent===0&&d.personal===0&&d.baseline===0));assert.doesNotMatch(render([job([0,0,0,0])]),/NaN|Infinity/);
});
test('interruptions and incomplete records never dilute any dimension',()=>{
 const missing=job([10,10,10,10]);delete missing.players[2].rescues;
 const duplicate=job([10,10,10,10]);duplicate.players[2].key='p1';
 const noSelf=job([10,10,10,10]);noSelf.players[0].me=false;
 const m=model([job([20,10,10,0]),{...job([0,0,0,0]),interrupted:true},missing,duplicate,noSelf,{...job([9,9,9,9]),supported:false}]);
 assert.equal(m.count,1);assert.equal(m.excluded,5);assert.ok(m.rows.every(d=>d.personal===20&&d.baseline===10&&d.percent===200));
});
test('self is found by me flag; rescues and rescued keep their own values and direction',()=>{
 const j=job([10,20,30,40]);j.players[0].rescues=2;j.players[0].deaths=8;j.players.reverse();
 const m=model([j]);assert.equal(m.rows[3].personal,2);assert.equal(m.rows[4].personal,8);assert.ok(m.rows[4].percent>m.rows[3].percent);
 assert.match(render([j]),/生存指数由被救援次数反向计算/);
});
test('maximum individual share fits 400 percent, and missing data shows an empty state',()=>{
 const m=model([job([100,0,0,0])]);assert.equal(m.max,400);assert.ok(m.rows.every(d=>d.percent===400));
 assert.match(render([]),/暂无完整/);assert.doesNotMatch(render([]),/<svg/);
});
test('radar uses player totals, as existing quarter lines do, not enemy or wave aggregates',()=>{
 const j={...job([10,10,10,10]),kills:200,eggs:900,power:4000};
 assert.ok(model([j]).rows.every(d=>d.baseline===10&&d.percent===100));
});
test('radar tab choice survives preference save and reload',()=>{
 let value=null;const window={localStorage:{getItem:()=>value,setItem:(k,v)=>{value=v}}};
 const c=vm.createContext({window}),source=readFileSync(new URL('../dist/preferences.js',import.meta.url),'utf8');
 vm.runInContext(source,c);window.SalmonPreferences.save({overviewMode:'radar'});vm.runInContext(source,c);
 assert.equal(window.SalmonPreferences.get().overviewMode,'radar');
});

test('rescued axis reverses direction while preserving actual averages and raw ratios',()=>{
 const low=model([job([1,3,2,2])]).rows[4];
 assert.equal(low.personal,1);assert.equal(low.baseline,2);assert.equal(low.percent,50);assert.equal(low.index,200);assert.equal(low.capped,false);
 const high=model([job([4,0,2,2])]).rows[4];assert.equal(high.index,50);assert.equal(high.percent,200);
 const equal=model([job([2,2,2,2])]).rows[4];assert.equal(equal.index,100);
});
test('rescued inverse index handles zero and caps only drawing values',()=>{
 const zero=model([job([0,4,4,4])]).rows[4];assert.equal(zero.index,200);assert.equal(zero.personal,0);assert.equal(zero.capped,true);
 const allZero=model([job([0,0,0,0])]).rows[4];assert.equal(allZero.index,100);assert.equal(allZero.capped,false);
 const extreme=model([job([1,20,20,20])]).rows[4];assert.equal(extreme.index,200);assert.equal(extreme.baseline,15.25);assert.equal(extreme.capped,true);
 assert.match(render([job([1,20,20,20])]),/200%（封顶）/);
});
vm.runInContext(readFileSync(new URL('../dist/radar-export.js',import.meta.url),'utf8'),ctx);
const exporter=ctx.window.SalmonRadarExport;
const shift={stage:{name:'地图 <test> & 名称'},start:'2026-10-21T00:00:00Z',end:'2026-10-22T16:00:00Z'};
test('radar export contains same plot, five raw average rows, legend and inverse rules',()=>{
 const jobs=[job([1,20,20,20])],output=exporter.svg(jobs,shift,'玩家 <&>');
 assert.equal(output.width,900);assert.equal(output.height,1100);
 const chart=render(jobs).match(/<svg\b[\s\S]*?<\/svg>/)[0];
 assert.ok(output.svg.includes(chart.replace('<svg ','<svg x="150" y="150" width="600" height="492" ')));
 for(const text of ['搬蛋 · 颗','击杀 · 只','红蛋 · 颗','救援 · 次','被救援 · 次','全队 25% · 100% 基准','个人场均','图示指数','最高 200%','15.3','（封顶）'])assert.ok(output.svg.includes(text),text);
 assert.ok(output.svg.includes('地图 &lt;test&gt; &amp; 名称'));assert.ok(output.svg.includes('玩家 &lt;&amp;&gt;'));
 assert.doesNotMatch(output.svg,/NaN|Infinity|foreignObject|var\(--/);
 assert.match(output.svg,/2026\/10\/21 08:00/);
});
test('radar export rejects empty samples and handles all zero and long names',()=>{
 assert.throws(()=>exporter.svg([],shift));assert.match(exporter.controls([]),/disabled/);
 const output=exporter.svg([job([0,0,0,0])],shift,'玩家'.repeat(40));
 assert.match(output.svg,/textLength="820"/);assert.doesNotMatch(output.svg,/NaN|Infinity/);
});

vm.runInContext(readFileSync(new URL('../dist/radar-view.js',import.meta.url),'utf8'),ctx);
const rangeView=ctx.window.SalmonRadarView;
test('selected range is inclusive and export uses only selected matches with original numbering',()=>{
 const jobs=[job([90,10,10,10]),job([2,2,2,2]),job([4,4,4,4]),job([80,1,1,1])].map((j,i)=>({...j,id:'j'+i,index:21+i}));
 const selected=rangeView.select(jobs,1,2);
 assert.equal(selected.jobs.length,2);assert.equal(model(selected.jobs).rows[0].personal,3);
 const output=exporter.svg(selected.jobs,shift,'玩家');
 assert.match(output.svg,/本期第 22—23 场 · 已选 2 场 · 统计 2 场/);
 assert.equal(ctx.window.SalmonRadar.rangeLabel(jobs.slice(2,3)),'本期第 23 场（单场）');
 assert.match(exporter.svg(jobs.slice(2,3),shift,'玩家',{single:true}).svg,/单场五维图/);
 assert.match(render(jobs.slice(2,3),{single:true}),/本场个人/);
});
test('range clamps invalid boundaries and handles interrupted-only selection honestly',()=>{
 const jobs=[{...job([0,0,0,0]),interrupted:true,index:30}, {...job([10,10,10,10]),index:31}];
 assert.equal(rangeView.select(jobs,-10,100).jobs.length,2);
 assert.equal(rangeView.select(jobs,1,0).jobs.length,1);
 assert.equal(rangeView.select([],0,3).jobs.length,0);
 const selected=rangeView.select(jobs,0,0).jobs;
 assert.equal(model(selected).count,0);assert.match(exporter.controls(selected),/disabled/);assert.throws(()=>exporter.svg(selected,shift));
 assert.match(render(selected),/暂无完整/);
});
test('range including interruption preserves selected boundaries but excludes interruption from means',()=>{
 const jobs=[{...job([10,10,10,10]),index:5},{...job([0,0,0,0]),index:6,interrupted:true},{...job([30,30,30,30]),index:7}];
 assert.equal(model(jobs).rows[0].personal,20);
 assert.match(exporter.svg(jobs,shift).svg,/本期第 5—7 场 · 已选 3 场 · 统计 2 场 · 1 场未计入/);
});


test('history combines all shifts and archive exclusions once, without using official career totals',()=>{
 const first={...job([10,10,10,10]),id:'a',shift:'s1',index:1,time:'2026-10-01T20:00:00Z'};
 const last={...job([90,0,0,10]),id:'b',shift:'s2',index:1,time:'2026-10-03T00:00:00Z'};
 const interrupted={...job([0,0,0,0]),id:'c',time:'2026-10-04T00:00:00Z',interrupted:true,supported:false};
 const data={jobs:[last,first],chartJobs:[last,first,interrupted],excluded:[{id:'c',time:interrupted.time},{id:'d',time:'2026-09-30T00:00:00Z'}],record:{enemies:[{count:99999}]}};
 const before=JSON.stringify(data),history=ctx.window.SalmonRadar.historyJobs(data),m=model(history,{method:'share'});
 assert.deepEqual(Array.from(history,j=>j.id),['d','a','b','c']);
 assert.equal(m.count,2);assert.equal(m.excluded,2);assert.equal(m.rows[0].personal,50);
 assert.ok(Math.abs(m.rows[0].index-285.714285714)<1e-8);assert.equal(JSON.stringify(data),before);
 assert.equal(ctx.window.SalmonRadar.historySummary(history),'已保存 4 场 · 有效 2 场 · 2 场未计入');
 assert.match(ctx.window.SalmonRadar.historyRange(history),/2026-09-30 — 2026-10-04/);
});

test('historical export uses archive dates and local scope, not shift numbering',()=>{
 const jobs=[{...job([10,10,10,10]),id:'a',index:9,time:'2026-10-01T20:00:00Z'}, {id:'b',supported:false,time:'2026-10-04T00:00:00Z'}];
 const out=exporter.svg(jobs,null,'Player <&>',{history:true});
 for(const text of ['历史五维图','本地记录 · 2026-10-02 — 2026-10-04','已保存 2 场 · 有效 1 场 · 1 场未计入','非官方完整生涯','全队 25% · 100% 基准','Player &lt;&amp;&gt;'])assert.ok(out.svg.includes(text),text);
 assert.doesNotMatch(out.svg,/本期|排班：|NaN|Infinity/);
 assert.match(render(jobs,{history:true}),/career-radar-survival-tip/);
 assert.doesNotMatch(render(jobs,{history:true}),/本期第/);
 assert.match(exporter.controls(jobs,{id:'career-radar'}),/id="career-radar-export-status"/);
});

test('empty or excluded-only local archive remains an explicit no-data state',()=>{
 assert.equal(ctx.window.SalmonRadar.historyJobs().length,0);
 const jobs=ctx.window.SalmonRadar.historyJobs({excluded:[{id:'x',time:'2026-10-05T00:00:00Z'}]});
 assert.match(ctx.window.SalmonRadar.historySummary(jobs),/已保存 1 场 · 有效 0 场 · 1 场未计入/);
 assert.match(exporter.controls(jobs,{id:'career-radar'}),/disabled/);
 assert.doesNotMatch(render(jobs,{history:true}),/<svg/);
 assert.throws(()=>exporter.svg(jobs,null,'',{history:true}));
 assert.match(ctx.window.SalmonRadar.historyRange([{time:'invalid'}]),/日期未提供/);
});

test('the multi-job performance index gives ties 100% and a clean sweep 200%',()=>{
 const jobs=[job([0,0,0,0]),job([100,0,100,10])];
 const lead=model(jobs);
 assert.equal(lead.method,'lead');
 assert.equal(lead.reference,100);
 assert.equal(lead.max,200);
 assert.deepEqual(Array.from(ctx.window.SalmonRadar.rings(lead)),[50,100,150,200]);
 assert.ok(lead.rows.every(d=>d.personal===50 && d.baseline===26.25 && !d.capped));
 for(const row of lead.rows.slice(0,4))assert.equal(row.index,4/6*200);
 assert.equal(lead.rows[4].index,2/6*200);
 const zeros=model([job([0,0,0,0]),job([0,0,0,0])]);
 assert.ok(zeros.rows.every(d=>d.index===100));
 const even=model([job([1,0,0,0]),job([0,5,5,5])]);
 assert.ok(even.rows.every(d=>d.index===100));
 assert.ok(model(jobs,{method:'share'}).rows.every((d,i)=>d.personal===lead.rows[i].personal&&d.baseline===lead.rows[i].baseline));
 const reversed=job([0,1,2,3]);reversed.players.reverse();
 assert.deepEqual(Array.from(model([reversed,reversed]).rows,d=>d.index),[0,0,0,0,200]);
});

test('multi-job methods and their exports keep the same grid, expanding only for large shares',()=>{
 const grid=svg=>svg.match(/<polygon [^>]*class="radar-(?:grid|baseline)"\/>/g);
 for(const [values,outer] of [[[4,3,3,2],200],[[7,2,2,1],250],[[10,0,0,0],400]]){
   const jobs=[job(values),job(values)];
   const index=model(jobs),share=model(jobs,{method:'share'});
   assert.equal(index.max,outer);
   assert.equal(share.max,outer);
   assert.equal(index.rows[0].index,200);
   assert.ok(share.rows.every(row=>row.index<=outer));
   const expected=grid(render(jobs));
   assert.equal(expected.length,outer/50+1);
   assert.deepEqual(grid(render(jobs,{method:'share'})),expected);
   for(const method of ['lead','share'])assert.deepEqual(grid(exporter.svg(jobs,shift,'',{method}).svg),expected);
 }
 const j=job([4,3,3,2]);
 j.players[0].deaths=90;
 assert.equal(model([j,j]).max,200);
 assert.equal(model([j,j],{method:'share'}).max,200);
 assert.equal(model([j,{...j,interrupted:true}]).max,150);
});

test('single or only remaining valid job keeps the original radar even after a multi-job selection',()=>{
 const a=job([1,20,20,20]),b=job([0,0,0,0]);b.players[2].kills=null;
 const selected=[a,b,{...a,interrupted:true}];
 assert.equal(model(selected,{method:'lead'}).method,'share');
 assert.equal(model(selected).excluded,2);
 assert.doesNotMatch(render(selected),/data-radar-method|同场表现指数/);
 assert.match(render(selected),/200%（封顶）/);
 assert.match(exporter.svg(selected,shift,'',{method:'lead'}).svg,/200%（封顶）/);
 const compact=render([a],{single:true,compact:true});
 assert.doesNotMatch(compact,/data-radar-method/);
 assert.match(compact,/<details class="radar-values">[\s\S]*<\/details><\/div><\/div>$/);
});

test('both radar methods export exactly their visible chart, reference and explanation',()=>{
 const jobs=[job([0,0,0,0]),job([1,20,20,20])];
 for(const method of ['lead','share'])for(const history of [false,true]){
   const options={method,history};
   const html=render(jobs,options);
   const svg=exporter.svg(jobs,shift,'',options).svg;
   assert.ok(html.includes('data-radar-method="'+method+'" aria-pressed="true"'));
   assert.ok(svg.includes(html.match(/<svg\b[\s\S]*?<\/svg>/)[0].replace('<svg ','<svg x="150" y="150" width="600" height="492" ')));
   assert.doesNotMatch(svg,/data-radar-method|NaN|Infinity/);
   for(const text of [html,svg]){
     if(method==='lead'){
       assert.match(text,/同场表现指数/);assert.match(text,/100% 持平/);assert.match(text,/平手得半分/);
       assert.match(text,/总得分 ÷ 比较次数 × 200%/);
       assert.match(text,/>150%<\/text>/);assert.match(text,/>200%<\/text>/);
       assert.doesNotMatch(text,/50% 持平|同场领先率|封顶|100% 基准/);
     }else{
       assert.match(text,/全队 25% · 100% 基准/);assert.match(text,/200%（封顶）/);
       assert.doesNotMatch(text,/100% 持平|平手得半分/);
     }
   }
 }
});
