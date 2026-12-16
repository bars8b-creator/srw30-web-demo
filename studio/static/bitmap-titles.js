// Approved PNG artwork displayed through SVG viewports; no rendered font substitution.
const ns='http://www.w3.org/2000/svg';
const art={main:['01-main-alpha.png',2172,724],manage:['02-editor-management-alpha.png',2169,725],missions:['03-mission-selection-alpha.png',2172,724],scenario:['04-scenario-alpha.png',921,1707],edit:['05-edit-alpha.png',2012,781],brand:['06-brand-alpha.png',1742,903],labels:['07-chart-protagonist-alpha.png',1774,887]};
function bitmap(key,box,label,style=''){
  const [file,width,height]=art[key],svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox',box.join(' '));svg.setAttribute('role','img');svg.setAttribute('aria-label',label);
  svg.setAttribute('class','bitmap-title '+style);svg.setAttribute('focusable','false');
  const image=document.createElementNS(ns,'image');image.setAttribute('href','/srw30-web-demo/studio/static/title-art/'+file);
  image.setAttribute('width',width);image.setAttribute('height',height);
  // Display the actual PNG, preserving holes, outlines and shadows in the lettering.
  svg.append(image);
  return svg;
}
function replaceTitle(node,key,box,label,style){
  if(!node)return;node.classList.add('image-title-source');
  node.insertAdjacentElement('afterend',bitmap(key,box,label,style));
}
const brand=document.querySelector('.brand');
if(brand){brand.replaceChildren(bitmap('brand',[83,210,1555,505],'시나리오 에디터 30','bitmap-brand'));brand.setAttribute('aria-label','시나리오 에디터 30 홈');}
const hero=document.querySelector('.workspace-start h1');
if(hero)hero.textContent='시나리오 에디터 30';
replaceTitle(hero,'main',[20,135,2135,440],'시나리오 에디터 30','bitmap-hero');
document.querySelector('.workspace-start .eyebrow')?.classList.add('image-title-source');
const manage=document.querySelector('#home .page-heading h1');
if(manage)manage.textContent='에디터 관리';
replaceTitle(manage,'manage',[115,155,1150,380],'에디터 관리','bitmap-manage');
document.querySelector('#home .page-heading .eyebrow')?.classList.add('image-title-source');
const missionHeading=document.querySelector('#missions .page-heading h1');
if(missionHeading)missionHeading.textContent='미션을 선택하세요.';
replaceTitle(missionHeading,'missions',[115,155,1925,380],'미션을 선택하세요.','bitmap-missions');
document.querySelector('#missions .page-heading .eyebrow')?.classList.add('image-title-source');
// The comparison reference is the approved PNG lettering, not a CSS font.
// Keep semantic text and button names; the visible strokes use the same SVG/PNG path.
const chartTitle=document.querySelector('.campaign-host-toolbar h1');
if(chartTitle){
  chartTitle.classList.add('image-title-source');
  const image=bitmap('labels',[358,94,1064,202],'시나리오 차트','bitmap-chart-title');
  image.setAttribute('aria-hidden','true');chartTitle.insertAdjacentElement('afterend',image);
}
for(const button of document.querySelectorAll('.protagonist-choices button[data-protagonist]')){
  const label=button.querySelector('span');if(!label)continue;
  const text=label.textContent.trim(),box=button.dataset.protagonist==='male'?[330,360,1120,200]:[326,624,1126,205];
  label.classList.add('image-title-source');button.setAttribute('aria-label',text);
  const image=bitmap('labels',box,text,'bitmap-protagonist-label');image.setAttribute('aria-hidden','true');
  label.insertAdjacentElement('afterend',image);
}
replaceTitle(document.querySelector('.left-sidebar>.eyebrow'),'scenario',[76,55,570,105],'SCENARIO','bitmap-scenario');
const parts={opening:[105,620,730,120],battle:[105,920,730,120],events:[105,1215,730,120],ending:[105,1520,730,120]};
const labels={opening:'오프닝 데모',battle:'전투 맵',events:'전투 맵 이벤트',ending:'엔딩 데모'};
for(const button of document.querySelectorAll('[data-part]')){
  const part=button.dataset.part;if(!parts[part])continue;
  button.replaceChildren(bitmap('scenario',parts[part],labels[part],'bitmap-part-button'));
  button.setAttribute('aria-label',labels[part]);
}
const heading=document.getElementById('part-heading');
if(heading){
  const group=document.createElement('div');group.className='bitmap-edit-group';
  // Dedicated complete PNGs avoid exposing neighbouring numbers from the menu sprite.
  const header=document.createElement('img');header.className='bitmap-part-header';
  header.decoding='async';group.append(header);
  const headers={opening:'header-opening-gold.png',battle:'header-battle-gold.png',events:'header-events-gold.png',ending:'header-ending-gold.png'};
  heading.classList.add('image-title-source');heading.insertAdjacentElement('afterend',group);
  heading.parentElement.querySelector('.eyebrow')?.classList.add('image-title-source');
  function sync(){
    const label=heading.textContent.trim(),part=Object.keys(labels).find(key=>labels[key]===label)??'opening';
    header.src='/srw30-web-demo/studio/static/title-art/'+headers[part];
    header.alt='EDIT · '+labels[part];
  }
  new MutationObserver(sync).observe(heading,{childList:true,subtree:true,characterData:true});sync();
}
