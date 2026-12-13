(() => {
  const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const number=value=>Number(value.toFixed(1)).toLocaleString();
  const ink='var(--ink)',accent='var(--chart-color,var(--accent))',muted='var(--ink-muted)';
  function pointAttributes(row,unit) {
    return ' tabindex="0" data-value="'+escape(row.label+': '+number(row.value)+' '+unit)+(row.source?' · '+escape(row.source):'')+'"';
  }
  function wrap(content,name,height=220,extra='') {
    return '<div class="health-chart visualization-'+extra+'"><svg role="img" aria-label="'+escape(name)+'" viewBox="0 0 600 '+height+'">'+content+'</svg></div>';
  }
  function axes(max,unit,height=220) {
    return [0,.5,1].map(fraction=>{
      const y=height-36-fraction*(height-62);
      return '<line x1="40" x2="580" y1="'+y+'" y2="'+y+'" class="viz-grid"/><text x="32" y="'+(y+4)+'" text-anchor="end">'+number(max*fraction)+'</text>';
    }).join('')+'<text x="40" y="13">'+escape(unit)+'</text>';
  }
  function pathFor(points) {
    let path='M '+points[0].x+' '+points[0].y;
    points.slice(1).forEach((point,index)=>{
      const previous=points[index],middle=(point.x+previous.x)/2;
      path+=' C '+middle+' '+previous.y+', '+middle+' '+point.y+', '+point.x+' '+point.y;
    });
    return path;
  }
  function trend(values,unit,{area=false,target=null,cumulative=false,dotsOnly=false}={}) {
    if(!values.length)return '';
    const totals=new Map();
    if(cumulative) {
      values.forEach(row=>totals.set(row.label,(totals.get(row.label)||0)+row.value));
      let running=0;
      values=[...totals].map(([label,value])=>({label,value:running+=value}));
    }
    const max=Math.max(1,...values.map(row=>row.value),target||0)*1.15;
    const points=values.map((row,index)=>({...row,x:44+(values.length===1?.5:index/(values.length-1))*530,y:184-row.value/max*150}));
    const path=pathFor(points);
    let content=axes(max,unit);
    if(target!==null) {
      const y=184-target/max*150;
      content+='<line x1="40" x2="580" y1="'+y+'" y2="'+y+'" class="viz-target"/><text x="576" y="'+(y-6)+'" text-anchor="end">Goal '+number(target)+'</text>';
    }
    if(area)content+='<path d="'+path+' L '+points.at(-1).x+' 184 L '+points[0].x+' 184 Z" fill="'+accent+'" opacity=".1" class="viz-area"/>';
    if(!dotsOnly)content+='<path d="'+path+'" class="chart-line"/>';
    content+=points.map(row=>'<circle class="chart-point" cx="'+row.x+'" cy="'+row.y+'" r="'+(dotsOnly?5:3.5)+'"'+pointAttributes(row,unit)+'/>').join('');
    content+='<text x="40" y="211">'+escape(points[0].label)+'</text><text x="580" y="211" text-anchor="end">'+escape(points.at(-1).label)+'</text>';
    return wrap(content,(cumulative?'Cumulative ':'')+(dotsOnly?'Nightly goal plot':unit+' trend'),220,dotsOnly?'sleep':'trend');
  }
  function bars(values,unit) {
    if(!values.length)return '';
    const daily=new Map();values.forEach(row=>daily.set(row.label,(daily.get(row.label)||0)+row.value));
    values=[...daily].map(([label,value])=>({label,value}));
    const max=Math.max(1,...values.map(row=>row.value))*1.15,slot=530/values.length,width=Math.min(42,slot*.65);
    let content=axes(max,unit);
    values.forEach((row,index)=>{
      const x=44+slot*(index+.5),height=row.value/max*150;
      content+='<rect class="chart-bar" x="'+(x-width/2)+'" y="'+(184-height)+'" width="'+width+'" height="'+height+'" rx="5"'+pointAttributes(row,unit)+'/>';
      if(values.length<=14)content+='<text x="'+x+'" y="211" text-anchor="middle">'+escape(row.label)+'</text>';
    });
    if(values.length>14)content+='<text x="40" y="211">'+escape(values[0].label)+'</text><text x="580" y="211" text-anchor="end">'+escape(values.at(-1).label)+'</text>';
    return wrap(content,'Daily '+unit+' bar chart',220,'bars');
  }
  function lollipop(values,unit) {
    values=values.slice(-10);
    if(!values.length)return '';
    const height=values.length*30+20,max=Math.max(1,...values.map(row=>row.value));
    let content='';
    values.forEach((row,index)=>{
      const y=20+index*30,x=200+row.value/max*300;
      content+='<text x="4" y="'+(y+4)+'">'+escape((row.source||row.label).slice(0,27))+'</text><line class="viz-grid" x1="196" x2="530" y1="'+y+'" y2="'+y+'"/>'+
        '<line x1="196" x2="'+x+'" y1="'+y+'" y2="'+y+'" stroke="'+accent+'" stroke-width="2" opacity=".45"/>'+
        '<circle class="chart-point" cx="'+x+'" cy="'+y+'" r="5"'+pointAttributes(row,unit)+'/><text x="'+(x+12)+'" y="'+(y+4)+'">'+number(row.value)+' '+escape(unit)+'</text>';
    });
    return wrap(content,'Workout comparison · '+unit,height,'lollipop');
  }
  function donut(values,unit) {
    const total=values.reduce((sum,row)=>sum+row.value,0)||1,circ=2*Math.PI*72;
    let offset=0,content='<circle cx="122" cy="110" r="72" fill="none" stroke="var(--bg-subtle)" stroke-width="20"/>';
    values.forEach((row,index)=>{
      const length=row.value/total*circ;
      content+='<circle class="viz-ring-segment" cx="122" cy="110" r="72" fill="none" stroke="'+accent+'" opacity="'+(1-index/(values.length+1)*.7)+'" stroke-width="20" stroke-linecap="round" stroke-dasharray="'+Math.max(0,length-5)+' '+(circ-length+5)+'" stroke-dashoffset="'+(-offset)+'" transform="rotate(-90 122 110)"'+pointAttributes(row,unit)+'/>'+
        '<circle cx="248" cy="'+(50+index*32)+'" r="4" fill="'+accent+'" opacity="'+(1-index/(values.length+1)*.7)+'"/>'+
        '<text x="263" y="'+(54+index*32)+'">'+escape(row.label)+'</text><text x="570" y="'+(54+index*32)+'" text-anchor="end">'+number(row.value/total*100)+'%</text>';
      offset+=length;
    });
    content+='<text x="122" y="109" text-anchor="middle" class="viz-center">'+number(total)+'</text><text x="122" y="129" text-anchor="middle">'+escape(unit)+'</text>';
    return wrap(content,'Training distribution',220,'radial');
  }
  function load(values,unit='AU') {
    if(!values.length)return '';
    const daily=new Map();
    values.forEach(row=>daily.set(row.label,(daily.get(row.label)||0)+row.value));
    values=[...daily].map(([label,value])=>({label,value}));
    const max=Math.max(1,...values.map(row=>row.value))*1.15;
    const width=Math.min(22,440/values.length);
    let content=axes(max,unit);
    const rolling=values.map((row,index)=>{
      const window=values.slice(Math.max(0,index-6),index+1);
      return {...row,x:48+(values.length===1?.5:index/(values.length-1))*520,
        average:window.reduce((sum,item)=>sum+item.value,0)/window.length};
    });
    content+=rolling.map(row=>'<rect class="chart-bar" x="'+(row.x-width/2)+'" y="'+(184-row.value/max*150)+'" width="'+width+'" height="'+Math.max(.5,row.value/max*150)+'" rx="4"'+pointAttributes(row,unit)+'/>').join('');
    const points=rolling.map(row=>({...row,y:184-row.average/max*150}));
    content+='<path d="'+pathFor(points)+'" class="chart-line viz-average"/>'+points.map(row=>'<circle class="chart-point" cx="'+row.x+'" cy="'+row.y+'" r="3"'+pointAttributes({label:row.label,value:row.average,source:'Rolling mean · up to 7 recorded calendar days'},unit)+'/>').join('');
    content+='<text x="40" y="211">'+escape(values[0].label)+'</text><text x="580" y="211" text-anchor="end">'+escape(values.at(-1).label)+'</text>';
    return wrap(content,'Daily load and seven-day rolling mean',220,'load')+'<div class="viz-key"><span>▮ Daily load</span><span>— Rolling mean</span></div>';
  }
  function scatter(values) {
    if(!values.length)return '';
    const maxDuration=Math.max(30,...values.map(row=>row.value))*1.15;
    const minHR=60,maxHR=210;
    let content=[80,120,160,200].map(hr=>{
      const y=184-(hr-minHR)/(maxHR-minHR)*150;
      return '<line class="viz-grid" x1="40" x2="580" y1="'+y+'" y2="'+y+'"/><text x="32" y="'+(y+4)+'" text-anchor="end">'+hr+'</text>';
    }).join('')+'<text x="40" y="13">Average HR · bpm</text>';
    values.forEach(row=>{
      const x=44+row.value/maxDuration*520,y=184-(row.hr-minHR)/(maxHR-minHR)*150;
      content+='<circle class="chart-point" cx="'+x+'" cy="'+y+'" r="'+Math.max(4,Math.min(11,4+Math.sqrt(row.distance||0)))+'"'+
        ' tabindex="0" data-value="'+escape(row.source+': '+number(row.value)+' min · '+row.hr+' bpm · '+number(row.distance||0)+' mi')+'"/>';
    });
    content+='<text x="40" y="211">0 min</text><text x="580" y="211" text-anchor="end">'+number(maxDuration)+' min duration</text>';
    return wrap(content,'Workout duration versus average heart rate',220,'scatter');
  }
  function goalRing(percent,description) {
    const clamped=Math.max(0,Math.min(100,percent)),circ=2*Math.PI*70;
    return wrap('<circle cx="150" cy="110" r="70" fill="none" stroke="var(--bg-subtle)" stroke-width="16"/>'+
      '<circle class="viz-ring-segment" cx="150" cy="110" r="70" fill="none" stroke="'+accent+'" stroke-width="16" stroke-linecap="round" stroke-dasharray="'+circ*clamped/100+' '+circ+'" transform="rotate(-90 150 110)" tabindex="0" data-value="'+number(percent)+'% · '+escape(description)+'"/>'+
      '<text x="150" y="117" text-anchor="middle" class="viz-center">'+number(percent)+'%</text>'+
      '<text x="270" y="100">'+escape(description)+'</text><text x="270" y="123">against your current weekly goal</text>','Weekly progress',220,'radial');
  }
  window.pacelabVisuals={bars,trend,lollipop,donut,load,scatter,goalRing};
})();
