(() => {
  let active = null;
  const names = { 'sport-filter':'Sport filter', 'device-filter':'Device filter', 'plan-sport':'Workout type' };
  function closeMenu() {
    if (!active) return;
    active.menu.remove();
    active.trigger.setAttribute('aria-expanded','false');
    active.trigger.removeAttribute('aria-activedescendant');
    active = null;
  }
  function highlight(index) {
    if (!active) return;
    active.index = Math.max(0, Math.min(index, active.items.length-1));
    active.items.forEach((item,i) => item.classList.toggle('highlighted', i === active.index));
    const item = active.items[active.index];
    active.trigger.setAttribute('aria-activedescendant', item.id);
    item.scrollIntoView({block:'nearest'});
  }
  function choose(index) {
    const {select,trigger} = active;
    const option = select.options[index];
    if (option.disabled) return;
    closeMenu();
    select.value = option.value;
    select.dispatchEvent(new Event('change',{bubbles:true}));
    sync(select);
    trigger.focus();
  }
  function openMenu(select,trigger) {
    closeMenu();
    const menu = document.createElement('div');
    menu.className = 'select-menu';
    menu.id = select.id+'-options';
    menu.setAttribute('role','listbox');
    menu.setAttribute('aria-label',trigger.getAttribute('aria-label'));
    const items = [...select.options].map((option,index) => {
      const item = document.createElement('div');
      item.id = select.id+'-option-'+index;
      item.setAttribute('role','option');
      item.setAttribute('aria-selected',String(option.selected));
      item.className = 'select-option';
      item.textContent = option.text;
      if (option.disabled) item.setAttribute('aria-disabled','true');
      item.onclick = () => choose(index);
      menu.append(item);
      return item;
    });
    if (!items.length) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width,180),innerWidth-24);
    menu.style.width = width+'px';
    menu.style.left = Math.max(12,Math.min(rect.left,innerWidth-width-12))+'px';
    const roomBelow = innerHeight-rect.bottom-16;
    if (roomBelow >= 180) menu.style.top = rect.bottom+6+'px';
    else menu.style.bottom = innerHeight-rect.top+6+'px';
    menu.style.maxHeight = Math.max(120,Math.min(300,Math.max(roomBelow,rect.top-16)))+'px';
    document.body.append(menu);
    active = {select,trigger,menu,items,index:Math.max(0,select.selectedIndex)};
    trigger.setAttribute('aria-expanded','true');
    highlight(active.index);
  }
  function sync(select) {
    const trigger = select.parentElement?.querySelector(':scope > .select-trigger');
    if (!trigger) return;
    const text = select.selectedOptions[0]?.text || 'Select';
    const value = trigger.querySelector('.select-value');
    if (value.textContent !== text) value.textContent = text;
    trigger.disabled = select.disabled;
  }
  function enhance() {
    document.querySelectorAll('select').forEach(select => {
      if (select.dataset.enhanced) { sync(select); return; }
      if (!select.id) select.id = 'select-'+crypto.randomUUID();
      select.dataset.enhanced = 'true';
      const wrapper = document.createElement('span');
      wrapper.className = 'pacelab-select';
      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'select-trigger';
      trigger.setAttribute('role','combobox');
      trigger.setAttribute('aria-haspopup','listbox');
      trigger.setAttribute('aria-expanded','false');
      trigger.setAttribute('aria-controls',select.id+'-options');
      const label = select.getAttribute('aria-label') || select.labels?.[0]?.textContent.trim() || names[select.id] || 'Select option';
      trigger.setAttribute('aria-label',label);
      trigger.innerHTML = '<span class="select-value"></span><span class="select-chevron" aria-hidden="true"></span>';
      select.before(wrapper);
      wrapper.append(select,trigger);
      select.classList.add('select-native');
      select.setAttribute('aria-hidden','true');
      select.tabIndex = -1;
      trigger.onclick = event => {
        event.preventDefault();
        if (active?.select === select) closeMenu();
        else openMenu(select,trigger);
      };
      trigger.addEventListener('keydown',event => {
        if (event.key === 'Escape') { closeMenu(); return; }
        if (event.key === 'Tab') { closeMenu(); return; }
        if (['ArrowDown','ArrowUp','Home','End','Enter',' '].includes(event.key)) {
          event.preventDefault();
          if (active?.select !== select) { openMenu(select,trigger); return; }
          if (event.key === 'Enter' || event.key === ' ') { choose(active.index); return; }
          if (event.key === 'Home') highlight(0);
          else if (event.key === 'End') highlight(active.items.length-1);
          else highlight(active.index + (event.key === 'ArrowDown' ? 1 : -1));
        } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
          if (active?.select !== select) openMenu(select,trigger);
          const index = [...select.options].findIndex(option => option.text.toLowerCase().startsWith(event.key.toLowerCase()));
          if (index >= 0) highlight(index);
        }
      });
      select.addEventListener('change',() => sync(select));
      sync(select);
    });
  }
  document.addEventListener('pointerdown',event => {
    if (active && !active.menu.contains(event.target) && !active.trigger.contains(event.target)) closeMenu();
  });
  addEventListener('resize',closeMenu);
  addEventListener('scroll',event => {
    if (active && !active.menu.contains(event.target)) closeMenu();
  },true);
  new MutationObserver(enhance).observe(document.body,{childList:true,subtree:true});
  document.addEventListener('pacelab-settings-ready',enhance);
  enhance();
})();
