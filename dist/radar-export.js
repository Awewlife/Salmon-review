'use strict';
window.SalmonRadarExport=(()=>{
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=n=>n.toLocaleString('zh-CN',{maximumFractionDigits:1});
  const date=value=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Hong_Kong',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value));
  const downloadUrls=new Map();
  function svg(jobs,shift,player='',options={}){
    // Render from an allowlist of labels. No raw search text, player key or ID
    // is copied into the picture, including its SVG titles and accessibility text.
    const label=options.anonymous?'':player;
    const result=options.search?searchSvg(jobs,label,options):sourceSvg(jobs,shift,label,options);
    if(window.SalmonI18n)result.svg=window.SalmonI18n.svg(result.svg,{rasterize:options.rasterize===true});
    return result;
  }
  function searchSvg(jobs,player,{search,method,anonymous}){
    const {key,name,scope}=search;
    const radar=window.SalmonRadar;
    const {me,peer}=key==null?{me:radar.model(jobs,{method})}:radar.playerModels(jobs,key,{method});
    if(!me.count)throw Error('暂无完整的四人结算数据，无法绘制五维图。');
    const plot=peer?window.SalmonRadarCompare.comparisonPlot(me,peer,'我与队友的同场五维图','绿色实线代表我，紫色虚线代表队友。')
      :radar.plot(me,{personal:true});
    const width=960,height=1090;
    const text=(x,y,value,attributes='')=>`<text x="${x}" y="${y}" ${attributes}>${esc(value)}</text>`;
    const legend=(x,label,color,dashed,named)=>`<line x1="${x}" x2="${x+32}" y1="654" y2="654" stroke="${color}" stroke-width="3" ${dashed?'stroke-dasharray="6 5"':''}/>`
      +text(x+44,660,label,(named?'translate="no" ':'')+(label.length>15?'textLength="230" lengthAdjust="spacingAndGlyphs"':''));
    const columns=peer?[350,530,720,900]:[420,660,900];
    const cells=(y,values)=>values.map((value,i)=>text(columns[i],y,value,'text-anchor="end"')).join('');
    const headers=peer?['个人场均','队友场均','我的指数','队友指数']:['个人场均','全队 25% 场均','图示指数'];
    const index=d=>fmt(d.index)+'%'+(d.capped?'（封顶）':'');
    const rows=me.rows.map((d,i)=>{
      const y=748+i*41,other=peer?.rows[i];
      return `<line x1="40" x2="920" y1="${y+14}" y2="${y+14}" stroke="#394044"/>`
        +text(52,y,d.label+' · '+d.unit)
        +cells(y,other?[fmt(d.personal),fmt(other.personal),index(d),index(other)]:[fmt(d.personal),fmt(d.baseline),index(d)]);
    }).join('');
    const notes=me.lead?radar.leadNotes.slice(0,3):['全队场均的四分之一为 100%。被救援越少，生存指数越高，最高 200%。'];
    const style=`text{font-family:"Microsoft YaHei","Noto Sans CJK SC","Segoe UI",sans-serif;fill:#eff3ed;font-size:16px}
      .muted,.radar-tick{fill:#a8b0b4;font-size:15px}.radar-grid{fill:none;stroke:#394044}.radar-reference{stroke:#7a8388}
      .radar-baseline{fill:none;stroke:#a8b0b4;stroke-width:2;stroke-dasharray:6 5}
      .radar-personal{fill:#d5ef68;fill-opacity:.15;stroke:#d5ef68;stroke-width:2.5}
      .radar-historical{fill:#b99aff;fill-opacity:.07;stroke:#b99aff;stroke-width:2;stroke-dasharray:6 5}
      .radar-node{fill:#d5ef68;stroke:#202528;stroke-width:1.5}.radar-history-node{fill:#202528;stroke:#b99aff;stroke-width:1.5}
      .radar-percent{fill:#d5ef68;font-size:13px}.radar-tick{font-size:11px;paint-order:stroke;stroke:#202528;stroke-width:3px}`;
    const named=!anonymous&&!!name;
    return {width,height,svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <style>${style}</style><rect width="100%" height="100%" fill="#202528"/>
      ${text(40,46,'SALMON REVIEW · '+(peer?'队友对比':'个人五维图'),'style="font-size:26px;font-weight:700"')}
      ${text(920,46,me.lead?radar.performanceIndex.label:'队内分担','text-anchor="end" style="fill:#d5ef68;font-size:19px"')}
      ${text(40,83,scope||'搜索战绩')}${text(920,83,radar.historyRange(jobs),'class="muted" text-anchor="end"')}
      ${text(40,115,`五维图采用 ${me.count} 场完整的四人结算。`,'class="muted"')}
      ${plot.replace('<svg ','<svg x="180" y="138" width="600" height="492" ')}
      ${legend(68,player||'我','#d5ef68',false,!!player)}
      ${peer?legend(376,named?name:'队友 A','#b99aff',true,named):''}
      ${legend(690,me.lead?radar.performanceIndex.parity:'100% 均分基准','#a8b0b4',!peer,false)}
      <rect x="40" y="682" width="880" height="36" fill="#292f33"/>
      ${text(52,707,'项目')}${cells(707,headers)}${rows}
      ${notes.map((note,i)=>text(40,966+i*36,note,'class="muted"')).join('')}
    </svg>`};
  }
  function sourceSvg(jobs,shift,player='',{single=false,history=false,comparison=false,table='index',period='history',method}={}){
    if(comparison)return window.SalmonRadarCompare.sourceSvg(jobs,player,{table,period,method});
    const m=window.SalmonRadar.model(jobs,{method,single});
    if(!m.count)throw new Error('暂无完整的四人结算数据，无法绘制五维图。');
    const width=900,height=1100;
    const plot=window.SalmonRadar.plot(m,{history});
    const style=`text{font-family:"Microsoft YaHei","Noto Sans CJK SC","Segoe UI",sans-serif;fill:#eff3ed;font-size:15px}.muted{fill:#a8b0b4}.radar-grid{fill:none;stroke:#394044;stroke-width:1}.radar-baseline{fill:none;stroke:#a8b0b4;stroke-width:2;stroke-dasharray:6 5}.radar-personal{fill:#d5ef68;fill-opacity:.15;stroke:#d5ef68;stroke-width:2.5}.radar-node{fill:#d5ef68;stroke:#202528;stroke-width:1.5}.radar-label{font-size:14px}.radar-percent{fill:#d5ef68;font-size:13px;font-weight:600}.radar-tick{fill:#a8b0b4;font-size:11px;paint-order:stroke;stroke:#202528;stroke-width:3px}`;
    const rowY=i=>754+i*40;
    const rows=m.rows.map((d,i)=>`<line x1="40" x2="860" y1="${rowY(i)+14}" y2="${rowY(i)+14}" stroke="#394044"/><text x="52" y="${rowY(i)}">${d.label} · ${d.unit}</text><text x="400" y="${rowY(i)}" text-anchor="end">${fmt(d.personal)}</text><text x="635" y="${rowY(i)}" text-anchor="end">${fmt(d.baseline)}</text><text x="848" y="${rowY(i)}" text-anchor="end" style="fill:#d5ef68">${fmt(d.index)}%${d.capped?'（封顶）':''}</text>`).join('');
    const notes=m.lead?window.SalmonRadar.leadNotes:[
      '基准 = 全队场均总量 ÷ 4；前四项 = 个人场均 ÷ 基准 × 100%，全队为零时显示 0%。',
      '生存指数 = 被救援基准 ÷ 个人被救援场均 × 100%，最高 200%；被救援越少，指数越高。',
      '个人为零且全队非零：200%；全队为零：100%。实际场均不受封顶影响。',
      history?'本地已保存战绩，非官方完整生涯；100% 为队内均分，不代表全体玩家平均或综合评分。':'击杀指巨大鲑鱼，搬蛋不含协助。生存不是存活率；图形面积不代表综合评分。来源：SplatNet 3。'
    ];
    const footer=notes.map((note,i)=>`<text x="40" y="${[988,1014,1040,1074][i]}" class="muted">${esc(note)}</text>`).join('');
    return {width,height,svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><style>${style}</style><rect width="100%" height="100%" fill="#202528"/><text x="40" y="42" style="font-size:25px;font-weight:700">SALMON REVIEW · ${history?'历史':single?'单场':'本期'}五维图</text><text x="40" y="76" style="font-size:18px">${history?(m.lead?'全部本地记录 · 同场表现指数':'全部本地记录 · 队内分担情况'):esc(shift.stage.name)}</text><text x="40" y="104" class="muted">${history?esc(window.SalmonRadar.historyRange(jobs)):`排班：${esc(date(shift.start))} — ${esc(date(shift.end))}（UTC+8）`}</text><text translate="no" x="40" y="132" class="muted" ${player.length>36?'textLength="820" lengthAdjust="spacingAndGlyphs"':''}>${esc(player)}</text>${plot.replace('<svg ', '<svg x="150" y="150" width="600" height="492" ')}<line x1="190" x2="222" y1="666" y2="666" stroke="#d5ef68" stroke-width="3"/><text x="232" y="672">${m.lead?window.SalmonRadar.performanceIndex.label:'个人图示指数'}</text><line x1="440" x2="472" y1="666" y2="666" stroke="#a8b0b4" stroke-width="2" stroke-dasharray="6 5"/><text x="482" y="672">${m.lead?window.SalmonRadar.performanceIndex.parity:'全队 25% · 100% 基准'}</text><rect x="40" y="695" width="820" height="34" fill="#292f33"/><text x="52" y="718" class="muted">项目</text><text x="400" y="718" text-anchor="end" class="muted">${single?'本场个人':'个人场均'}</text><text x="635" y="718" text-anchor="end" class="muted">${single?'本场全队 25%':'全队 25% 场均'}</text><text x="848" y="718" text-anchor="end" class="muted">${m.lead?window.SalmonRadar.performanceIndex.label:'图示指数'}</text>${rows}<text x="40" y="960" class="muted">${history?esc(window.SalmonRadar.historySummary(jobs,m.count)):`${esc(window.SalmonRadar.rangeLabel(jobs))} · 统计 ${m.count} 场 · ${m.excluded} 场未计入`}</text>${footer}</svg>`};
  }
  function controls(jobs,{id='radar',available=window.SalmonRadar.validJobs(jobs).length>0}={}){
    return `<div class="radar-export-toolbar"><details class="score-export-menu" id="${id}-export-menu" data-radar-export-menu><summary>导出图片</summary><div class="score-export-options"><label class="radar-privacy"><input type="checkbox" data-radar-anonymous checked>隐藏玩家信息</label><button class="button" data-export-radar="png" ${available?'':'disabled'}>导出 PNG（推荐）</button><button class="button" data-export-radar="svg" ${available?'':'disabled'}>导出 SVG</button><span class="inkling-png-note">鱿鱼语仅支持 PNG 导出。</span></div></details><div id="${id}-export-status" data-radar-export-status class="score-export-status" role="status" aria-live="polite"></div></div>`;
  }
  function bind(jobs,shift,player,options={}){
    const scope=options.search?'search':options.history?'history':'shift';
    let downloadUrl=downloadUrls.get(scope);
    if(downloadUrl){URL.revokeObjectURL(downloadUrl);downloadUrls.delete(scope);downloadUrl=null}
    const root=options.root??document;
    const status=root.querySelector('[data-radar-export-status]'),buttons=[...root.querySelectorAll('[data-export-radar]')];
    const privacy=root.querySelector('[data-radar-anonymous]');
    if(privacy)privacy.onchange=()=>{
      if(downloadUrl){URL.revokeObjectURL(downloadUrl);downloadUrls.delete(scope);downloadUrl=null}
      status.textContent='';
    };
    let busy=false;
    for(const button of buttons)button.onclick=async()=>{
      if(busy)return;busy=true;buttons.forEach(b=>b.disabled=true);status.textContent='正在生成五维图片…';
      const format=button.dataset.exportRadar;
      const anonymous=privacy?.checked!==false;
      if(privacy)privacy.disabled=true;
      try{
        await window.SalmonI18n?.prepareExport(format);
        const output=svg(jobs,shift,player,{...options,anonymous,rasterize:format==='png'});
        let blob=new Blob([output.svg],{type:'image/svg+xml;charset=utf-8'});
        if(format==='png'){
          await document.fonts?.ready;
          const picture=new Image();
          await new Promise((resolve,reject)=>{picture.onload=resolve;picture.onerror=()=>reject(new Error('render'));picture.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(output.svg)});
          const canvas=document.createElement('canvas');canvas.width=output.width*2;canvas.height=output.height*2;
          const context=canvas.getContext('2d');if(!context)throw new Error('canvas');
          context.drawImage(picture,0,0,canvas.width,canvas.height);
          blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('encode');
        }
        // A shift change or navigation must not download an obsolete chart.
        if(!status.isConnected)return;
        window.SalmonI18n?.assertExport(format);
        if(downloadUrl)URL.revokeObjectURL(downloadUrl);
        downloadUrl=URL.createObjectURL(blob);downloadUrls.set(scope,downloadUrl);
        const link=document.createElement('a');link.href=downloadUrl;link.download=options.search?`salmon-radar-${options.search.key?'team':'self'}.${format}`:options.comparison?`salmon-radar-recent-vs-${options.period==='previous'?'previous-100':'history'}-${options.table}.${format}`:options.history?`salmon-radar-history-${jobs.length}-matches.${format}`:`salmon-radar-${new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Hong_Kong',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(shift.start))}-matches-${jobs[0].index??1}-${jobs.at(-1).index??jobs.length}.${format}`;link.textContent=`下载刚生成的 ${format.toUpperCase()}`;
        status.replaceChildren(document.createTextNode(options.comparison?'已生成对比图片（含图例和对比表）。':'已生成五维图片（含图例和场均数据表）。'),link);link.click();
        root.querySelector('[data-radar-export-menu]').open=false;
      }catch{if(status.isConnected)status.textContent=window.SalmonI18n?.get()==='inkling'?'图片生成失败，请重试。':'图片生成失败，请重试或改用 SVG 格式。'}
      finally{busy=false;if(privacy)privacy.disabled=false;buttons.forEach(b=>b.disabled=false)}
    };
  }
  return {svg,controls,bind};
})();
