(() => {
  'use strict';
  const labels = {
    welcome:'Welcome', progress:'Weekly progress', time:'Active time', distance:'Distance',
    'heart-rate':'Workout heart rate', compliance:'Plan compliance', activity:'Weekly activity',
    mix:'Training mix', plan:'Training plan', recent:'Recent workouts', wearables:'Wearables',
    steps:'Steps', sleep:'Sleep', vo2max:'VO₂ max', load:'Training load',
  };
  const originalModuleIds = Object.keys(labels);
  delete labels.compliance;
  labels['workout-streak'] = 'Consistency';
  labels['goal-streak'] = 'Goal consistency';
  const moduleIds = Object.keys(labels).filter(id=>id!=='goal-streak');
  const defaultOrder = ['welcome','time','distance','heart-rate','workout-streak','activity','mix','steps','sleep','vo2max','load','progress','plan','recent','wearables'];
  const providerNames = {garmin:'Garmin', coros:'COROS', apple_health:'Apple Health', suunto:'Suunto', zepp:'Zepp', fitbit:'Fitbit'};
  let settings = {theme:'system',order:[...defaultOrder],layoutVersion:3,hidden:[],priority:Object.keys(providerNames),
    range:7,vo2Sport:'running',restingHr:null,maxHr:null};
  let version = 0, ready = false, editing = false, demo = true, blocked = false;
  let saveTimer, saveChain = Promise.resolve(), insightController, lastInsights, historyInsights;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const fmt = value => new Intl.NumberFormat().format(Math.round(value));
  const duration = value => Math.floor(value/60)+'h '+Math.round(value%60)+'m';
  const dayLabel = value => new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric',...(settings.athlete?.timezone?{timeZone:settings.athlete.timezone}:{})});
  document.getElementById('sync-status-text')?.closest('.sync-status')?.remove();
  const syncStatus = document.getElementById('sync-status-text');
  if (syncStatus) syncStatus.parentElement.hidden = true;
  document.querySelector('#global-topbar .btn-outline')?.remove();
  document.querySelector('#view-calendar h2')?.parentElement.querySelector('.card-sub')?.remove();
  const root = document.getElementById('view-dashboard');
  const grid = document.createElement('div');
  grid.id = 'dashboard-modules';
  const existing = [...root.querySelectorAll(':scope > .grid-12 > div')];
  existing.forEach((card,index) => {
    const id = originalModuleIds[index];
    if (id === 'compliance') {
      card.hidden = true;
      card.classList.add('legacy-compliance');
      document.body.append(card);
      return;
    }
    card.classList.add('dashboard-module');
    card.dataset.module = id;
    card.prepend(moduleControls(id));
    grid.append(card);
  });
  const greeting = grid.querySelector('.hero-title');
  grid.querySelector('.hero-sub')?.remove();
  const heroActions = grid.querySelector('.hero-actions');
  if (heroActions) heroActions.hidden = true;
  function updateGreeting() {
    const timezone = settings.athlete?.timezone;
    const hour = Number(new Intl.DateTimeFormat('en-US', { hour:'numeric', hourCycle:'h23', ...(timezone ? {timeZone:timezone} : {}) }).format(new Date()));
    const period = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
    greeting.textContent = 'Good ' + period + (settings.athlete?.displayName ? ', ' + settings.athlete.displayName : ', Ryan');
  }
  updateGreeting();
  setInterval(updateGreeting, 60000);
  root.replaceChildren();
  const toolbar = document.createElement('div');
  toolbar.className = 'health-toolbar';
  toolbar.innerHTML = '<h2>Your overview</h2><div class="health-actions"><select aria-label="Health data source" id="health-data-mode"><option value="synced">Synced health data</option><option value="example">Preview example health data</option></select><select aria-label="Health chart range" id="health-range"><option value="7">7 days</option><option value="30">30 days</option></select></div>';
  root.append(toolbar,grid);
  for (const id of ['steps','sleep','vo2max','load','workout-streak','goal-streak']) {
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
  sidebarControls.innerHTML = '<label class="theme-control">Appearance<select id="appearance" aria-label="Appearance"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label><button class="btn-soft" id="sidebar-customize" aria-pressed="false">Customize dashboard</button><div id="organizer-panel" hidden><div class="module-picker"></div><button class="btn-soft" id="reset-layout">Reset layout</button></div><div id="preference-status" role="status" aria-live="polite">Loading preferences…</div>';
  document.querySelector('.sidebar').append(sidebarControls);
  const status = document.getElementById('preference-status');
  const picker = sidebarControls.querySelector('.module-picker');
  picker.innerHTML = moduleIds.map(id => '<label><input type="checkbox" data-toggle-module="'+id+'" checked>'+labels[id]+'</label>').join('');
  function setOrganizerMode(active) {
    editing = active;
    grid.classList.toggle('editing', active);
    document.getElementById('organizer-panel').hidden = !active;
    const button = document.getElementById('sidebar-customize');
    button.textContent = active ? 'Done organizing' : 'Customize dashboard';
    button.setAttribute('aria-pressed', String(active));
    document.querySelectorAll('[data-toggle-module]').forEach(input => {
      input.checked = !settings.hidden.includes(input.dataset.toggleModule);
    });
    grid.querySelectorAll('.module-handle').forEach(handle => {
      handle.draggable = active;
      handle.tabIndex = active ? 0 : -1;
    });
  }
  document.getElementById('sidebar-customize').onclick = () => setOrganizerMode(!editing);
  picker.addEventListener('change',event => {
    const id=event.target.dataset.toggleModule;
    if(!id) return;
    settings.hidden = event.target.checked ? settings.hidden.filter(value=>value!==id) : [...new Set([...settings.hidden,id])];
    applyLayout();queueSave();
  });
  function moduleControls(id) {
    const bar=document.createElement('div');
    bar.className='module-actions';
    bar.innerHTML='<span class="module-handle" draggable="false" tabindex="-1" aria-label="Drag '+labels[id]+'">⠿ '+labels[id]+'</span><div><button type="button" data-move="-1" aria-label="Move '+labels[id]+' earlier">←</button> <button type="button" data-move="1" aria-label="Move '+labels[id]+' later">→</button> <button type="button" data-hide aria-label="Hide '+labels[id]+'">Hide</button></div>';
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
    if(!button || !editing) return;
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
    settings.order=[...defaultOrder];settings.hidden=[];applyLayout();
    picker.querySelectorAll('input').forEach(input=>input.checked=true);
    queueSave();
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
        const accountStatus = document.getElementById('account-save-status');
        if (accountStatus && accountStatus.textContent === 'Saving to your account…') accountStatus.textContent = 'Athlete settings saved';
        loadInsights();
      }).catch(error=>{status.textContent=error.message;
        const accountStatus = document.getElementById('account-save-status');
        if (accountStatus) accountStatus.textContent = error.message;
      });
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
    if(kind==='bars') content=points.map((point,index)=>'<rect class="chart-bar" tabindex="0" data-value="'+escape(point.label+': '+Number(point.value.toFixed(1))+' '+unit)+'" style="animation-delay:'+Math.min(index*20,300)+'ms" x="'+(point.x- Math.min(10,120/points.length))+'" y="'+point.y+'" width="'+Math.min(20,240/points.length)+'" height="'+Math.max(1,bottom-point.y)+'" rx="5"><title>'+escape(point.label+': '+Number(point.value.toFixed(1))+' '+unit)+'</title></rect>').join('');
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
    if (!point) return;
    const container = point.closest('.dashboard-module, .metric-detail-body');
    const readout = container?.querySelector('.chart-tip');
    if (readout) readout.textContent = point.dataset.value;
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
      document.getElementById('health-steps').innerHTML=heading('steps')+'<div class="health-value">'+fmt(latest.steps)+' <small>steps</small></div><div class="health-caption">'+dayLabel(latest.date)+(latest.estimated?' · estimated':' · recorded intervals')+'</div>'+window.pacelabVisuals.trend(values,'steps',{area:true,target:settings.athlete?.stepGoal||10000})+
        '<div class="chart-tip">Latest available day · goal '+fmt(settings.athlete?.stepGoal || 10000)+' steps</div><p class="health-sources">'+escape(latest.sources.map(source=>providerNames[source]||source).join(' + '))+' · '+(latest.method==='daily-source'?'One daily source selected; intraday overlap unavailable':Number(latest.coverageHours.toFixed(1))+'h of reported intervals; gaps excluded')+'</p><details class="load-method"><summary>How steps are combined</summary>One source wins each overlap using your health source priority. Disjoint intervals are added. Partial intervals are prorated and labelled estimated. Daily totals are selected from one source only when interval data is absent. Device measurement errors and unreported gaps can affect totals.</details>';
    } else empty('steps','No step data yet','Steps appear when a connected provider supplies timestamped intervals or daily totals.');
    if(data.sleep.length) {
      const latestSleep=data.sleep.at(-1),minutes=data.sleep.filter(row=>dateKey(row.ended_at)===dateKey(latestSleep.ended_at)).reduce((sum,row)=>sum+row.value,0);
      const byDay=new Map();
      data.sleep.forEach(row=>{const date=dateKey(row.ended_at);byDay.set(date,(byDay.get(date)||0)+row.value);});
      document.getElementById('health-sleep').innerHTML=heading('sleep')+'<div class="health-value">'+duration(minutes)+'</div><div class="health-caption">Sleep ending '+dayLabel(latestSleep.ended_at)+'</div>'+
        window.pacelabVisuals.trend([...byDay].map(([label,value])=>({label,value:value/60})),'hours',{dotsOnly:true,target:(settings.athlete?.sleepGoalMin||480)/60})+'<div class="chart-tip">Nightly goal '+duration(settings.athlete?.sleepGoalMin || 480)+'</div><p class="health-sources">'+escape(providerNames[latestSleep.provider]||latestSleep.provider)+' · overlapping sessions use one preferred source</p>';
    } else empty('sleep','No sleep data yet','Provider-reported time asleep appears here when available. Overlapping wearable sessions are counted once.');
    const vo2=data.vo2max.filter(row=>row.sport===settings.vo2Sport);
    const sportSelect='<label class="health-caption">Activity <select aria-label="VO2 max activity" id="vo2-sport"><option value="running">Running</option><option value="cycling">Cycling</option><option value="general">General</option></select></label>';
    if(vo2.length) {
      const last=vo2.at(-1);
      document.getElementById('health-vo2max').innerHTML=heading('vo2max','Device estimate')+sportSelect+'<div class="health-value">'+last.value.toFixed(1)+' <small>ml/kg/min</small></div><div class="health-caption">'+dayLabel(last.started_at)+'</div>'+
        window.pacelabVisuals.trend(vo2.map(row=>({label:dayLabel(row.started_at),value:row.value})),'ml/kg/min')+'<div class="chart-tip">Hover or focus a point for its value</div><p class="health-sources">'+escape(providerNames[last.provider]||last.provider)+' · device estimates kept separate by sport</p>';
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
      const byDay=new Map(data.days.map(day=>[dateKey(day.date),0]));
      scored.forEach(row=>{const day=dateKey(row.started_at);if(byDay.has(day))byDay.set(day,byDay.get(day)+row.value);});
      document.getElementById('health-load').innerHTML=heading('load','pacelab v1')+'<div class="health-value">'+fmt(weekly)+' <small>AU · last 7 days</small></div><div class="health-caption">'+fmt(total)+' AU in '+settings.range+' days · '+scored.length+' of '+data.load.length+' workouts scored · '+scored.filter(row=>row.estimated).length+' estimated</div>'+
        window.pacelabVisuals.load([...byDay].map(([label,value])=>({label,value})),'AU')+'<div class="chart-tip">Recorded daily load · rest days and unreported days display zero</div>'+
        '<details class="load-method"><summary>How load is calculated</summary>Duration in minutes × session RPE (0–10), once per canonical workout. Missing RPE can use duration × [1 + 9 × heart-rate reserve] when your resting and maximum HR are set. HR reserve = (average HR − resting HR) ÷ (maximum HR − resting HR). This pacelab estimate is labelled separately. Missing duration or intensity remains unscored. These totals describe recorded training and do not predict injury or prescribe recovery.</details>';
    } else empty('load','No scored workouts yet','Synced canonical workouts need duration and RPE, or average HR plus your resting and maximum heart rates. Set HR values in Customize.');
    const articles=[...grid.querySelectorAll('#health-steps,#health-sleep,#health-vo2max,#health-load')];
    if(!reduceMotion.matches) articles.forEach(article=>article.animate([{opacity:.4,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:240,easing:'ease-out'}));
  }
  async function loadInsights() {
    insightController?.abort();
    insightController=new AbortController();
    const bounds = dayBoundaries(84);
    const query=new URLSearchParams({start:String(bounds[0]),end:String(bounds.at(-1)),days:bounds.join(','),demo:demo?'1':'0'});
    try {
      const response=await fetch('/api/insights?'+query,{signal:insightController.signal});
      const data=await response.json();
      if(!response.ok) throw Error(data.error||'Could not load health data');
      historyInsights = data;
      const cutoff = Date.parse(data.days.at(-settings.range).date);
      renderInsights({...data, days:data.days.slice(-settings.range), from:cutoff,
        sleep:data.sleep.filter(row => Date.parse(row.ended_at) >= cutoff),
        vo2max:data.vo2max.filter(row => Date.parse(row.started_at) >= cutoff),
        load:data.load.filter(row => Date.parse(row.started_at) >= cutoff)});
      renderStreaks();
    } catch(error) {
      if(error.name==='AbortError') return;
      ['steps','sleep','vo2max','load','workout-streak','goal-streak'].forEach(id=>{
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
  function athleteDefaults() {
    const hr = () => ({method:'max', threshold:null, bounds:[0,60,70,80,90,100]});
    const power = () => ({method:'percent', threshold:null, bounds:[0,55,75,90,105,120,150,200]});
    return {displayName:'Ryan',units:'imperial',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York',
      weekStart:'monday',hr:{general:hr(),running:hr(),cycling:hr(),swimming:hr()},
      power:{cycling:power(),running:power()},thresholdPaceSec:null,paceBounds:[50,75,85,95,100,110,150],
      stepGoal:10000,sleepGoalMin:480,weeklyMinutes:300};
  }
  let accountEmail = '';
  let athleteDraft = athleteDefaults();
  let hrSport = 'general', powerSport = 'cycling', accountReturnFocus;
  const settingsButton = document.createElement('button');
  settingsButton.className='btn-soft';
  settingsButton.id='account-settings-button';
  settingsButton.textContent='Settings';
  settingsButton.disabled=true;
  sidebarControls.insertBefore(settingsButton,status);
  const accountOverlay=document.createElement('div');
  accountOverlay.className='overlay';
  accountOverlay.id='account-settings-overlay';
  accountOverlay.innerHTML='<div class="modal account-modal" role="dialog" aria-modal="true" aria-labelledby="account-settings-heading"><button class="modal-close" aria-label="Close account settings">×</button><h2 id="account-settings-heading">Account & athlete settings</h2><div role="tablist" aria-label="Settings sections" class="account-tabs"><button role="tab" id="tab-account" data-account-tab="account" aria-selected="true" aria-controls="panel-account">Account</button><button role="tab" id="tab-heart-rate" data-account-tab="heart-rate" aria-selected="false" aria-controls="panel-heart-rate" tabindex="-1">Heart rate</button><button role="tab" id="tab-power" data-account-tab="power" aria-selected="false" aria-controls="panel-power" tabindex="-1">Power & pace</button><button role="tab" id="tab-goals" data-account-tab="goals" aria-selected="false" aria-controls="panel-goals" tabindex="-1">Goals</button></div><form id="athlete-settings-form" novalidate><section class="account-panel" id="panel-account" role="tabpanel" aria-labelledby="tab-account" data-account-panel="account"><div class="account-fields"><label>Display name<input id="athlete-name" maxlength="80" autocomplete="nickname"></label><label>Email<input id="athlete-email" readonly></label><label>Units<select id="athlete-units" aria-label="Unit system"><option value="imperial">Miles · pounds</option><option value="metric">Kilometers · kilograms</option></select></label><label>Timezone<input id="athlete-timezone" required placeholder="America/New_York"></label><label>Week starts on<select id="athlete-week-start" aria-label="Week starts on"><option value="monday">Monday</option><option value="sunday">Sunday</option></select></label><label>Preferred health source<select id="athlete-source" aria-label="Preferred health source"></select></label></div></section><section class="account-panel" id="panel-heart-rate" role="tabpanel" aria-labelledby="tab-heart-rate" data-account-panel="heart-rate" hidden><div class="account-fields"><label>Resting / minimum HR (bpm)<input id="athlete-resting-hr" type="number" min="25" max="120" placeholder="Enter measured value"></label><label>Maximum HR (bpm)<input id="athlete-max-hr" type="number" min="100" max="240" placeholder="Enter measured value"></label><label>HR zone profile<select id="athlete-hr-sport" aria-label="HR zone profile"><option value="general">General</option><option value="running">Running</option><option value="cycling">Cycling</option><option value="swimming">Swimming</option></select></label></div><div id="hr-zone-editor"></div></section><section class="account-panel" id="panel-power" role="tabpanel" aria-labelledby="tab-power" data-account-panel="power" hidden><div class="account-fields"><label>Power zone profile<select id="athlete-power-sport" aria-label="Power zone profile"><option value="cycling">Cycling</option><option value="running">Running</option></select></label></div><div id="power-zone-editor"></div><h3 class="account-section-title">Running threshold pace</h3><div class="account-fields"><label>Threshold pace<input id="athlete-threshold-pace" placeholder="e.g. 5:00" pattern="[0-9]{1,2}:[0-5][0-9]"></label><label>Pace unit<select id="athlete-pace-unit" aria-label="Threshold pace unit"><option value="km">min/km</option><option value="mi">min/mi</option></select></label></div><p class="health-caption" style="margin-top:12px">Pace zones use editable bands as percentages of threshold speed.</p><div id="pace-zone-editor"></div></section><section class="account-panel" id="panel-goals" role="tabpanel" aria-labelledby="tab-goals" data-account-panel="goals" hidden><div class="account-fields"><label>Daily step goal<input id="athlete-step-goal" required type="number" min="100" max="100000"></label><label>Nightly sleep goal (minutes)<input id="athlete-sleep-goal" required type="number" min="60" max="960"></label><label>Weekly training goal (minutes)<input id="athlete-weekly-goal" required type="number" min="0" max="10080"></label></div></section><div class="account-footer"><span id="account-save-status" role="status" aria-live="polite"></span><button class="btn-primary" type="submit">Save athlete settings</button></div></form></div>';
  document.body.append(accountOverlay);
  document.getElementById('athlete-source').innerHTML=Object.entries(providerNames).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('');
  const valueOf=id=>document.getElementById(id).value;
  const nullableNumber=id=>valueOf(id)===''?null:Number(valueOf(id));
  const setInput=(id,value)=>document.getElementById(id).value=value??'';
  function paceText(seconds) {
    const rounded=Math.round(seconds);
    return Math.floor(rounded/60)+':'+String(rounded%60).padStart(2,'0');
  }
  function showAccountTab(tab) {
    accountOverlay.querySelectorAll('[data-account-tab]').forEach(button=>{
      const selected=button.dataset.accountTab===tab;
      button.setAttribute('aria-selected',String(selected));
      button.tabIndex=selected?0:-1;
    });
    accountOverlay.querySelectorAll('[data-account-panel]').forEach(panel=>panel.hidden=panel.dataset.accountPanel!==tab);
  }
  accountOverlay.querySelectorAll('[data-account-tab]').forEach((button,index,buttons)=>{
    button.onclick=()=>showAccountTab(button.dataset.accountTab);
    button.onkeydown=event=>{
      if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
      event.preventDefault();
      const next=(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
      buttons[next].click();buttons[next].focus();
    };
  });
  function zoneInputs(profile,type) {
    const name = type === 'hr' ? 'HR' : type === 'power' ? 'Power' : 'Pace';
    const unit = profile.method === 'custom' ? (type === 'hr' ? 'bpm' : 'W') : '%';
    const max = profile.method === 'custom' ? (type === 'hr' ? 300 : 3000) : type === 'hr' ? 150 : 300;
    const count = profile.bounds.length - 1;
    const input = (value,index,readonly=false) => '<input type="number" step="any" min="'+(type==='pace'?1:0)+'" max="'+max+'" '+
      (readonly?'readonly data-zone-lower="'+type+'" data-lower-index="'+index+'"':'required data-zone-bound="'+type+'"')+
      ' aria-label="'+name+' '+(readonly?'zone '+(index+1)+' lower':'boundary '+(index+1))+'" value="'+(Number.isFinite(value)?value:'')+'">';
    return '<div class="zone-table-head"><span>Zone</span><span>From · '+unit+'</span><span>To · '+unit+'</span><span>Calculated range</span><span></span></div>'+
      '<div class="zone-editor">'+profile.bounds.slice(0,-1).map((bound,index)=>
      '<div class="zone-row-edit"><strong>Z'+(index+1)+'</strong>'+input(bound,index,index>0)+input(profile.bounds[index+1],index+1)+
      '<span class="zone-calculated" data-zone-result="'+type+'" data-result-index="'+index+'">—</span><div class="zone-row-actions">'+
      '<button type="button" data-split-zone="'+type+'" data-zone-index="'+index+'" aria-label="Split '+name+' zone '+(index+1)+'" '+(count>=12?'disabled':'')+'>+</button>'+
      '<button type="button" data-remove-zone="'+type+'" data-zone-index="'+index+'" aria-label="Remove '+name+' zone '+(index+1)+'" '+(count<=1?'disabled':'')+'>−</button></div></div>').join('')+
      '</div><button type="button" class="btn-outline add-zone" data-add-zone="'+type+'" '+(count>=12?'disabled':'')+'>+ Add '+name+' zone</button>';
  }
  function updateZoneResults(type,profile) {
    const values=profile.bounds.map(bound=>{
      if(type==='hr')return hrValue(bound,profile);
      if(type==='power')return profile.method==='custom'?bound:profile.threshold===null?null:profile.threshold*bound/100;
      const text=valueOf('athlete-threshold-pace');
      const parts=text.split(':').map(Number);
      return text && parts.length===2 && bound>0 ? (parts[0]*60+parts[1])*100/bound : null;
    });
    accountOverlay.querySelectorAll('[data-zone-lower="'+type+'"]').forEach(input=>{
      const value=profile.bounds[Number(input.dataset.lowerIndex)];
      input.value=Number.isFinite(value)?value:'';
    });
    accountOverlay.querySelectorAll('[data-zone-result="'+type+'"]').forEach(row=>{
      const index=Number(row.dataset.resultIndex),left=values[index],right=values[index+1];
      row.textContent=left===null || right===null || !Number.isFinite(left) || !Number.isFinite(right) ? 'Set reference value' :
        type==='pace' ? paceText(left)+'–'+paceText(right)+' /'+valueOf('athlete-pace-unit') :
        Math.round(left)+'–'+Math.round(right)+(type==='hr'?' bpm':' W');
    });
  }
  function getBounds(type) {return [...accountOverlay.querySelectorAll('[data-zone-bound="'+type+'"]')].map(input=>input.value===''?NaN:Number(input.value));}
  function captureHr() {
    const profile=athleteDraft.hr[hrSport];
    if(!document.getElementById('athlete-lthr'))return;
    profile.threshold=nullableNumber('athlete-lthr');
    profile.bounds=getBounds('hr');
  }
  function capturePower() {
    const profile=athleteDraft.power[powerSport];
    if(!document.getElementById('athlete-ftp'))return;
    profile.threshold=nullableNumber('athlete-ftp');
    profile.bounds=getBounds('power');
  }
  function hrValue(bound,profile) {
    if(profile.method==='custom')return bound;
    const max=nullableNumber('athlete-max-hr'),rest=nullableNumber('athlete-resting-hr');
    if(profile.method==='max')return max===null?null:max*bound/100;
    if(profile.method==='reserve')return max===null||rest===null?null:rest+(max-rest)*bound/100;
    return profile.threshold===null?null:profile.threshold*bound/100;
  }
  function renderHrEditor() {
    const profile=athleteDraft.hr[hrSport];
    document.getElementById('hr-zone-editor').innerHTML='<div class="account-fields" style="margin-top:16px"><label>Zone method<select id="athlete-hr-method" aria-label="HR zone method"><option value="max">% maximum HR</option><option value="reserve">% heart-rate reserve</option><option value="threshold">% lactate-threshold HR</option><option value="custom">Custom bpm</option></select></label><label>Lactate-threshold HR (bpm)<input id="athlete-lthr" type="number" min="50" max="240" placeholder="Optional"></label></div><p class="health-caption" style="margin-top:12px">Adjust each upper boundary. Split a zone to add one, or remove a zone to merge its range with a neighbor.</p>'+zoneInputs(profile,'hr');
    setInput('athlete-hr-method',profile.method);setInput('athlete-lthr',profile.threshold);
    updateZoneResults('hr',profile);
    document.getElementById('athlete-hr-method').onchange=event=>{
      captureHr();
      const previous=profile.method;
      profile.method=event.target.value;
      if(profile.method==='custom') {
        profile.method=previous;
        const converted=profile.bounds.map(bound=>hrValue(bound,profile));
        profile.method='custom';
        profile.bounds=converted.map(value=>value===null?NaN:Math.round(value));
      } else if(previous==='custom') profile.bounds=[0,60,70,80,90,100];
      renderHrEditor();
    };
  }
  function renderPowerEditor() {
    const profile=athleteDraft.power[powerSport];
    document.getElementById('power-zone-editor').innerHTML='<div class="account-fields" style="margin-top:16px"><label>'+ (powerSport==='cycling'?'Cycling FTP':'Running threshold power')+' (W)<input id="athlete-ftp" type="number" min="30" max="1500" placeholder="Enter measured value"></label><label>Power zone method<select id="athlete-power-method" aria-label="Power zone method"><option value="percent">% threshold power</option><option value="custom">Custom watts</option></select></label></div>'+zoneInputs(profile,'power');
    setInput('athlete-power-method',profile.method);setInput('athlete-ftp',profile.threshold);
    updateZoneResults('power',profile);
    document.getElementById('athlete-power-method').onchange=event=>{
      capturePower();
      const previous=profile.method;
      profile.method=event.target.value;
      if(profile.method==='custom') profile.bounds=profile.bounds.map(bound=>profile.threshold===null?NaN:Math.round(bound*profile.threshold/100));
      else if(previous==='custom')profile.bounds=[0,55,75,90,105,120,150,200];
      renderPowerEditor();
    };
  }
  function renderPaceEditor() {
    document.getElementById('pace-zone-editor').innerHTML=zoneInputs({method:'percent',bounds:athleteDraft.paceBounds},'pace');
    updateZoneResults('pace',{bounds:athleteDraft.paceBounds});
  }
  function updateZonePreviews() {
    captureHr();capturePower();
    athleteDraft.paceBounds=getBounds('pace');
    updateZoneResults('hr',athleteDraft.hr[hrSport]);
    updateZoneResults('power',athleteDraft.power[powerSport]);
    updateZoneResults('pace',{bounds:athleteDraft.paceBounds});
  }
  accountOverlay.addEventListener('click',event=>{
    const button=event.target.closest('[data-split-zone],[data-remove-zone],[data-add-zone]');
    if(!button)return;
    captureHr();capturePower();
    athleteDraft.paceBounds=getBounds('pace');
    const type=button.dataset.splitZone || button.dataset.removeZone || button.dataset.addZone;
    const profile=type==='hr'?athleteDraft.hr[hrSport]:type==='power'?athleteDraft.power[powerSport]:{bounds:athleteDraft.paceBounds};
    const count=profile.bounds.length-1;
    if(button.hasAttribute('data-remove-zone') && count>1) {
      const index=Number(button.dataset.zoneIndex);
      profile.bounds.splice(index===count-1?index:index+1,1);
    } else if(count<12) {
      const index=button.hasAttribute('data-add-zone')?profile.bounds.slice(1).reduce((best,upper,i)=>
        upper-profile.bounds[i]>profile.bounds[best+1]-profile.bounds[best]?i:best,0):Number(button.dataset.zoneIndex);
      const middle=(profile.bounds[index]+profile.bounds[index+1])/2;
      if(!Number.isFinite(middle))return;
      profile.bounds.splice(index+1,0,Number(middle.toFixed(3)));
    }
    if(type==='hr')renderHrEditor();
    if(type==='power')renderPowerEditor();
    if(type==='pace'){athleteDraft.paceBounds=profile.bounds;renderPaceEditor();}
  });
  document.getElementById('athlete-hr-sport').onchange=event=>{captureHr();hrSport=event.target.value;renderHrEditor();};
  document.getElementById('athlete-power-sport').onchange=event=>{capturePower();powerSport=event.target.value;renderPowerEditor();};
  accountOverlay.addEventListener('input',()=>{
    if(document.getElementById('athlete-lthr') && document.getElementById('athlete-ftp'))updateZonePreviews();
  });
  function openAccountSettings() {
    accountReturnFocus=document.activeElement;
    athleteDraft=structuredClone(settings.athlete || athleteDefaults());
    const s=athleteDraft;
    setInput('athlete-name',s.displayName);setInput('athlete-email',accountEmail);
    setInput('athlete-units',s.units);setInput('athlete-timezone',s.timezone);
    setInput('athlete-week-start',s.weekStart);setInput('athlete-source',settings.priority[0]);
    setInput('athlete-resting-hr',settings.restingHr);setInput('athlete-max-hr',settings.maxHr);
    setInput('athlete-step-goal',s.stepGoal);setInput('athlete-sleep-goal',s.sleepGoalMin);setInput('athlete-weekly-goal',s.weeklyMinutes);
    setInput('athlete-hr-sport',hrSport);setInput('athlete-power-sport',powerSport);
    setInput('athlete-pace-unit',s.units==='imperial'?'mi':'km');
    setInput('athlete-threshold-pace',s.thresholdPaceSec===null?'':paceText(s.thresholdPaceSec*(s.units==='imperial'?1.609344:1)));
    renderHrEditor();renderPowerEditor();renderPaceEditor();updateZonePreviews();
    showAccountTab('account');
    document.getElementById('account-save-status').textContent='';
    accountOverlay.classList.add('open');
    accountOverlay.querySelector('.modal-close').focus();
    document.dispatchEvent(new Event('pacelab-settings-ready'));
  }
  function closeAccountSettings() {accountOverlay.classList.remove('open');accountReturnFocus?.focus();}
  settingsButton.onclick=openAccountSettings;
  accountOverlay.querySelector('.modal-close').onclick=closeAccountSettings;
  accountOverlay.onclick=event=>{if(event.target===accountOverlay)closeAccountSettings();};
  accountOverlay.addEventListener('keydown',event=>{
    if(event.key==='Escape')closeAccountSettings();
    if(event.key!=='Tab')return;
    const items=[...accountOverlay.querySelectorAll('button,input,[role="combobox"]')].filter(item=>item.tabIndex>=0 && item.getClientRects().length);
    const first=items[0],last=items.at(-1);
    if(event.shiftKey && document.activeElement===first){event.preventDefault();last.focus();}
    if(!event.shiftKey && document.activeElement===last){event.preventDefault();first.focus();}
  });
  document.getElementById('athlete-settings-form').addEventListener('submit',event=>{
    event.preventDefault();
    if (!ready || blocked) {
      document.getElementById('account-save-status').textContent = 'Reload this tab before saving settings.';
      return;
    }
    captureHr();capturePower();
    const message=document.getElementById('account-save-status');
    const form=event.target;
    const invalid=[...form.querySelectorAll('input')].find(input=>!input.checkValidity());
    if(invalid){
      showAccountTab(invalid.closest('[data-account-panel]').dataset.accountPanel);
      invalid.reportValidity();return;
    }
    const validBounds=bounds=>bounds.every((value,index)=>Number.isFinite(value) && (index===0 || value>bounds[index-1]));
    athleteDraft.paceBounds=[...accountOverlay.querySelectorAll('[data-zone-bound="pace"]')].map(input=>Number(input.value));
    if(![...Object.values(athleteDraft.hr),...Object.values(athleteDraft.power)].every(profile=>validBounds(profile.bounds)) || !validBounds(athleteDraft.paceBounds)) {
      message.textContent='Zone boundaries must increase from one zone to the next.';return;
    }
    const rest=nullableNumber('athlete-resting-hr'),max=nullableNumber('athlete-max-hr');
    if(rest!==null && max!==null && max<=rest){message.textContent='Maximum HR must exceed resting HR.';return;}
    try{new Intl.DateTimeFormat('en',{timeZone:valueOf('athlete-timezone')});}catch{message.textContent='Enter a valid timezone, such as America/New_York.';showAccountTab('account');return;}
    const pace=valueOf('athlete-threshold-pace');
    const parts=pace.split(':').map(Number);
    const paceSeconds=pace?(parts[0]*60+parts[1])/(valueOf('athlete-pace-unit')==='mi'?1.609344:1):null;
    if(paceSeconds!==null && (paceSeconds<90 || paceSeconds>1800)){message.textContent='Threshold pace must be between 1:30 and 30:00 per km.';return;}
    Object.assign(athleteDraft,{displayName:valueOf('athlete-name').trim(),units:valueOf('athlete-units'),timezone:valueOf('athlete-timezone'),
      weekStart:valueOf('athlete-week-start'),thresholdPaceSec:paceSeconds,stepGoal:Number(valueOf('athlete-step-goal')),
      sleepGoalMin:Number(valueOf('athlete-sleep-goal')),weeklyMinutes:Number(valueOf('athlete-weekly-goal'))});
    settings.athlete=structuredClone(athleteDraft);settings.restingHr=rest;settings.maxHr=max;
    const primary=valueOf('athlete-source');settings.priority=[primary,...settings.priority.filter(value=>value!==primary)];
    message.textContent='Saving to your account…';
    queueSave();updateGreeting();renderAll();
    if(lastInsights)renderInsights(lastInsights);
  });

  const hoverTip = document.createElement('div');
  hoverTip.className = 'chart-hover-tip';
  hoverTip.setAttribute('role','tooltip');
  document.body.append(hoverTip);
  function positionTooltip(text, x, y) {
    hoverTip.textContent = text;
    hoverTip.classList.add('visible');
    const box = hoverTip.getBoundingClientRect();
    hoverTip.style.left = Math.max(12,Math.min(x+14,innerWidth-box.width-12))+'px';
    hoverTip.style.top = Math.max(12,Math.min(y-44,innerHeight-box.height-12))+'px';
  }
  function hideTooltip() {
    hoverTip.classList.remove('visible');
    document.querySelectorAll('.chart-hovered').forEach(node=>node.classList.remove('chart-hovered'));
    document.querySelectorAll('.chart-crosshair').forEach(node=>node.remove());
  }
  document.addEventListener('pointermove',event=>{
    const container=event.target.closest('.health-chart,#spline-chart,#donut-chart,.mini-spark,#weekly-pill-bars');
    if(!container || editing){hideTooltip();return;}
    const direct=event.target.closest('[data-value],[title]');
    const points=[...container.querySelectorAll('[data-value]')];
    let point=direct?.hasAttribute('data-value')?direct:null;
    if(!point && points.length)point=points.reduce((best,node)=>{
      const rect=node.getBoundingClientRect(),bestRect=best.getBoundingClientRect();
      return Math.abs(event.clientX-(rect.left+rect.width/2))<Math.abs(event.clientX-(bestRect.left+bestRect.width/2))?node:best;
    });
    const text=point?.dataset.value || direct?.getAttribute('title');
    if(!text){hideTooltip();return;}
    positionTooltip(text,event.clientX,event.clientY);
    container.querySelectorAll('.chart-hovered').forEach(node=>node.classList.remove('chart-hovered'));
    point?.classList.add('chart-hovered');
    const svg=container.querySelector('svg');
    if(svg && point?.tagName.toLowerCase()==='circle' && container.id!=='donut-chart' && !container.classList.contains('visualization-radial') && !container.classList.contains('visualization-lollipop')){
      let line=svg.querySelector('.chart-crosshair');
      if(!line){line=document.createElementNS('http://www.w3.org/2000/svg','line');line.setAttribute('class','chart-crosshair');svg.append(line);}
      const x=point.getAttribute('cx');
      line.setAttribute('x1',x);line.setAttribute('x2',x);line.setAttribute('y1','8');line.setAttribute('y2',String(svg.viewBox.baseVal.height-23));
    }
  });
  document.addEventListener('focusin',event=>{
    const point=event.target.closest('[data-value]');
    if(!point)return;
    const rect=point.getBoundingClientRect();
    positionTooltip(point.dataset.value,rect.left+rect.width/2,rect.top);
  });
  document.addEventListener('focusout',hideTooltip);
  document.addEventListener('pointerleave',hideTooltip);
  addEventListener('scroll',hideTooltip,true);

  function legacyChartData() {
    const dates=['2026-11-29','2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05'];
    const circles=[...document.querySelectorAll('#spline-chart circle')];
    circles.forEach((circle,index)=>{
      const groups=workoutGroups.filter(group=>group.date===dates[index]);
      const value=groups.reduce((sum,group)=>sum+(chartMetric==='distance'?getPrimary(group).distanceMi:getPrimary(group).durationMin),0);
      const metric = settings.athlete?.units === 'metric';
      const displayValue = chartMetric === 'distance' && metric ? value*1.609344 : value;
      circle.dataset.value=dayLabel(dates[index]+'T12:00:00')+': '+displayValue.toFixed(1)+(chartMetric==='distance'?(metric?' km':' mi'):' min');
      circle.setAttribute('tabindex','0');
    });
    const legends=[...document.querySelectorAll('#donut-chart .legend-row')].map(row=>row.textContent.trim().replace(/\s+/g,' '));
    [...document.querySelectorAll('#donut-chart svg circle')].slice(1).forEach((circle,index)=>{
      circle.dataset.value=legends[index]||'Training mix';
      circle.setAttribute('tabindex','0');
    });
    document.querySelectorAll('#weekly-pill-bars .pill-col').forEach((column,index)=>{
      column.dataset.value=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][index]+': '+column.title;
      column.tabIndex=0;
    });
    for(const [id,metric] of [['spark-time','time'],['spark-dist','distance'],['spark-hr','heart-rate'],['spark-sleep','compliance']]) {
      const values=metricSeries(metric).values.slice(-8);
      document.querySelectorAll('#'+id+' span').forEach((node,index)=>{
        const item=values[index%Math.max(1,values.length)];
        if(item){node.dataset.value=item.label+': '+item.value.toFixed(1)+' '+metricSeries(metric).unit;node.tabIndex=0;}
      });
    }
  }
  const originalSpline=renderSplineChart;
  renderSplineChart=function(){
    const dates=['2026-11-29','2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05'];
    const metric=settings.athlete?.units==='metric',unit=chartMetric==='distance'?(metric?'km':'mi'):'min';
    const values=dates.map(date=>({label:new Date(date+'T12:00:00Z').toLocaleDateString(undefined,{weekday:'short',timeZone:'UTC'}),value:workoutGroups.filter(g=>g.date===date).reduce((sum,g)=>sum+(chartMetric==='distance'?getPrimary(g).distanceMi*(metric?1.609344:1):getPrimary(g).durationMin),0)}));
    document.getElementById('spline-chart').innerHTML=window.pacelabVisuals.bars(values,unit);
    legacyChartData();
  };
  const originalDashboard=renderDashboard;
  renderDashboard=function(){
    originalDashboard();
    updateGreeting();
    const goal=settings.athlete?.weeklyMinutes;
    if(goal>0){
      const mins=workoutGroups.filter(group=>group.date>='2026-11-29'&&group.date<='2026-12-05').reduce((sum,group)=>sum+getPrimary(group).durationMin,0);
      document.getElementById('weekly-pct').textContent=Math.min(100,Math.round(mins/goal*100))+'%';
    }
    legacyChartData();
  };

  let goalMetric='steps';
  function streakLength(rows) {
    let longest=0,run=0;
    rows.forEach(row=>{run=row.met?run+1:0;longest=Math.max(longest,run);});
    let end=rows.length-1;
    if(rows[end] && !rows[end].met)end--;
    let current=0;
    while(end>=0 && rows[end].met){current++;end--;}
    return {current,longest};
  }
  function heatmap(rows,name) {
    if(!rows.length)return '';
    const first=new Date(rows[0].date+'T12:00:00Z');
    const offset=(first.getUTCDay()+6)%7;
    const columns=Math.ceil((rows.length+offset)/7);
    const gap=Math.min(40,490/columns),size=Math.min(25,gap-6),left=58;
    const months=new Set();
    let content='<text x="4" y="45">Mon</text><text x="4" y="93">Wed</text><text x="4" y="141">Fri</text>';
    rows.forEach((row,index)=>{
      const position=index+offset,col=Math.floor(position/7),day=position%7;
      const x=left+col*gap,y=30+day*24;
      const month=row.date.slice(0,7);
      if(!months.has(month)){
        months.add(month);
        content+='<text x="'+x+'" y="16">'+escape(new Date(row.date+'T12:00:00Z').toLocaleDateString(undefined,{month:'short',timeZone:'UTC'}))+'</text>';
      }
      const opacity=row.value===null?0:row.heatLevel!==undefined?row.heatLevel:row.met?1:row.ratio>0?Math.max(.18,Math.min(.68,row.ratio*.68)):.08;
      content+='<rect class="streak-cell" x="'+x+'" y="'+y+'" width="'+size+'" height="19" rx="3" fill="'+(row.value===null?'var(--bg-subtle)':'var(--accent)')+'" opacity="'+(row.value===null?1:opacity)+'" tabindex="0" data-value="'+escape(row.date+' · '+row.description)+'"/>';
    });
    return '<div class="health-chart visualization-heatmap"><svg role="img" aria-label="'+escape(name)+'" viewBox="0 0 600 215">'+content+'</svg></div><div class="heatmap-key"><span>Last 12 weeks</span><span class="heatmap-legend">Less <i></i><i></i><i></i><i></i> More</span></div>';
  }
  function streakRows() {
    if(!historyInsights)return {workout:[],goals:[]};
    const settingsGoals=settings.athlete||athleteDefaults();
    const days=historyInsights.days;
    const workoutMap=new Map();
    historyInsights.load.forEach(row=>{
      const key=dateKey(row.started_at);
      const previous=workoutMap.get(key)||{count:0,minutes:0};
      previous.count++;previous.minutes+=row.duration_min||0;
      workoutMap.set(key,previous);
    });
    const sleepMap=new Map();
    historyInsights.sleep.forEach(row=>{
      const key=dateKey(row.ended_at);
      sleepMap.set(key,(sleepMap.get(key)||0)+row.value);
    });
    const weeklyTotals=new Map();
    const weekKey=date=>{
      const day=new Date(date+'T12:00:00Z');
      const start=settingsGoals.weekStart==='monday'?1:0;
      day.setUTCDate(day.getUTCDate()-((day.getUTCDay()-start+7)%7));
      return day.toISOString().slice(0,10);
    };
    const workout=days.map(day=>{
      const date=dateKey(day.date),record=workoutMap.get(date)||{count:0,minutes:0};
      const week=weekKey(date);
      weeklyTotals.set(week,(weeklyTotals.get(week)||0)+record.minutes);
      return {date,value:record.count,heatLevel:record.count?Math.min(1,Math.max(.2,record.minutes/80)):.08,minutes:record.minutes,met:record.count>0,ratio:Math.min(1,record.minutes/60),
        description:record.count+' recorded workout'+(record.count===1?'':'s')+' · '+Math.round(record.minutes)+' min'};
    });
    const goals=days.map(day=>{
      const date=dateKey(day.date),week=weekKey(date);
      let value=day.steps,target=settingsGoals.stepGoal,unit='steps';
      if(goalMetric==='sleep'){value=sleepMap.get(date)??null;target=settingsGoals.sleepGoalMin;unit='min asleep';}
      if(goalMetric==='training'){value=weeklyTotals.get(week)??0;target=settingsGoals.weeklyMinutes;unit='min this week';}
      const met=value!==null && target>0 && value>=target;
      return {date,week,value,met,ratio:target>0&&value!==null?value/target:0,
        description:value===null?'No synced reading':Math.round(value)+' / '+target+' '+unit+(met?' · goal met':'')};
    });
    return {workout,goals};
  }
  function renderStreaks() {
    if(!historyInsights)return;
    const {workout,goals}=streakRows();
    const today=workout.at(-1)?.date;
    if(!today)return;
    const start=new Date(today+'T12:00:00Z');
    const first=settings.athlete?.weekStart==='sunday'?0:1;
    start.setUTCDate(start.getUTCDate()-((start.getUTCDay()-first+7)%7));
    const week=Array.from({length:7},(_,i)=>{
      const date=new Date(start.getTime()+i*86400000).toISOString().slice(0,10);
      return workout.find(row=>row.date===date)||{date,value:0,minutes:0,met:false};
    });
    const minutes=week.reduce((sum,row)=>sum+row.minutes,0),target=settings.athlete?.weeklyMinutes??300;
    const latest=historyInsights.days.at(-1),stepTarget=settings.athlete?.stepGoal||10000;
    const bar=(label,value,goal,color)=>'<div class="consistency-goal"><div><span>'+label+'</span><strong>'+ (value===null?'No reading':fmt(value)+' / '+fmt(goal))+'</strong></div><div class="goal-track" role="progressbar" aria-label="'+label+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+(value===null?0:Math.min(100,Math.round(value/Math.max(1,goal)*100)))+'"><i style="width:'+ (value===null?0:Math.min(100,value/Math.max(1,goal)*100))+'%;background:'+color+'"></i></div></div>';
    document.getElementById('health-workout-streak').innerHTML=heading('workout-streak')+'<div class="consistency-grid"><div><div class="consistency-week"><strong>'+week.filter(row=>row.met).length+' active days</strong><span>This week</span></div><div class="week-markers">'+week.map(row=>'<span class="week-marker '+(row.met?'completed':'')+'" tabindex="0" data-value="'+escape(row.date+' · '+(row.date>today?'Upcoming':row.met?row.minutes+' recorded minutes':'No recorded workout'))+'"><i>'+(row.met?'✓':'·')+'</i>'+new Date(row.date+'T12:00:00Z').toLocaleDateString(undefined,{weekday:'narrow',timeZone:'UTC'})+'</span>').join('')+'</div></div>'+bar('Weekly training · min',minutes,target,'var(--chart-color)')+bar('Daily steps',latest?.steps??null,stepTarget,'#2bb7a9')+'</div>';
    document.getElementById('health-goal-streak').innerHTML='';
  }
  function metricVisualization(id,metric) {
    const visuals=window.pacelabVisuals;
    if(id==='workout-streak'||id==='goal-streak'){
      const rows=streakRows();
      return '<h3>Workout history</h3>'+heatmap(rows.workout,'Workout history')+'<h3>Daily step goals</h3>'+heatmap(rows.goals,'Goal history')+'<p class="health-caption">Best workout streak: '+streakLength(rows.workout).longest+' days. Rest days stay neutral in the weekly overview.</p>';
    }
    if(id==='time')return visuals.trend(metric.values,metric.unit,{area:true,cumulative:true});
    if(id==='distance'||id==='activity')return visuals.bars(metric.values,metric.unit);
    if(id==='wearables')return visuals.lollipop(metric.values,metric.unit);
    if(id==='mix')return visuals.donut(metric.values,metric.unit);
    if(id==='steps')return visuals.trend(metric.values,metric.unit,{area:true,target:settings.athlete?.stepGoal||10000});
    if(id==='sleep')return visuals.trend(metric.values,metric.unit,{dotsOnly:true,target:(settings.athlete?.sleepGoalMin||480)/60});
    if(id==='recent')return visuals.scatter(metric.values);
    if(id==='load')return visuals.load(metric.values,metric.unit);
    if(id==='progress'){
      const total=metric.values.reduce((sum,row)=>sum+row.value,0);
      const goal=settings.athlete?.weeklyMinutes||300;
      return visuals.goalRing(total/goal*100,Math.round(total)+' / '+goal+' minutes');
    }
    if(id==='plan')return visuals.lollipop(metric.values.map(row=>({...row,source:row.source+' · '+row.note})),metric.unit);
    return visuals.trend(metric.values,metric.unit);
  }

  function metricSeries(id) {
    if (id === 'workout-streak' || id === 'goal-streak') {
      const rows = streakRows();
      return {values:(id === 'workout-streak'?rows.workout:rows.goals).filter(row=>row.value!==null).map(row=>({
        label:row.date,value:row.value,source:row.met?'Goal met':'Recorded',note:row.description})),
        unit:id==='workout-streak'?'workouts':goalMetric==='steps'?'steps':'min',
        description:demo?'Example calendar · last 12 weeks':'Your recorded calendar · last 12 weeks'};
    }
    const wellness=['steps','sleep','vo2max','load'].includes(id);
    const values=[];
    let unit='min',description='Example workouts · each overlapping device group counts once.';
    if(wellness){
      if(!lastInsights)return {values,unit:'',description:'Health data is loading.'};
      description=demo?'Example health data for exploring the dashboard.':'Your synced health records in this date range.';
      if(id==='steps'){
        unit='steps';
        lastInsights.days.filter(day=>day.steps!==null).forEach(day=>values.push({label:dayLabel(day.date),value:day.steps,
          source:day.sources.map(source=>providerNames[source]||source).join(' + '),note:day.estimated?'Estimated':'Recorded intervals'}));
      }
      if(id==='sleep'){
        unit='hours';
        lastInsights.sleep.forEach(row=>values.push({label:dayLabel(row.ended_at),value:row.value/60,source:providerNames[row.provider]||row.provider,note:'Time asleep'}));
      }
      if(id==='vo2max'){
        unit='ml/kg/min';
        lastInsights.vo2max.filter(row=>row.sport===settings.vo2Sport).forEach(row=>values.push({label:dayLabel(row.started_at),value:row.value,source:providerNames[row.provider]||row.provider,note:row.sport+' · device estimate'}));
      }
      if(id==='load'){
        unit='AU';
        const daily=new Map(lastInsights.days.map(day=>[dateKey(day.date),0]));
        lastInsights.load.filter(row=>Number.isFinite(row.value)).forEach(row=>{
          const key=dateKey(row.started_at);daily.set(key,(daily.get(key)||0)+row.value);
        });
        daily.forEach((value,label)=>values.push({label,value,source:'Canonical workout load',note:'Daily total'}));
      }
      return {values,unit,description};
    }
    const groups=getFilteredGroups().filter(group=>id!=='progress'||(group.date>='2026-11-29'&&group.date<='2026-12-05'));
    if(id==='mix'){
      unit='min';
      const categories=new Map();
      groups.forEach(group=>{const category=getSport(group.sport).category;categories.set(category,(categories.get(category)||0)+getPrimary(group).durationMin);});
      categories.forEach((value,category)=>values.push({label:category.replaceAll('_',' '),value,source:'Canonical workouts'}));
      return {values,unit,description};
    }
    if(id==='wearables'){
      unit='workouts';
      devices.forEach(device=>values.push({label:device.name,value:device.count,source:device.connected?'Example connection':'Disconnected',note:device.lastSync}));
      return {values,unit,description:'Example wearable connections and sync history. Live provider authorization is pending.'};
    }
    if(id==='plan' || id==='compliance'){
      unit=id==='compliance'?'%':'min';
      plannedWorkouts.forEach(plan=>values.push({label:dayLabel(plan.date+'T12:00:00'),value:id==='compliance'?(plan.matchedGroupId?100:0):plan.targetDur,
        source:plan.title,note:plan.matchedGroupId?'Matched to a workout':'Planned'}));
      return {values,unit,description:'Planned sessions and their matched canonical workouts.'};
    }
    if(id==='heart-rate')unit='bpm';
    if(id==='distance' || (id==='activity' && chartMetric==='distance'))unit=settings.athlete?.units==='metric'?'km':'mi';
    groups.slice().sort((a,b)=>a.date.localeCompare(b.date)).forEach(group=>{
      const primary=getPrimary(group);
      let value=primary.durationMin;
      if(unit==='bpm')value=primary.avgHr;
      if(unit==='mi' || unit==='km')value=primary.distanceMi*(unit==='km'?1.609344:1);
      values.push({label:dayLabel(group.date+'T12:00:00'),value,source:group.title,note:primary.model,hr:primary.avgHr,distance:primary.distanceMi});
    });
    return {values,unit,description};
  }

  const metricOverlay=document.createElement('div');
  metricOverlay.className='overlay';
  metricOverlay.id='metric-detail-overlay';
  metricOverlay.innerHTML='<div class="modal metric-detail-modal" role="dialog" aria-modal="true" aria-labelledby="metric-detail-heading"><button class="modal-close" aria-label="Close metric details">×</button><h2 id="metric-detail-heading"></h2><div class="metric-detail-body"></div></div>';
  document.body.append(metricOverlay);
  let metricReturnFocus;
  function openMetric(id) {
    if(editing || id==='welcome')return;
    metricReturnFocus=document.activeElement;
    const metric=metricSeries(id);
    document.getElementById('metric-detail-heading').textContent=labels[id];
    const card=grid.querySelector('[data-module="'+id+'"]');
    metricOverlay.style.setProperty('--chart-color',getComputedStyle(card).getPropertyValue('--chart-color')||'#6388f7');
    const display=card.querySelector('.health-value,.kpi-val,#weekly-pct')?.textContent.trim();
    const body=metricOverlay.querySelector('.metric-detail-body');
    body.innerHTML='<span class="health-badge">'+(['steps','sleep','vo2max','load','workout-streak','goal-streak'].includes(id)&&!demo?'Synced data':'Example data')+'</span>'+
      (display?'<div class="metric-detail-summary">'+escape(display)+'</div>':'')+
      '<p class="health-caption">'+escape(metric.description)+'</p>'+
      (metric.values.length?metricVisualization(id,metric)+
        '<div class="chart-tip">Move across the chart or focus a point to inspect values.</div><div class="metric-detail-table-wrap"><table class="metric-detail-table"><thead><tr><th>Date / category</th><th>Value</th><th>Source / workout</th><th>Details</th></tr></thead><tbody>'+
        metric.values.map(row=>'<tr><td>'+escape(row.label)+'</td><td>'+escape(Number(row.value.toFixed(1))+' '+metric.unit)+'</td><td>'+escape(row.source||'—')+'</td><td>'+escape(row.note||'—')+'</td></tr>').join('')+'</tbody></table></div>':
        '<div class="health-empty"><strong>No readings available</strong><p class="health-caption">Choose example health data to preview this metric, or connect a compatible provider.</p></div>');
    if(id==='heart-rate' && settings.athlete){
      const profile=settings.athlete.hr.general;
      const values=profile.bounds.map(bound=>{
        if(profile.method==='custom')return bound;
        if(profile.method==='threshold')return profile.threshold===null?null:profile.threshold*bound/100;
        if(settings.maxHr===null)return null;
        if(profile.method==='max')return settings.maxHr*bound/100;
        return settings.restingHr===null?null:settings.restingHr+(settings.maxHr-settings.restingHr)*bound/100;
      });
      body.insertAdjacentHTML('beforeend','<h3 class="account-section-title">Your heart-rate zones</h3><p class="health-caption">'+(values.some(value=>value===null)?'Set your reference HR values in Settings to calculate zones.':values.slice(0,-1).map((value,index)=>'Z'+(index+1)+' '+Math.round(value)+'–'+Math.round(values[index+1])+' bpm').join(' · '))+'</p>');
    }
    hideTooltip();
    metricOverlay.classList.add('open');
    metricOverlay.querySelector('.modal-close').focus();
  }
  function closeMetric(){metricOverlay.classList.remove('open');hideTooltip();metricReturnFocus?.focus();}
  metricOverlay.querySelector('.modal-close').onclick=closeMetric;
  metricOverlay.onclick=event=>{if(event.target===metricOverlay)closeMetric();};
  metricOverlay.addEventListener('focusin',chartTooltip);
  metricOverlay.addEventListener('keydown',event=>{
    if(event.key==='Escape')closeMetric();
    if(event.key!=='Tab')return;
    const items=[...metricOverlay.querySelectorAll('button,[tabindex="0"]')];
    const first=items[0],last=items.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  });
  [...grid.children].forEach(card=>{
    const id=card.dataset.module;
    if(id==='welcome')return;
    card.tabIndex=0;
    card.setAttribute('role','group');
    card.setAttribute('aria-label',labels[id]+' metric');
    const expand=document.createElement('button');
    expand.className='metric-expand';
    expand.type='button';
    expand.setAttribute('aria-label','Expand '+labels[id]);
    expand.textContent='↗';
    expand.onclick=event=>{event.stopPropagation();openMetric(id);};
    card.append(expand);
  });
  grid.addEventListener('click',event=>{
    if(editing || event.target.closest('button,input,select,textarea,a,summary,details,[onclick]'))return;
    const card=event.target.closest('[data-module]');
    if(card)openMetric(card.dataset.module);
  });
  grid.addEventListener('keydown',event=>{
    const card=event.target.closest('[data-module]');
    if(card && event.target===card && ['Enter',' '].includes(event.key)){
      event.preventDefault();openMetric(card.dataset.module);
    }
  });
  legacyChartData();


  const originalTelemetry = buildTelemetry;
  buildTelemetry = function(record, sportSlug) {
    const telemetry = originalTelemetry(record, sportSlug);
    if (!settings.athlete) return telemetry;
    const sport = sportSlug.includes('cycl') ? 'cycling' : sportSlug.includes('swim') ? 'swimming' :
      ['running','indoor_running','trail_running'].includes(sportSlug) ? 'running' : 'general';
    const profile = settings.athlete.hr[sport];
    const limits = profile.bounds.map(bound => {
      if (profile.method === 'custom') return bound;
      if (profile.method === 'threshold') return profile.threshold === null ? null : profile.threshold * bound / 100;
      if (settings.maxHr === null) return null;
      if (profile.method === 'max') return settings.maxHr * bound / 100;
      return settings.restingHr === null ? null : settings.restingHr + (settings.maxHr-settings.restingHr) * bound / 100;
    });
    if (limits.some(value => value === null)) return telemetry;
    const counts = Array(profile.bounds.length-1).fill(0);
    telemetry.pts.slice(0,-1).forEach(point => {
      let index = limits.slice(1).findIndex(limit => point.hr < limit);
      if (index < 0) index = counts.length-1;
      counts[index]++;
    });
    const colors = ['#94A3B8','#3B66F5','#16A34A','#D96B27','#E11D48'];
    const zones = counts.map((count,index) => ({
      name:'Z'+(index+1),
      range:Math.round(limits[index])+'–'+Math.round(limits[index+1])+' bpm',
      pct:Math.round(count / (telemetry.pts.length-1) * 100),
      mins:Number((record.durationMin * count / (telemetry.pts.length-1)).toFixed(1)),
      color:colors[index % colors.length],
    }));
    return {...telemetry,zones};
  };

  function dateKey(value) {
    const zone=settings.athlete?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    return new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
  }
  function dayBoundaries(range) {
    const zone=settings.athlete?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const today=dateKey(Date.now()).split('-').map(Number);
    const base=Date.UTC(today[0],today[1]-1,today[2]);
    const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    return Array.from({length:range+1},(_,index)=>{
      const target=base+(index-range+1)*86400000;
      let instant=target;
      for(let pass=0;pass<3;pass++){
        const parts=Object.fromEntries(formatter.formatToParts(new Date(instant)).map(part=>[part.type,part.value]));
        const wall=Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day),Number(parts.hour),Number(parts.minute),Number(parts.second));
        instant-=wall-target;
      }
      return instant;
    });
  }
  window.pacelabCalendarWeeks = function() {
    const isos=[...workoutGroups.map(group=>group.date),...plannedWorkouts.map(plan=>plan.date)].sort();
    const first=new Date((isos[0]||'2026-11-23')+'T12:00:00Z');
    const last=new Date((isos.at(-1)||'2026-12-05')+'T12:00:00Z');
    const monday=settings.athlete?.weekStart==='monday';
    first.setUTCDate(first.getUTCDate()-((first.getUTCDay()-(monday?1:0)+7)%7));
    const headings=monday?['MON','TUE','WED','THU','FRI','SAT','SUN']:['SUN','MON','TUE','WED','THU','FRI','SAT'];
    document.querySelectorAll('.cal-head-cell').forEach((cell,index)=>{if(index<7)cell.textContent=headings[index];});
    const weeks=[];
    for(let day=first;day<=last;){
      const dates=Array.from({length:7},()=>{
        const iso=day.toISOString().slice(0,10);
        const item={iso,label:day.toLocaleDateString(undefined,{timeZone:'UTC',month:'short',day:'numeric'}),today:iso===dateKey(Date.now())};
        day=new Date(day.getTime()+86400000);
        return item;
      });
      weeks.push({dates});
    }
    return weeks;
  };
  const unitText = new WeakMap();
  function applyDisplayUnits() {
    const metric=settings.athlete?.units==='metric';
    for(const view of ['view-dashboard','view-calendar','view-detail']){
      const container=document.getElementById(view);
      const walker=document.createTreeWalker(container,NodeFilter.SHOW_TEXT);
      let node;
      while((node=walker.nextNode())){
        if(node.parentElement.closest('.module-actions,.health-actions,.select-menu,.settings-form,.account-fields,script,style'))continue;
        if(!unitText.has(node))unitText.set(node,node.textContent);
        const original=unitText.get(node);
        const converted=metric?original
          .replace(/(\d+):(\d{2}) \/mi\b/g,(_,min,sec)=>paceText((Number(min)*60+Number(sec))/1.609344)+' /km')
          .replace(/(\d+(?:\.\d+)?) mi\b/g,(_,value)=>(Number(value)*1.609344).toFixed(2)+' km')
          .replace(/(\d+(?:\.\d+)?) mph\b/g,(_,value)=>(Number(value)*1.609344).toFixed(1)+' km/h')
          .replace(/(\d+(?:\.\d+)?) lbs?\b/g,(_,value)=>(Number(value)*.45359237).toFixed(1)+' kg')
          .replace(/(\d+(?:\.\d+)?) ft\b/g,(_,value)=>Math.round(Number(value)*.3048)+' m'):original;
        if(node.textContent!==converted)node.textContent=converted;
      }
    }
  }
  const calendarWithPreferences=renderCalendar;
  renderCalendar=function(){calendarWithPreferences();applyDisplayUnits();};
  const detailWithPreferences=renderWorkoutDetail;
  renderWorkoutDetail=function(){detailWithPreferences();applyDisplayUnits();};
  const dashboardWithPreferences=renderDashboard;
  renderDashboard=function(){dashboardWithPreferences();applyDisplayUnits();};

  async function initialize() {
    try {
      const response=await fetch('/api/dashboard-preferences');
      const data=await response.json();
      if(!response.ok) throw Error('Preferences unavailable. Reload to enable saving.');
      const saved=data.settings||{};
      settings={...settings,...saved};
      settings.athlete = saved.athlete || athleteDefaults();
      accountEmail = data.email || '';
      // Preserve new modules when older saved layouts predate an app update.
      settings.order = saved.layoutVersion === 3
        ? [...new Set([...settings.order.filter(id=>moduleIds.includes(id)),...moduleIds])]
        : [...defaultOrder];
      settings.layoutVersion = 3;
      settings.hidden=settings.hidden.filter(id=>moduleIds.includes(id));
      version=data.version;ready=true;settingsButton.disabled=false;status.textContent=version?'Saved to your account':'Personalize your dashboard';
    } catch(error) { status.textContent=error.message; }
    applyTheme();applyLayout();updateGreeting();renderAll();
    document.getElementById('health-range').value=String(settings.range);
    document.getElementById('health-data-mode').value = demo ? 'example' : 'synced';
    document.dispatchEvent(new Event('pacelab-settings-ready'));
    loadInsights();
  }
  const trainingLinks=document.createElement('div');
  trainingLinks.className='nav';
  trainingLinks.innerHTML='<a class="nav-btn" href="/training">Saved training calendar</a><a class="nav-btn" href="/training?view=fitness">Fitness & load</a><a class="nav-btn" href="/training?view=import">Import workouts</a><a class="nav-btn" href="/training?view=wellness">Daily check-in</a>';
  document.querySelector('.sidebar .nav').append(trainingLinks);
  initialize();
})();
