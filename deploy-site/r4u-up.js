/* r4u-up.js — "Upload my resume" on guide, example and template pages.
   Adds a second button next to the page's "build free" buttons. The visitor picks a file here;
   it is handed to the builder (kept briefly in this browser's IndexedDB, never uploaded by this
   page) and the builder reads it with its usual reader, then opens Step 1 filled in.
   If the browser can't hand the file over, the builder opens with its upload box ready. */
(function(){
  'use strict';
  if(window.__r4uUp) return; window.__r4uUp=1;
  if(/^\/(about|cover-letter-generator|portfolio-website-builder)\//.test(location.pathname)) return;
  var ACCEPT='.pdf,.doc,.docx,.txt,.rtf,.jpg,.jpeg,.png,.webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/*';
  var MAX=10*1024*1024;

  function css(){
    if(document.getElementById('r4uUpCss')) return;
    var s=document.createElement('style'); s.id='r4uUpCss';
    s.textContent=
      '.r4u-up{display:flex;flex-direction:column;align-items:center;gap:6px;margin:12px auto 0;}'+
      '.r4u-up-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:11px 20px;border-radius:12px;border:2px solid #d97706;background:#fff;color:#92400e;font:inherit;font-size:.95rem;font-weight:800;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;box-shadow:0 6px 16px -12px rgba(180,83,9,.8);transition:transform .15s ease,background .15s ease}'+
      '.r4u-up-btn:hover{background:#fff7ed;transform:translateY(-1px)}'+
      '.r4u-up-btn:focus-visible{outline:3px solid #f59e0b;outline-offset:2px}'+
      '.r4u-up-btn[disabled]{opacity:.7;cursor:progress;transform:none}'+
      '.r4u-up-note{font-size:.78rem;color:#6b7280;text-align:center;line-height:1.35;max-width:34em}'+
      '.r4u-up-err{font-size:.8rem;color:#b91c1c;font-weight:700;text-align:center}'+
      '.r4u-up-ov{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(255,251,245,.96);font-family:inherit}'+
      '.r4u-up-ov div{display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;color:#431407;font-weight:800;font-size:1.05rem}'+
      '.r4u-up-ov small{font-weight:600;color:#78716c;font-size:.82rem}'+
      '.r4u-up-ov i{width:36px;height:36px;border-radius:50%;border:4px solid #fde68a;border-top-color:#d97706;animation:r4uUpSpin .8s linear infinite}'+
      '@keyframes r4uUpSpin{to{transform:rotate(360deg)}}'+
      '@media (prefers-reduced-motion:reduce){.r4u-up-ov i{animation-duration:2.4s}.r4u-up-btn{transition:none}}';
    document.head.appendChild(s);
  }
  var input=null, lastBlock=null;
  function picker(){
    if(input) return input;
    /* kept on the page but invisible: iPhone Safari won't open a picker for a display:none input */
    input=document.createElement('input'); input.type='file'; input.accept=ACCEPT; input.setAttribute('aria-hidden','true'); input.tabIndex=-1;
    input.style.cssText='position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;';
    input.addEventListener('change',function(){ var f=input.files&&input.files[0]; input.value=''; if(f) go(f); });
    document.body.appendChild(input); return input;
  }
  function err(msg){ if(!lastBlock) return; var e=lastBlock.querySelector('.r4u-up-err'); if(!e){ e=document.createElement('div'); e.className='r4u-up-err'; e.setAttribute('role','alert'); lastBlock.appendChild(e); } e.textContent=msg; }
  function overlay(name){
    var o=document.createElement('div'); o.className='r4u-up-ov'; o.setAttribute('role','status');
    o.innerHTML='<div><i aria-hidden="true"></i>Opening your resume…<small></small></div>';
    o.querySelector('small').textContent=name||''; document.body.appendChild(o); return o;
  }
  function put(rec){
    return new Promise(function(res,rej){
      if(!window.indexedDB) return rej(new Error('no idb'));
      var rq; try{ rq=indexedDB.open('r4u-up',1); }catch(e){ return rej(e); }
      rq.onupgradeneeded=function(){ try{ rq.result.createObjectStore('f'); }catch(e){} };
      rq.onerror=function(){ rej(rq.error||new Error('idb')); };
      rq.onsuccess=function(){ var db=rq.result; try{ var tx=db.transaction('f','readwrite'); tx.objectStore('f').put(rec,'pending'); tx.oncomplete=function(){ db.close(); res(); }; tx.onerror=tx.onabort=function(){ db.close(); rej(tx.error||new Error('tx')); }; }catch(e){ db.close(); rej(e); } };
    });
  }
  function go(f){
    if(f.size>MAX){ err('That file is over 10 MB. Please choose a smaller file.'); return; }
    if(!f.size){ err('That file looks empty. Please choose another one.'); return; }
    var ext=(String(f.name||'').split('.').pop()||'').toLowerCase().slice(0,5);
    try{ if(window.r4t) window.r4t('up_pick',ext||'file'); }catch(e){}
    overlay(f.name);
    var done=false, fallback=function(){ if(done) return; done=true; location.href='/?upload=1'; };
    var t=setTimeout(fallback,4000);   /* a stuck IndexedDB never leaves the visitor waiting */
    put({file:f,name:String(f.name||'resume').slice(0,120),type:f.type||'',ts:Date.now(),from:location.pathname})
      .then(function(){ if(done) return; done=true; clearTimeout(t); location.href='/?import=1'; })
      .catch(function(){ clearTimeout(t); fallback(); });
  }
  function block(){
    var w=document.createElement('div'); w.className='r4u-up';
    w.innerHTML='<button type="button" class="r4u-up-btn" data-track="Upload my resume"><span aria-hidden="true">📄</span>Upload my resume</button>'+
      '<div class="r4u-up-note">Have a resume already? PDF, DOCX, DOC, TXT or a photo — we fill in your details for you.</div>';
    w.querySelector('button').addEventListener('click',function(){ lastBlock=w; var e=w.querySelector('.r4u-up-err'); if(e) e.remove(); picker().click(); });
    return w;
  }
  function init(){
    var targets=[];
    Array.prototype.forEach.call(document.querySelectorAll('a.cta-btn[href="/"]'),function(a){ targets.push(a); });
    Array.prototype.forEach.call(document.querySelectorAll('.bottom-cta a[href="/"]'),function(a){ targets.push(a); });
    if(!targets.length) return;
    css();
    var seen=[];
    targets.forEach(function(a){
      var host=a.parentNode; if(!host||seen.indexOf(host)>=0) return; seen.push(host);   /* one upload button per section */
      var b=block(); if(a.nextSibling) host.insertBefore(b,a.nextSibling); else host.appendChild(b);
    });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
