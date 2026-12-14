(() => {
  'use strict';
  const grid=document.getElementById('dashboard-modules');
  if(!grid)return;
  const icon=path=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">'+path+'</svg>';
  const icons={calendar:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4m8-4v4M4 10h16"/>',fitness:'<path d="m3 16 5-6 4 4 8-10M16 4h4v4"/>',import:'<path d="M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5"/>',wellness:'<path d="M20 8c0 5-8 12-8 12S4 13 4 8a4 4 0 0 1 8-2 4 4 0 0 1 8 2Z"/>'};
  document.querySelectorAll('.sidebar .nav a').forEach(link=>{
    const href=link.getAttribute('href'),type=href.includes('fitness')?'fitness':href.includes('import')?'import':href.includes('wellness')?'wellness':'calendar';
    const text=type==='calendar'?'Saved calendar':type==='fitness'?'Fitness & load':type==='import'?'Import workouts':'Daily check-in';
    link.innerHTML=icon(icons[type])+'<span>'+text+'</span>';
  });
  const nav=document.querySelector('.sidebar > div > .nav');
  if(nav){
    const label=document.createElement('div');label.className='navigation-label';label.textContent='Workspace';nav.before(label);
    const training=nav.querySelector('.nav');
    if(training){const label=document.createElement('div');label.className='navigation-label';label.textContent='Training tools';training.before(label);}
  }
  const testing=document.querySelector('.sidebar-footer');
  const devices=document.getElementById('view-devices');
  if(testing&&devices){testing.classList.add('device-testing');devices.append(testing);}
  const banner=[...document.querySelectorAll('[role="status"]')].find(node=>node.textContent.startsWith('Demo workspace'));
  if(banner){banner.removeAttribute('style');banner.className='workspace-demo';banner.textContent='Demo workspace · sample data';document.querySelector('.brand').after(banner);}
  const toolbar=document.querySelector('.health-toolbar');
  toolbar.querySelector('h2')?.remove();
  const tabs=document.createElement('div');tabs.className='overview-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Dashboard focus');
  tabs.innerHTML=['Overview','Recovery','Training'].map((name,i)=>'<button id="focus-'+name.toLowerCase()+'" role="tab" aria-selected="'+(i===0)+'" aria-controls="dashboard-modules" tabindex="'+(i===0?'0':'-1')+'" data-focus="'+name.toLowerCase()+'">'+name+'</button>').join('');
  toolbar.prepend(tabs);
  grid.setAttribute('role','tabpanel');grid.setAttribute('aria-labelledby','focus-overview');
  const views={overview:['welcome','time','distance','heart-rate','workout-streak','activity','mix','steps','sleep','vo2max','load','recent'],recovery:['welcome','heart-rate','steps','sleep','vo2max','workout-streak'],training:['welcome','time','distance','heart-rate','activity','mix','load','progress','plan','recent','wearables','workout-streak']};
  let focus='overview';
  function applyFocus(){
    const organizing=grid.classList.contains('editing');
    grid.dataset.focus=organizing?'organize':focus;
    grid.setAttribute('aria-labelledby','focus-'+focus);
    [...grid.children].forEach(card=>{card.dataset.focusHidden=String(!organizing&&!views[focus].includes(card.dataset.module));});
    tabs.querySelectorAll('button').forEach(button=>{const active=button.dataset.focus===focus;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;});
  }
  tabs.onclick=event=>{const button=event.target.closest('[data-focus]');if(!button)return;focus=button.dataset.focus;applyFocus();};
  tabs.onkeydown=event=>{
    if(!['ArrowRight','ArrowLeft','Home','End'].includes(event.key))return;
    event.preventDefault();const buttons=[...tabs.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);
    const next=event.key==='Home'?0:event.key==='End'?2:(index+(event.key==='ArrowRight'?1:2))%3;
    buttons[next].focus();buttons[next].click();
  };
  new MutationObserver(applyFocus).observe(grid,{childList:true,attributes:true,attributeFilter:['class']});
  document.querySelector('.nav-btn[data-view="dashboard"]').addEventListener('click',()=>{focus='overview';applyFocus();});
  const greeting=grid.querySelector('[data-module="welcome"]');
  const context=document.createElement('div');context.className='overview-date';
  context.textContent=new Intl.DateTimeFormat(undefined,{weekday:'long',month:'long',day:'numeric'}).format(new Date());
  greeting?.append(context);
  applyFocus();
})();
