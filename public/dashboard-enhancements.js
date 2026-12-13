(() => {
  'use strict';
  const labels = {
    welcome:'Welcome', progress:'Weekly progress', time:'Active time', distance:'Distance',
    'heart-rate':'Workout heart rate', compliance:'Plan compliance', activity:'Weekly activity',
    mix:'Training mix', plan:'Training plan', recent:'Recent workouts', wearables:'Wearables',
    steps:'Steps', sleep:'Sleep', vo2max:'VO₂ max', load:'Training load',
  };
  const moduleIds = Object.keys(labels);
  const providerNames = {garmin:'Garmin', coros:'COROS', apple_health:'Apple Health', suunto:'Suunto', zepp:'Zepp', fitbit:'Fitbit'};
  let settings = {theme:'system',order:[...moduleIds],hidden:[],priority:Object.keys(providerNames),
    range:7,vo2Sport:'running',restingHr:null,maxHr:null};
  let version = 0, ready = false, editing = false, demo = false, blocked = false;
  let saveTimer, saveChain = Promise.resolve(), insightController, lastInsights;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const fmt = value => new Intl.NumberFormat().format(Math.round(value));
  const duration = value => Math.floor(value/60)+'h '+Math.round(value%60)+'m';
  const dayLabel = value => new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric'});
  const root = document.getElementById('view-dashboard');
  const grid = document.createElement('div');
  grid.id = 'dashboard-modules';
  const existing = [...root.querySelectorAll(':scope > .grid-12 > div')];
  existing.forEach((card,index) => {
    const id = moduleIds[index];
    card.classList.add('dashboard-module');
    card.dataset.module = id;
    card.prepend(moduleControls(id));
    grid.append(card);
  });
  root.replaceChildren();
  const toolbar = document.createElement('div');
  toolbar.className = 'health-toolbar';
  toolbar.innerHTML = '<h2>Your overview</h2><div class="health-actions"><select aria-label="Health data source" id="health-data-mode"><option value="synced">Synced health data</option><option value="example">Preview example health data</option></select><select aria-label="Health chart range" id="health-range"><option value="7">7 days</option><option value="30">30 days</option></select><button class="btn-outline" id="customize-dashboard">Customize</button></div>';
  root.append(toolbar,grid);
  for (const id of ['steps','sleep','vo2max','load']) {
    const card = document.createElement('div');
    card.className = 'dashboard-module card '+(id === 'load' ? 'col-8' : 'col-4');
    card.dataset.module = id;
    card.append(moduleControls(id));
    const content = document.createElement('div');
    content.id = 'health-'+id;
    content.innerHTML = '<div class="card-title">'+labels[id]+'</div><div class="health-empty"><span class="health-caption">Loading synced data…</span></div>';
    card.append(content);
    grid.append(card);
  }
  const sidebarControls = document.createElement('div');
  sidebarControls.className = 'sidebar-controls';
  sidebarControls.innerHTML = '<label class="theme-control">Appearance<select id="appearance" aria-label="Appearance"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label><button class="btn-soft" id="sidebar-customize">Customize dashboard</button><div id="preference-status" role="status" aria-live="polite">Loading preferences…</div>';
  document.querySelector('.sidebar').append(sidebarControls);
  const status = document.getElementById('preference-status');
  const modalOverlay = document.createElement('div');
  modalOverlay.className='overlay';
  modalOverlay.id='customize-overlay';
  modalOverlay.innerHTML = '<div class="modal narrow" id="health-customize" role="dialog" aria-modal="true" aria-labelledby="customize-heading"><button class="modal-close" aria-label="Close dashboard settings">×</button><h2 id="customize-heading">Make it yours</h2><p class="health-caption" style="margin-bottom:18px">Drag modules or use their arrow buttons to reorder. Choose which ones appear.</p><div class="module-picker"></div><div class="settings-form"><label>Primary health source<select id="health-primary"></select></label><label>Resting heart rate (bpm)<input id="health-rest-hr" inputmode="numeric" type="number" min="25" max="120" placeholder="Optional"></label><label>Maximum heart rate (bpm)<input id="health-max-hr" inputmode="numeric" type="number" min="100" max="240" placeholder="Optional"></label><p class="health-caption">HR settings enable an estimated load for activities missing RPE. Use your measured values.</p><button class="btn-primary" id="apply-health-settings">Save settings</button><button class="btn-outline" id="reset-layout">Reset layout</button></div></div>';
  document.body.append(modalOverlay);
  const picker = modalOverlay.querySelector('.module-picker');
  picker.innerHTML = moduleIds.map(id => '<label><input type="checkbox" data-toggle-module="'+id+'" checked>'+labels[id]+'</label>').join('');
  document.getElementById('health-primary').innerHTML = Object.entries(providerNames).map(([id,name]) => '<option value="'+id+'">'+name+'</option>').join('');
  let modalReturnFocus;
  function openCustomize() {
    modalReturnFocus = document.activeElement;
    editing=true;
    grid.classList.add('editing');
    document.querySelectorAll('[data-toggle-module]').forEach(input => input.checked = !settings.hidden.includes(input.dataset.toggleModule));
    document.getElementById('health-primary').value = settings.priority[0];
    document.getElementById('health-rest-hr').value = settings.restingHr ?? '';
    document.getElementById('health-max-hr').value = settings.maxHr ?? '';
    modalOverlay.classList.add('open');
    modalOverlay.querySelector('button').focus();
  }
  function closeCustomize() {
    modalOverlay.classList.remove('open');
    modalReturnFocus?.focus();
  }
  modalOverlay.addEventListener('click',event => { if(event.target === modalOverlay) closeCustomize(); });
  modalOverlay.querySelector('.modal-close').addEventListener('click',closeCustomize);
  modalOverlay.addEventListener('keydown', event => {
    if(event.key === 'Escape') closeCustomize();
    if(event.key !== 'Tab') return;
    const focusable=[...modalOverlay.querySelectorAll('button,input,select')];
    const first=focusable[0],last=focusable.at(-1);
    if(event.shiftKey && document.activeElement === first){event.preventDefault();last.focus();}
    if(!event.shiftKey && document.activeElement === last){event.preventDefault();first.focus();}
  });
  document.getElementById('customize-dashboard').onclick = () => {
    if(editing) { editing=false;grid.classList.remove('editing');document.getElementById('customize-dashboard').textContent='Customize'; }
    else { document.getElementById('customize-dashboard').textContent='Done arranging';openCustomize(); }
  };
  document.getElementById('sidebar-customize').onclick = openCustomize;
  picker.addEventListener('change',event => {
    const id=event.target.dataset.toggleModule;
    if(!id) return;
    settings.hidden = event.target.checked ? settings.hidden.filter(value=>value!==id) : [...new Set([...settings.hidden,id])];
    applyLayout();queueSave();
  });
  function moduleControls(id) {
    const bar=document.createElement('div');
    bar.className='module-actions';
    bar.innerHTML='<span class="module-handle" draggable="true" tabindex="0" aria-label="Drag '+labels[id]+'">⠿ '+labels[id]+'</span><div><button type="button" data-move="-1" aria-label="Move '+labels[id]+' earlier">←</button> <button type="button" data-move="1" aria-label="Move '+labels[id]+' later">→</button> <button type="button" data-hide aria-label="Hide '+labels[id]+'">Hide</button></div>';
    return bar;
  }
  function animateLayout(update) {
    const positions=new Map([...grid.children].map(card=>[card,card.getBoundingClientRect()]));
    update();
    if(reduceMotion.matches) return;
    [...grid.children].filter(card=>!card.hidden).forEach(card=>{
      const before=positions.get(card),after=card.getBoundingClientRect();
      if(!before.width) return;
      if(before.x!==after.x || before.y!==after.y) card.animate([
        {transform:'translate('+(before.x-after.x)+'px,'+(before.y-after.y)+'px)'},{transform:'translate(0,0)'},
      ],{duration:280,easing:'cubic-bezier(.22,1,.36,1)'});
    });
  }
  function applyLayout() {
    animateLayout(()=>{
      settings.order.forEach(id=>{
        const card=grid.querySelector('[data-module="'+id+'"]');
        card.hidden=settings.hidden.includes(id);
        grid.append(card);
      });
    });
    [...grid.children].forEach((card,index)=>{
      card.querySelector('[data-move="-1"]').disabled=index===0;
      card.querySelector('[data-move="1"]').disabled=index===settings.order.length-1;
    });
  }
  grid.addEventListener('click',event=>{
    const button=event.target.closest('[data-move],[data-hide]');
    if(!button) return;
    const card=button.closest('[data-module]'),id=card.dataset.module;
    if(button.hasAttribute('data-hide')) settings.hidden=[...new Set([...settings.hidden,id])];
    else {
      const index=settings.order.indexOf(id),next=index+Number(button.dataset.move);
      if(next<0 || next>=settings.order.length) return;
      [settings.order[index],settings.order[next]]=[settings.order[next],settings.order[index]];
    }
    applyLayout();queueSave();
  });
  let draggedId=null;
  grid.addEventListener('dragstart',event=>{
    if(!editing || !event.target.closest('.module-handle')){event.preventDefault();return;}
    draggedId=event.target.closest('[data-module]').dataset.module;
    event.dataTransfer.setData('text/plain',draggedId);
    event.dataTransfer.effectAllowed='move';
  });
  grid.addEventListener('dragover',event=>{
    const target=event.target.closest('[data-module]');
    if(!draggedId || !target) return;
    event.preventDefault();
    grid.querySelectorAll('.drag-target').forEach(card=>card.classList.remove('drag-target'));
    target.classList.add('drag-target');
  });
  grid.addEventListener('drop',event=>{
    event.preventDefault();
    const target=event.target.closest('[data-module]');
    if(!target || !draggedId) return;
    const targetId=target.dataset.module;
    if(targetId!==draggedId) {
      settings.order=settings.order.filter(id=>id!==draggedId);
      settings.order.splice(settings.order.indexOf(targetId),0,draggedId);
      applyLayout();queueSave();
    }
    draggedId=null;
    grid.querySelectorAll('.drag-target').forEach(card=>card.classList.remove('drag-target'));
  });
  grid.addEventListener('dragend',()=>{draggedId=null;grid.querySelectorAll('.drag-target').forEach(card=>card.classList.remove('drag-target'));});
  function applyTheme() {
    const theme=settings.theme==='system'?(systemDark.matches?'dark':'light'):settings.theme;
    document.documentElement.dataset.theme=theme;
    document.getElementById('appearance').value=settings.theme;
  }
  systemDark.addEventListener('change',()=>{if(settings.theme==='system')applyTheme();});
  document.getElementById('appearance').onchange=event=>{settings.theme=event.target.value;applyTheme();queueSave();};
  document.getElementById('health-range').onchange=event=>{settings.range=Number(event.target.value);queueSave();loadInsights();};
  document.getElementById('health-data-mode').onchange=event=>{demo=event.target.value==='example';loadInsights();};
  document.getElementById('reset-layout').onclick=()=>{
    settings.order=[...moduleIds];settings.hidden=[];applyLayout();
    picker.querySelectorAll('input').forEach(input=>input.checked=true);
    queueSave();
  };
  document.getElementById('apply-health-settings').onclick=()=>{
    const rest=document.getElementById('health-rest-hr'),max=document.getElementById('health-max-hr');
    if(!rest.reportValidity() || !max.reportValidity()) return;
    const restingHr=rest.value===''?null:Number(rest.value),maxHr=max.value===''?null:Number(max.value);
    if(restingHr!==null && maxHr!==null && maxHr<=restingHr){max.setCustomValidity('Maximum HR must exceed resting HR.');max.reportValidity();max.setCustomValidity('');return;}
    settings.restingHr=restingHr;settings.maxHr=maxHr;
    const first=document.getElementById('health-primary').value;
    settings.priority=[first,...settings.priority.filter(id=>id!==first)];
    queueSave();closeCustomize();
  };
  function queueSave() {
    if(!ready || blocked) return;
    status.textContent='Saving…';
    clearTimeout(saveTimer);
    saveTimer=setTimeout(()=>{
      const snapshot=structuredClone(settings);
      saveChain=saveChain.then(async()=>{
        const response=await fetch('/api/dashboard-preferences',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({settings:snapshot,version})});
        const data=await response.json();
        if(!response.ok) {
          if(response.status===409) blocked=true;
          throw Error(data.error || 'Settings could not be saved.');
        }
        version=data.version;status.textContent='Saved to your account';
        loadInsights();
      }).catch(error=>{status.textContent=error.message;});
    },250);
  }
  function chart(values,kind,unit) {
    if(!values.length) return '';
    const width=360,height=116,bottom=94,pad=12;
    const max=Math.max(1,...values.map(item=>item.value));
    const min=kind==='line'?Math.max(0,Math.min(...values.map(item=>item.value))*.9):0;
    const points=values.map((item,index)=>({...item,x:pad+(values.length === 1 ? 0.5 : index / (values.length - 1))*(width-pad*2),
      y:bottom-(item.value-min)/(max-min||1)*76}));
    let content='';
    if(kind==='bars') content=points.map((point,index)=>'<rect class="chart-bar" style="animation-delay:'+Math.min(index*20,300)+'ms" x="'+(point.x- Math.min(10,120/points.length))+'" y="'+point.y+'" width="'+Math.min(20,240/points.length)+'" height="'+Math.max(1,bottom-point.y)+'" rx="5"><title>'+escape(point.label+': '+Number(point.value.toFixed(1))+' '+unit)+'</title></rect>').join('');
    else {
      let path='M '+points[0].x+' '+points[0].y;
      for(let i=1;i<points.length;i++){const mid=(points[i-1].x+points[i].x)/2;path+=' C '+mid+' '+points[i-1].y+', '+mid+' '+points[i].y+', '+points[i].x+' '+points[i].y;}
      content='<path class="chart-line" d="'+path+'"/>'+points.map(point=>'<circle class="chart-point" tabindex="0" cx="'+point.x+'" cy="'+point.y+'" r="3" data-value="'+escape(point.label+': '+Number(point.value.toFixed(1))+' '+unit)+'"><title>'+escape(point.label+': '+Number(point.value.toFixed(1))+' '+unit)+'</title></circle>').join('');
    }
    content+='<text x="12" y="114">'+escape(points[0].label)+'</text><text x="348" y="114" text-anchor="end">'+escape(points.at(-1).label)+'</text>';
    return '<div class="health-chart"><svg role="img" aria-label="'+escape(unit+' trend')+'" viewBox="0 0 360 120">'+content+'</svg></div>';
  }
  grid.addEventListener('focusin',chartTooltip);
  grid.addEventListener('pointerover',chartTooltip);
  function chartTooltip(event) {
    const point=event.target.closest('[data-value]');
    if(point) point.closest('.dashboard-module').querySelector('.chart-tip').textContent=point.dataset.value;
  }
  function heading(id,suffix='') {
    return '<div class="card-header"><div class="card-title">'+labels[id]+'</div><span class="health-badge">'+(demo?'Example data':suffix||'Synced data')+'</span></div>';
  }
  function empty(id,title,detail) {
    document.getElementById('health-'+id).innerHTML=heading(id)+'<div class="health-empty"><strong>'+escape(title)+'</strong><p class="health-caption">'+escape(detail)+'</p></div>';
  }
  function renderInsights(data) {
    lastInsights=data;
    const latest=data.days.filter(day=>day.steps!==null).at(-1);
    if(latest) {
      const values=data.days.filter(day=>day.steps!==null).map(day=>({value:day.steps,label:dayLabel(day.date)}));
      document.getElementById('health-steps').innerHTML=heading('steps')+'<div class="health-value">'+fmt(latest.steps)+' <small>steps</small></div><div class="health-caption">'+dayLabel(latest.date)+(latest.estimated?' · estimated':' · recorded intervals')+'</div>'+chart(values,'bars','steps')+
        '<div class="chart-tip">Latest available day in this range</div><p class="health-sources">'+escape(latest.sources.map(source=>providerNames[source]||source).join(' + '))+' · '+(latest.method==='daily-source'?'One daily source selected; intraday overlap unavailable':Number(latest.coverageHours.toFixed(1))+'h of reported intervals; gaps excluded')+'</p><details class="load-method"><summary>How steps are combined</summary>One source wins each overlap using your health source priority. Disjoint intervals are added. Partial intervals are prorated and labelled estimated. Daily totals are selected from one source only when interval data is absent. Device measurement errors and unreported gaps can affect totals.</details>';
    } else empty('steps','No step data yet','Steps appear when a connected provider supplies timestamped intervals or daily totals.');
    if(data.sleep.length) {
      const latestSleep=data.sleep.at(-1),minutes=data.sleep.filter(row=>new Date(row.ended_at).toDateString()===new Date(latestSleep.ended_at).toDateString()).reduce((sum,row)=>sum+row.value,0);
      const byDay=new Map();
      data.sleep.forEach(row=>{const date=new Date(row.ended_at).toLocaleDateString();byDay.set(date,(byDay.get(date)||0)+row.value);});
      document.getElementById('health-sleep').innerHTML=heading('sleep')+'<div class="health-value">'+duration(minutes)+'</div><div class="health-caption">Sleep ending '+dayLabel(latestSleep.ended_at)+'</div>'+
        chart([...byDay].map(([label,value])=>({label,value:value/60})),'bars','hours')+'<div class="chart-tip">Time asleep · overnight sessions and naps</div><p class="health-sources">'+escape(providerNames[latestSleep.provider]||latestSleep.provider)+' · overlapping sessions use one preferred source</p>';
    } else empty('sleep','No sleep data yet','Provider-reported time asleep appears here when available. Overlapping wearable sessions are counted once.');
    const vo2=data.vo2max.filter(row=>row.sport===settings.vo2Sport);
    const sportSelect='<label class="health-caption">Activity <select aria-label="VO2 max activity" id="vo2-sport"><option value="running">Running</option><option value="cycling">Cycling</option><option value="general">General</option></select></label>';
    if(vo2.length) {
      const last=vo2.at(-1);
      document.getElementById('health-vo2max').innerHTML=heading('vo2max','Device estimate')+sportSelect+'<div class="health-value">'+last.value.toFixed(1)+' <small>ml/kg/min</small></div><div class="health-caption">'+dayLabel(last.started_at)+'</div>'+
        chart(vo2.map(row=>({label:dayLabel(row.started_at),value:row.value})),'line','ml/kg/min')+'<div class="chart-tip">Hover or focus a point for its value</div><p class="health-sources">'+escape(providerNames[last.provider]||last.provider)+' · device estimates kept separate by sport</p>';
    } else {
      empty('vo2max','No VO₂ max estimate yet','A compatible provider must supply a VO₂ max estimate for the selected activity.');
      document.getElementById('health-vo2max').insertAdjacentHTML('beforeend',sportSelect);
    }
    const vo2Select=document.getElementById('vo2-sport');
    vo2Select.value=settings.vo2Sport;
    vo2Select.onchange=event=>{settings.vo2Sport=event.target.value;queueSave();renderInsights(lastInsights);};
    const scored=data.load.filter(row=>Number.isFinite(row.value)),end=data.to;
    const weekly=scored.filter(row=>Date.parse(row.started_at)>=new Date(data.days.at(-Math.min(7,data.days.length)).date).getTime()).reduce((sum,row)=>sum+row.value,0);
    const total=scored.reduce((sum,row)=>sum+row.value,0);
    if(scored.length) {
      const byDay=new Map(data.days.map(day=>[new Date(day.date).toLocaleDateString(),0]));
      scored.forEach(row=>{const day=new Date(row.started_at).toLocaleDateString();if(byDay.has(day))byDay.set(day,byDay.get(day)+row.value);});
      document.getElementById('health-load').innerHTML=heading('load','pacelab v1')+'<div class="health-value">'+fmt(weekly)+' <small>AU · last 7 days</small></div><div class="health-caption">'+fmt(total)+' AU in '+settings.range+' days · '+scored.length+' of '+data.load.length+' workouts scored · '+scored.filter(row=>row.estimated).length+' estimated</div>'+
        chart([...byDay].map(([label,value])=>({label,value})),'bars','AU')+'<div class="chart-tip">Recorded daily load · rest days and unreported days display zero</div>'+
        '<details class="load-method"><summary>How load is calculated</summary>Duration in minutes × session RPE (0–10), once per canonical workout. Missing RPE can use duration × [1 + 9 × heart-rate reserve] when your resting and maximum HR are set. HR reserve = (average HR − resting HR) ÷ (maximum HR − resting HR). This pacelab estimate is labelled separately. Missing duration or intensity remains unscored. These totals describe recorded training and do not predict injury or prescribe recovery.</details>';
    } else empty('load','No scored workouts yet','Synced canonical workouts need duration and RPE, or average HR plus your resting and maximum heart rates. Set HR values in Customize.');
    const articles=[...grid.querySelectorAll('#health-steps,#health-sleep,#health-vo2max,#health-load')];
    if(!reduceMotion.matches) articles.forEach(article=>article.animate([{opacity:.4,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:240,easing:'ease-out'}));
  }
  async function loadInsights() {
    insightController?.abort();
    insightController=new AbortController();
    const today=new Date();today.setHours(0,0,0,0);
    const bounds=Array.from({length:settings.range+1},(_,index)=>{const date=new Date(today);date.setDate(date.getDate()-settings.range+1+index);return date.getTime();});
    const query=new URLSearchParams({start:String(bounds[0]),end:String(bounds.at(-1)),days:bounds.join(','),demo:demo?'1':'0'});
    try {
      const response=await fetch('/api/insights?'+query,{signal:insightController.signal});
      const data=await response.json();
      if(!response.ok) throw Error(data.error||'Could not load health data');
      renderInsights(data);
    } catch(error) {
      if(error.name==='AbortError') return;
      ['steps','sleep','vo2max','load'].forEach(id=>{
        empty(id,'Health data unavailable','Please retry when the connection is restored.');
        const retry=document.createElement('button');retry.className='btn-outline';retry.textContent='Retry';retry.onclick=loadInsights;
        document.getElementById('health-'+id).append(retry);
      });
    }
  }
  // Preserve existing prototype navigation and add small directional page transitions.
  document.querySelectorAll('.nav-btn').forEach(button=>button.addEventListener('click',()=>{
    const target=document.getElementById('view-'+button.dataset.view);
    if(target && !reduceMotion.matches) target.animate([{opacity:.25,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:260,easing:'cubic-bezier(.22,1,.36,1)'});
  }));
  async function initialize() {
    try {
      const response=await fetch('/api/dashboard-preferences');
      const data=await response.json();
      if(!response.ok) throw Error('Preferences unavailable. Reload to enable saving.');
      const saved=data.settings||{};
      settings={...settings,...saved};
      // Preserve new modules when older saved layouts predate an app update.
      settings.order=[...new Set([...settings.order.filter(id=>moduleIds.includes(id)),...moduleIds])];
      settings.hidden=settings.hidden.filter(id=>moduleIds.includes(id));
      version=data.version;ready=true;status.textContent=version?'Saved to your account':'Personalize your dashboard';
    } catch(error) { status.textContent=error.message; }
    applyTheme();applyLayout();
    document.getElementById('health-range').value=String(settings.range);
    loadInsights();
  }
  initialize();
})();
