const header=document.querySelector('.site-header');
const btn=document.querySelector('.menu-toggle');
const nav=document.querySelector('.nav');
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');

function updateHeader(){
  if(!header) return;
  header.classList.toggle('scrolled',window.scrollY>24);
}
updateHeader();
window.addEventListener('scroll',updateHeader,{passive:true});

if(reducedMotion.matches){
  document.querySelectorAll('video[autoplay]').forEach(video=>{
    video.pause();
    video.removeAttribute('autoplay');
  });
}

// Below-the-fold videos (and their posters) load only near the viewport and pause when out of view.
const lazyVideos=document.querySelectorAll('video[data-lazy-video]');
const setPoster=video=>{
  if(video.dataset.poster&&!video.getAttribute('poster')) video.setAttribute('poster',video.dataset.poster);
};
const loadVideo=video=>{
  setPoster(video);
  if(reducedMotion.matches||video.dataset.loaded) return;
  video.querySelectorAll('source[data-src]').forEach(source=>{source.src=source.dataset.src;});
  video.dataset.loaded='true';
  video.load();
};
const playVideo=video=>{
  if(reducedMotion.matches) return;
  const p=video.play();
  if(p&&p.catch) p.catch(()=>{});
};
if(lazyVideos.length){
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        const video=entry.target;
        if(entry.isIntersecting){
          loadVideo(video);
          playVideo(video);
        }else if(video.dataset.loaded){
          video.pause();
        }
      });
    },{rootMargin:'600px 0px'});
    lazyVideos.forEach(video=>observer.observe(video));
  }else{
    lazyVideos.forEach(video=>{loadVideo(video);playVideo(video);});
  }
}

if(btn&&nav){
  const setMenuOpen=open=>{
    nav.classList.toggle('open',open);
    btn.setAttribute('aria-expanded',String(open));
    btn.setAttribute('aria-label',open?'Navigation schließen':'Navigation öffnen');
    btn.textContent=open?'Schließen':'Menü';
  };
  btn.addEventListener('click',()=>{
    setMenuOpen(btn.getAttribute('aria-expanded')!=='true');
  });
  nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>setMenuOpen(false)));
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&btn.getAttribute('aria-expanded')==='true'){
      setMenuOpen(false);
      btn.focus();
    }
  });
  document.addEventListener('click',e=>{
    if(btn.getAttribute('aria-expanded')==='true'&&!header.contains(e.target)) setMenuOpen(false);
  });
}

// Smooth height animation for native <details>; without JS or with reduced motion they open instantly.
document.querySelectorAll('details.accordion').forEach(details=>{
  const summary=details.querySelector('summary');
  if(!summary||!details.animate) return;
  let animation=null;
  const finish=open=>{
    details.open=open;
    details.classList.remove('is-animating');
    details.style.height='';
    animation=null;
  };
  summary.addEventListener('click',e=>{
    if(reducedMotion.matches) return;
    e.preventDefault();
    const opening=animation?details.dataset.opening!=='true':!details.open;
    const start=details.offsetHeight;
    if(animation) animation.cancel();
    details.classList.add('is-animating');
    if(opening) details.open=true;
    const end=opening?details.scrollHeight:summary.offsetHeight;
    details.dataset.opening=String(opening);
    animation=details.animate({height:[start+'px',end+'px']},{duration:Math.min(480,Math.max(240,Math.abs(end-start)*.9)),easing:'cubic-bezier(.2,.7,.2,1)'});
    animation.onfinish=()=>finish(opening);
    animation.oncancel=()=>{details.classList.remove('is-animating');};
  });
});

// Mark the nav link of the section currently in view.
const navLinks=nav?[...nav.querySelectorAll('a[href^="#"]:not(.btn)')]:[];
if(navLinks.length&&'IntersectionObserver' in window){
  const byId=new Set(navLinks.map(a=>a.getAttribute('href').slice(1)));
  const sections=[...document.querySelectorAll('main > section')];
  const setCurrent=id=>navLinks.forEach(a=>{
    if(byId.has(id)&&a.getAttribute('href')==='#'+id) a.setAttribute('aria-current','true');
    else a.removeAttribute('aria-current');
  });
  const spy=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{ if(entry.isIntersecting) setCurrent(entry.target.id); });
  },{rootMargin:'-45% 0px -50% 0px'});
  sections.forEach(section=>spy.observe(section));
}

// Contact form: HTTPS POST to /api/contact, no mail client, no page reload.
const contactForm=document.querySelector('form[data-contact-form]');
if(contactForm&&window.fetch){
  const submitBtn=contactForm.querySelector('button[type="submit"]');
  const statusEl=contactForm.querySelector('.form-status');
  const btnLabel=submitBtn.textContent;
  const MSG_OK='Vielen Dank. Ihre Nachricht wurde erfolgreich übermittelt.';
  const MSG_ERR='Die Nachricht konnte leider nicht gesendet werden. Bitte versuchen Sie es erneut oder kontaktieren Sie uns telefonisch.';
  // Fill duration is measured in the browser only (monotonic, independent of the visitor's clock).
  let startedAt=performance.now();
  const FIELD_ERRORS={
    vorname:['Vorname','Vorname: höchstens 80 Zeichen.'],
    nachname:['Nachname','Nachname: höchstens 80 Zeichen.'],
    email:['E-Mail','E-Mail: bitte eine vollständige Adresse angeben, z. B. name@beispiel.de.'],
    telefon:['Telefon','Telefonnummer: bitte nur Ziffern, Leerzeichen und + ( ) / . - verwenden.'],
    nachricht:['Nachricht','Nachricht: mindestens 2 und höchstens 5000 Zeichen, höchstens 3 Links.']
  };
  const clearInvalid=()=>contactForm.querySelectorAll('[aria-invalid]').forEach(el=>el.removeAttribute('aria-invalid'));
  const errorText=(status,result)=>{
    if(status===429) return 'Zu viele Anfragen in kurzer Zeit. Bitte versuchen Sie es in 10 Minuten erneut oder rufen Sie uns an.';
    if(status===413) return 'Die Nachricht ist zu lang. Bitte kürzen Sie den Text.';
    if(status!==400||!Array.isArray(result.fields)) return MSG_ERR;
    const known=result.fields.filter(key=>Object.prototype.hasOwnProperty.call(FIELD_ERRORS,key));
    if(!known.length) return MSG_ERR;
    const inputs=known.map(key=>contactForm.elements[FIELD_ERRORS[key][0]]);
    inputs.forEach(input=>input.setAttribute('aria-invalid','true'));
    inputs[0].focus();
    return 'Bitte prüfen Sie Ihre Eingaben. '+known.map(key=>FIELD_ERRORS[key][1]).join(' ');
  };
  contactForm.addEventListener('input',event=>event.target.removeAttribute('aria-invalid'));
  const showStatus=(text,state)=>{
    statusEl.textContent=text;
    statusEl.dataset.state=state;
    statusEl.hidden=false;
  };
  contactForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!contactForm.reportValidity()) return;
    const payload=Object.fromEntries(new FormData(contactForm).entries());
    payload._ms=Math.round(performance.now()-startedAt);
    clearInvalid();
    submitBtn.disabled=true;
    submitBtn.setAttribute('aria-busy','true');
    submitBtn.textContent='Wird gesendet …';
    statusEl.hidden=true;
    let message=MSG_ERR;
    try{
      const response=await fetch(contactForm.getAttribute('action'),{
        method:'POST',
        headers:{'Content-Type':'application/json','Accept':'application/json'},
        body:JSON.stringify(payload)
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.ok){
        message=errorText(response.status,result);
        throw new Error('send');
      }
      contactForm.reset();
      startedAt=performance.now();
      showStatus(MSG_OK,'ok');
    }catch(error){
      showStatus(message,'error');
    }finally{
      submitBtn.disabled=false;
      submitBtn.removeAttribute('aria-busy');
      submitBtn.textContent=btnLabel;
    }
  });
}