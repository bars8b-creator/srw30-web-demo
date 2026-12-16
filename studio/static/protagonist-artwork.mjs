// App UI artwork: bundled, identity-checked PNGs. No game/catalog/cache lookup.
const artwork=Object.freeze({
 male:Object.freeze({name:'엣지',label:'남주인공(엣지)',pid:'pid_EDGE',bust:'/srw30-web-demo/studio/static/title-art/sample-hero.svg',face:'/srw30-web-demo/studio/static/title-art/sample-hero.svg'}),
 female:Object.freeze({name:'아즈',label:'여주인공(아즈)',pid:'pid_AZU',bust:'/srw30-web-demo/studio/static/title-art/sample-hero.svg',face:'/srw30-web-demo/studio/static/title-art/sample-hero.svg'})
});
export const protagonistArtwork=route=>artwork[route]??null;
export function syncProtagonistArtwork({buttons,selected,disabled,badge,face}){
 for(const button of buttons){
  const art=protagonistArtwork(button.dataset.protagonist);if(!art)continue;
  button.setAttribute('aria-pressed',String(selected===button.dataset.protagonist));button.disabled=disabled;
  const image=button.querySelector('img');
  if(image){if(image.getAttribute('src')!==art.bust)image.src=art.bust;image.alt=art.name;image.hidden=false;}
 }
 const art=protagonistArtwork(selected);if(!art)return;
 const label=badge?.querySelector('[data-hero-label]');if(label)label.textContent=art.label;
 if(badge){badge.dataset.protagonist=selected;badge.setAttribute('aria-label',art.label);}
 if(face){if(face.getAttribute('src')!==art.face)face.src=art.face;face.alt=art.name;face.hidden=false;}
}
