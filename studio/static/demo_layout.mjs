export function editorAvailableHeight({top,viewportHeight,footerTop}){
  const bottom=Number.isFinite(footerTop)?Math.min(footerTop,viewportHeight):viewportHeight;
  return Math.max(0,Math.floor(bottom-top));
}

export function attachDemoViewport({editor,footer,win=window}){
  const update=()=>{
    if(editor.hidden)return;
    const height=editorAvailableHeight({top:editor.getBoundingClientRect().top,viewportHeight:win.innerHeight,footerTop:footer?.getBoundingClientRect().top});
    editor.style.setProperty('--editor-viewport-height',`${height}px`);
  };
  win.addEventListener('resize',update);
  if(win.ResizeObserver){const observer=new win.ResizeObserver(update);if(footer)observer.observe(footer);const header=editor.ownerDocument.querySelector('body > header');if(header)observer.observe(header);}
  return update;
}
