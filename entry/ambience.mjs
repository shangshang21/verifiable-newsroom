// Decorative weather for the original ink illustration. It never conveys
// agent progress, evidence, approval or any real event. No external assets.
export function bindAmbience(doc=document,win=window){
 const art=doc.querySelector('.art-window');const figure=art?.closest('figure');const caption=figure?.querySelector('figcaption');
 if(!art||!caption||!win.matchMedia)return;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 const layers=doc.createElement('div');layers.className='rain-ambience';layers.setAttribute('aria-hidden','true');
 for(const x of ['rain-far','rain-near','rain-glow']){const e=doc.createElement('i');e.className=x;layers.append(e)}
 art.append(layers);
 const control=doc.createElement('button');control.type='button';control.className='ambience-toggle';
 let enabled=!reduced.matches,visible=true;
 function render(){
   art.classList.toggle('ambience-running',enabled&&visible&&!reduced.matches);
   control.setAttribute('aria-pressed',String(enabled&&!reduced.matches));
   control.textContent=enabled&&!reduced.matches?'Pause atmosphere':'Enable atmosphere';
   control.disabled=reduced.matches;
   if(reduced.matches)control.title='Motion is disabled by your reduced-motion preference.';
 }
 control.addEventListener('click',()=>{enabled=!enabled;render()});
 reduced.addEventListener?.('change',()=>{if(reduced.matches)enabled=false;render()});
 caption.append(control);
 const io=win.IntersectionObserver?new win.IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??false;render()}):null;
 io?.observe(art);render();
 return ()=>io?.disconnect();
}
