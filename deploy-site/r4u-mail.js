/* r4u-mail.js — lets the server send the right email to a SIGNED-IN user:
   a welcome after the first sign-in, a reminder if they leave before downloading, and a note if a
   payment doesn't go through. Sends only: which builder step they are on, how complete the resume
   is (a percentage), and whether checkout was opened or paid. Never the resume text.
   The address comes from the verified Google sign-in on the server. Nothing happens when signed out. */
(function(){
  'use strict';
  if(window.__r4uMail) return; window.__r4uMail=1;
  var EP='/.netlify/functions/mail-event';
  var tok=null, tokAt=0, uid=null, lastSent=0, lastStep=null;

  function user(){ var u=window._fbUser; return (u&&u.uid&&typeof u.getIdToken==='function')?u:null; }
  function stepName(){
    var n=0; try{ n=+currentStep||0; }catch(e){}   /* the builder's own step number, 1–8 */
    if(n<=0) return '';
    return n===1?'About you':n===2?'Experience':n>=8?'Download':'Details';
  }
  /* how complete the resume is: the parts a recruiter expects, weighted */
  function pct(){
    var d=null; try{ d=typeof collectData==='function'?collectData():null; }catch(e){}
    if(!d) return -1;
    var has=function(v){ return !!(v&&String(v).trim()); }, p=0;
    if(has(d.firstName)) p+=10; if(has(d.jobTitle)) p+=10;
    if(has(d.email)||has(d.phone)) p+=10; if(has(d.location)) p+=5;
    var ex=(d.experience||[]).filter(function(e){ return e&&(has(e.title)||has(e.company)||has(e.co)); });
    if(ex.length) p+=20; if(ex.some(function(e){ return has(e.desc)||(e.bullets&&e.bullets.length); })) p+=10;
    if((d.education||[]).some(function(e){ return e&&(has(e.degree)||has(e.school)); })) p+=15;
    if((d.skills||[]).length>=3) p+=10; else if((d.skills||[]).length) p+=5;
    if(has(d.summary)||has(d.linkedin)) p+=10;
    return Math.min(100,p);
  }
  function post(ev,t,keep){
    try{ fetch(EP,{method:'POST',headers:{'content-type':'application/json'},keepalive:!!keep,
      body:JSON.stringify({idToken:t,ev:ev,step:stepName(),pct:pct()})}).catch(function(){}); }catch(e){}
  }
  function send(ev,force){
    var u=user(); if(!u) return;
    var now=Date.now();
    if(!force&&now-lastSent<60e3) return;      /* at most one update a minute */
    lastSent=now;
    u.getIdToken().then(function(t){ tok=t; tokAt=Date.now(); post(ev,t,false); }).catch(function(){});
  }
  /* leaving the page: no time to fetch a fresh token, so use the one we have (valid ~1 hour) */
  function leaving(){
    if(!user()||!tok||Date.now()-tokAt>50*60e3) return;
    if(Date.now()-lastSent<15e3) return;
    lastSent=Date.now(); post('seen',tok,true);
  }

  /* sign-in (or already signed in when the page opens) */
  setInterval(function(){
    var u=user(), id=u&&u.uid;
    if(id&&id!==uid){ uid=id; lastStep=stepName(); setTimeout(function(){ send('seen',true); },1500); }
    else if(!id) uid=null;
    if(id){ var s=stepName(); if(s!==lastStep){ lastStep=s; send('seen'); } }   /* moved to another step */
  },2000);
  setInterval(function(){ if(document.visibilityState==='visible') send('seen'); },10*60e3);
  document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='hidden') leaving(); });
  window.addEventListener('pagehide',leaving);

  /* checkout opened */
  document.addEventListener('click',function(e){
    var b=e.target&&e.target.closest&&e.target.closest('#payNowBtn');
    if(b) send('checkout',true);
  },true);
  /* payment succeeded (the site calls markPaid() from Razorpay's success handler) */
  function hookPaid(){
    var f=window.markPaid; if(typeof f!=='function'||f.__r4uMail) return !!(f&&f.__r4uMail);
    var w=function(){ try{ send('paid',true); }catch(e){} return f.apply(this,arguments); };
    w.__r4uMail=1; window.markPaid=w; return true;
  }
  if(!hookPaid()){ var tries=0, iv=setInterval(function(){ if(hookPaid()||++tries>30) clearInterval(iv); },1000); }
})();
