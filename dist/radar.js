'use strict';
window.SalmonRadar=(()=>{
  const dimensions=[{key:'eggs',label:'搬蛋',unit:'颗'},{key:'kills',label:'击杀',unit:'只'},{key:'power',label:'红蛋',unit:'颗'},{key:'rescues',label:'救援',unit:'次'},{key:'deaths',label:'被救援',unit:'次'}];
  const fmt=n=>n.toLocaleString('zh-CN',{maximumFractionDigits:1});
  const validJobs=jobs=>jobs.filter(j=>!j.interrupted&&j.supported!==false&&j.players?.filter(p=>p.me).length===1&&dimensions.every(d=>window.SalmonStats.teamTotal(j,d.key)!==null));
  const performanceIndex={
    label:'同场表现指数',parity:'100% 持平',max:200,
    formula:'指数 = 总得分 ÷ 比较次数 × 200%。100% 表示持平，200% 表示每次都领先。'
  };
  const leadNotes=[
    '每场与另外三人逐一比较，领先得 1 分，平手得半分，落后得 0 分。',
    performanceIndex.formula,
    '被救援越少，生存得分越高。击杀指巨大鲑鱼，搬蛋不含协助。',
    '四人数据相同也算持平。指数反映同场相对表现，受地图、武器和分工影响。'
  ];
  // Keep choices within each view for the current page, independent of a single-job selection.
  const methods=new Map();
  const selectedMethod=view=>methods.get(view)??'lead';
  const methodFor=(count,method)=>count>1&&method!=='share'?'lead':'share';
  function model(jobs,{method,single=false}={}){
    const sample=validJobs(jobs);
    return fromValidJobs(sample,jobs.length,methodFor(sample.length,single?'share':method));
  }
  function playerModels(jobs,key,{method}={}){
    // Both players and all five axes must use exactly the same four-person jobs.
    const isPeer=p=>!p.me&&p.key===key;
    const sample=validJobs(jobs).filter(j=>j.players.some(isPeer));
    const active=methodFor(sample.length,method);
    return {me:fromValidJobs(sample,jobs.length,active),peer:fromValidJobs(sample,jobs.length,active,isPeer)};
  }
  // A comparison picks one method for both samples, including a short preceding period.
  function fromValidJobs(sample,total,method,select=p=>p.me){
    const lead=method==='lead';
    const rows=dimensions.map(d=>{
      let personalTotal=0,teamTotal=0,points=0;
      const inverse=d.key==='deaths';
      for(const job of sample){
        const subject=job.players.find(select),value=subject[d.key];
        personalTotal+=value;
        for(const player of job.players){
          const other=player[d.key];
          teamTotal+=other;
          if(!lead||player===subject)continue;
          if(value===other)points+=0.5;
          else if(inverse?value<other:value>other)points++;
        }
      }
      const personal=sample.length?personalTotal/sample.length:0,baseline=sample.length?teamTotal/sample.length/4:0;
      const percent=teamTotal?personalTotal/teamTotal*400:0;
      if(lead){
        // A tie earns half a point, so parity is 100% on the 0–200% scale.
        const index=sample.length?points/(3*sample.length)*performanceIndex.max:0;
        return {...d,personal,baseline,percent,index,capped:false};
      }
      const index=inverse?(baseline===0?100:personal===0?200:baseline/personal*100):percent;
      return {...d,personal,baseline,percent,index:inverse?Math.min(200,index):index,capped:inverse&&baseline>0&&(personal===0||index>200)};
    });
    // Both methods use the same rings for a given sample. Only the four
    // direct team shares can exceed 200%. Deaths use the inverted survival
    // index, never the raw share of times rescued.
    const minOuter=lead||sample.length>1?performanceIndex.max:100;
    const peak=Math.max(minOuter,...rows.map(d=>d.key==='deaths'?d.index:d.percent));
    const max=Math.ceil(peak/50)*50;
    return {rows,count:sample.length,excluded:total-sample.length,method,lead,max,reference:100};
  }
  function rings(m,max=m.max){
    const step=m.reference/2;
    return Array.from({length:max/step},(_,i)=>(i+1)*step);
  }
  function figure(m,plot){
    const chart=`<div class="radar-plot">${plot}</div>`;
    if(m.count<2)return chart;
    return `<div class="radar-figure"><div class="radar-table-mode radar-method-switch" role="group" aria-label="五维图算法">
      <button type="button" class="button" data-radar-method="lead" aria-pressed="${m.lead}">${performanceIndex.label}</button>
      <button type="button" class="button" data-radar-method="share" aria-pressed="${!m.lead}">队内分担</button>
    </div>${chart}</div>`;
  }
  function bindMethod(root,view,update){
    for(const button of root.querySelectorAll('[data-radar-method]')){
      button.onclick=()=>{
        if(button.getAttribute('aria-pressed')==='true')return;
        methods.set(view,button.dataset.radarMethod);
        update();
        root.querySelector('[data-radar-method][aria-pressed="true"]')?.focus({preventScroll:true});
      };
    }
  }
  // Include excluded archive entries in coverage, but never turn them into zero scores.
  function historyJobs(data={}){
    const byId=new Map();
    for(const j of [...(data.excluded??[]).map(j=>({...j,supported:false})),...(data.jobs??[]),...(data.chartJobs??[])]){
      if(j?.id)byId.set(j.id,j);
    }
    return [...byId.values()].sort((a,b)=>String(a.time??'').localeCompare(String(b.time??''))||a.id.localeCompare(b.id));
  }
  function historyRange(jobs){
    const times=jobs.map(j=>Date.parse(j.time)).filter(Number.isFinite);
    if(!times.length)return '本地记录 · 日期未提供';
    const format=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Hong_Kong',year:'numeric',month:'2-digit',day:'2-digit'});
    let first=times[0],last=times[0];for(const time of times){first=Math.min(first,time);last=Math.max(last,time)}
    return `本地记录 · ${format.format(first)} — ${format.format(last)}（UTC+8）`;
  }
  function historySummary(jobs,count=validJobs(jobs).length){return `已保存 ${jobs.length} 场 · 有效 ${count} 场 · ${jobs.length-count} 场未计入`;}
  function rangeLabel(jobs){
    if(!jobs.length)return '未选择场次';
    const first=Number.isInteger(jobs[0].index)?jobs[0].index:1,last=Number.isInteger(jobs.at(-1).index)?jobs.at(-1).index:jobs.length;
    return jobs.length===1?`本期第 ${first} 场（单场）`:`本期第 ${first}—${last} 场 · 已选 ${jobs.length} 场`;
  }
  const normalHelp='<p>指数 =（全队被救援场均 ÷ 4）÷ 个人被救援场均 × 100%，最高 200%。</p><p>全队为 0：100%；否则个人为 0：200%。</p>';
  const shareRules='<p class="radar-note">100% 基准为全队场均总量 ÷ 4。前四项：个人场均 ÷ 基准；全队该项为 0 时显示 0%。击杀指巨大鲑鱼，搬蛋不含协助。</p><p class="radar-note">生存指数由被救援次数反向计算，次数越低越好：指数 = 基准 ÷ 个人场均，最高 200%；个人为 0 且全队非零时显示 200%，全队为 0 时显示 100%。图形面积不代表综合评分。</p>';
  function rules(lead){
    return lead?leadNotes.map(note=>`<p class="radar-note">${note}</p>`).join(''):shareRules;
  }
  const layout=compact=>compact
    ? {width:360,height:300,cx:180,cy:151,r:92,labelRadius:130}
    : {width:500,height:410,cx:250,cy:208,r:140,labelRadius:184};
  function plot(m,{compact=false,history=false,personal=false}={}){
    const {width,height,cx,cy,r,labelRadius}=layout(compact);
    const point=(i,value)=>{const a=-Math.PI/2+i*Math.PI*2/5;return [cx+Math.cos(a)*r*value/m.max,cy+Math.sin(a)*r*value/m.max]};
    const polygon=value=>m.rows.map((d,i)=>point(i,typeof value==='function'?value(d):value).join(',')).join(' ');
    const ticks=rings(m);
    const label=m.rows.map((d,i)=>{const a=-Math.PI/2+i*Math.PI*2/5,x=cx+Math.cos(a)*labelRadius,y=cy+Math.sin(a)*labelRadius;return `<text x="${x}" y="${y}" text-anchor="middle" class="radar-label">${d.key==='deaths'?'生存':d.label}<tspan x="${x}" dy="19" class="radar-percent">${fmt(d.index)}%</tspan></text>`}).join('');
    const title=m.lead?leadNotes[0]:'个人场均相对全队四分之一基准；生存由被救援次数反向计算';
    const labelTitle=personal?'个人五维图':history?'历史五维图':'本期五维图';
    return `<svg class="radar-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${labelTitle}：${m.rows.map(d=>(d.key==='deaths'?'生存':d.label)+' '+fmt(d.index)+'%').join('，')}"><title>${title}</title>`
      +ticks.map(v=>`<polygon points="${polygon(v)}" class="radar-grid"/>`).join('')
      +m.rows.map((d,i)=>`<line x1="${cx}" y1="${cy}" x2="${point(i,m.max)[0]}" y2="${point(i,m.max)[1]}" class="radar-grid"/>`).join('')
      +`<polygon points="${polygon(d=>d.index)}" class="radar-personal"/><polygon points="${polygon(m.reference)}" class="radar-baseline"/>`
      +ticks.map(v=>`<text x="${cx+6}" y="${cy-r*v/m.max-4}" class="radar-tick">${v}%</text>`).join('')
      +m.rows.map((d,i)=>`<circle cx="${point(i,d.index)[0]}" cy="${point(i,d.index)[1]}" r="4" class="radar-node"><title>${d.label}：个人场均 ${fmt(d.personal)} ${d.unit}，全队 25% 场均 ${fmt(d.baseline)} ${d.unit}</title></circle>`).join('')
      +label+'</svg>';
  }
  function render(jobs,{single=false,compact=false,interactive=true,history=false,method}={}){
    const m=model(jobs,{method,single});
    if(!m.count)return '<div class="radar-empty">暂无完整的四人结算数据，无法绘制五维图。</div>';
    const {width,height,cx,cy,labelRadius}=layout(compact);
    const helpX=cx+Math.cos(-Math.PI/2+4*Math.PI*2/5)*labelRadius+25,helpY=cy+Math.sin(-Math.PI/2+4*Math.PI*2/5)*labelRadius-11;
    const tipId=history?'career-radar-survival-tip':'radar-survival-tip';
    const help=interactive?`<div class="radar-help" style="left:${helpX/width*100}%;top:${helpY/height*100}%"><button type="button" class="radar-help-button" aria-label="生存指数计算说明" aria-describedby="${tipId}">?</button><div id="${tipId}" class="radar-help-tip" role="tooltip"><strong>被救援越少，生存指数越高</strong>${m.lead?'<p>每场与另外三人分别比较被救援次数。次数更少得 1 分，相同得半分。四人都没被救援时，这场生存指数为 100%。</p>':normalHelp}</div></div>`:'';
    const chart=plot(m,{compact,history})+help;
    const legend=`<div class="radar-legend"><span><i class="radar-key personal"></i>${m.lead?performanceIndex.label:'个人图示指数'}</span><span><i class="radar-key baseline"></i>${m.lead?performanceIndex.parity:'全队 25% · 100% 基准'}</span></div>`;
    return `<div class="radar-layout ${compact?'radar-compact':''}">${interactive?figure(m,chart):`<div class="radar-plot">${chart}</div>`}<div class="radar-data">${legend}`
      +`${compact?'<details class="radar-values"><summary>查看数值与计算说明</summary>':''}<div class="radar-table-scroll"><table><caption class="sr-only">${history?'历史五项场均与全队四分之一场均对比':'本期五项场均与全队四分之一场均对比'}</caption><thead><tr><th>项目</th><th>${single?'本场个人':'个人场均'}</th><th>${single?'本场全队 25%':'全队 25% 场均'}</th><th>${m.lead?performanceIndex.label:'图示指数'}</th></tr></thead><tbody>${m.rows.map(d=>`<tr><th scope="row">${m.lead&&d.key==='deaths'?'生存':d.label}<small>${m.lead&&d.key==='deaths'?'被救援':d.unit}</small></th><td>${fmt(d.personal)}</td><td>${fmt(d.baseline)}</td><td>${fmt(d.index)}%${d.capped?'（封顶）':''}</td></tr>`).join('')}</tbody></table></div>${history?'<details class="radar-method"><summary>计算说明</summary>':''}`
      +`<p class="radar-note">${history?'包含通过与失败场次；掉线、结算不完整和暂不支持的记录不计入。':`${rangeLabel(jobs)}；统计 ${m.count} 场有效结算${m.excluded?`；另有 ${m.excluded} 场未计入`:''}，包含通过与失败场次。`}</p>${rules(m.lead)}${history?'</details>':''}${compact?'</details>':''}</div></div>`;
  }
  return {model,playerModels,render,rangeLabel,historyJobs,historyRange,historySummary,validJobs,
    methodFor,fromValidJobs,performanceIndex,leadNotes,selectedMethod,rings,figure,bindMethod,plot,rules};
})();
