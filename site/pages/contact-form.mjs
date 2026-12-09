// The contact page's form (migration 076): three short screens, then Send.
//   1. Family or Business
//   2. What it is about: that stream's topics, and Other
//   3. A message (needed only for Other) and a WhatsApp number to reply on
// It posts to the `contact` Edge Function with the project's public key, as
// the share page does; the function checks everything again
// (_shared/contact.ts, the one list of topics and the same rules).
//
// The page stays plain HTML without it: the form is drawn hidden and the
// script shows it, so a browser without scripts sees the email address and
// nothing broken. Each choice is a button (Enter and Space choose it, and
// it moves on), each screen's question takes the focus, and Back keeps
// what was chosen. A business gets the business's teal.

import { CONTACT_MESSAGE_MAX, CONTACT_STREAMS, CONTACT_TOPICS } from '../../supabase/functions/_shared/contact.ts';
import { esc, icon } from '../lib/html.mjs';

function option(attr, value, o) {
  return `<button type="button" class="cf-opt" ${attr}="${esc(value)}">
<span class="icon-box">${icon(o.icon, 18)}</span>
<span class="cf-opt-text"><span class="label">${esc(o.label)}</span><span class="caption">${esc(o.hint)}</span></span>
${icon('chevron-right', 18)}
</button>`;
}

function back() {
  return `<button type="button" class="cf-back">${icon('arrow-left', 16)}<span>Back</span></button>`;
}

const SCRIPT = `<script>(function(){
var root=document.getElementById('contact-form');if(!root||!window.fetch||!root.dataset.endpoint)return;
root.hidden=false;
var form=root.querySelector('form'),st={stream:null,topic:null,label:'',other:false};
var steps=root.querySelectorAll('.cf-step'),count=root.querySelector('[data-cf-count]'),bars=root.querySelectorAll('.cf-bar span');
var msg=form.querySelector('#cf-message'),wa=form.querySelector('#cf-whatsapp'),send=form.querySelector('.cf-send'),status=form.querySelector('.cf-status');
function q(sel){return root.querySelectorAll(sel)}
function show(n,focus){
  for(var i=0;i<steps.length;i++)steps[i].hidden=steps[i].getAttribute('data-step')!==String(n);
  var k=n==='done'?3:n;count.textContent=n==='done'?'Sent':'Step '+n+' of 3';
  for(var j=0;j<bars.length;j++)bars[j].className=j<k?'on':'';
  if(focus){var h=root.querySelector('.cf-step[data-step="'+n+'"] .cf-q');if(h)h.focus();}
}
function crumbs(){
  var s=st.stream==='business'?'Business':'Family';
  var c=q('[data-cf-chosen]');for(var i=0;i<c.length;i++)c[i].textContent=c[i].getAttribute('data-cf-chosen')==='2'?s:s+' \\u203a '+st.label;
}
function err(field,text){
  var e=form.querySelector('#cf-'+field+'-err'),f=form.querySelector('#cf-'+field);
  if(!e)return;e.textContent=text||'';e.hidden=!text;if(f){if(text)f.setAttribute('aria-invalid','true');else f.removeAttribute('aria-invalid');}
}
function clearErrs(){err('message');err('whatsapp');status.textContent='';}
var sb=q('[data-stream]');for(var i=0;i<sb.length;i++)sb[i].addEventListener('click',function(){
  st.stream=this.getAttribute('data-stream');root.classList.toggle('cf-business',st.stream==='business');
  var g=q('[data-topics]');for(var j=0;j<g.length;j++)g[j].hidden=g[j].getAttribute('data-topics')!==st.stream;
  crumbs();show(2,true);
});
var tb=q('[data-topic]');for(var t=0;t<tb.length;t++)tb[t].addEventListener('click',function(){
  st.topic=this.getAttribute('data-topic');st.label=this.querySelector('.label').textContent;st.other=st.topic==='other';
  form.querySelector('[data-cf-optional]').hidden=st.other;crumbs();clearErrs();show(3,true);
});
var bk=q('.cf-back');for(var b=0;b<bk.length;b++)bk[b].addEventListener('click',function(){
  var n=this.closest('.cf-step').getAttribute('data-step');show(n==='3'?2:1,true);
});
root.querySelector('.cf-again').addEventListener('click',function(){
  form.reset();st={stream:null,topic:null,label:'',other:false};root.classList.remove('cf-business');clearErrs();show(1,true);
});
form.addEventListener('submit',function(e){
  e.preventDefault();clearErrs();
  if(st.other&&!msg.value.trim()){err('message','Tell us a little about it.');msg.focus();return;}
  if(!wa.value.trim()){err('whatsapp','Enter your WhatsApp number.');wa.focus();return;}
  send.disabled=true;send.querySelector('span').textContent='Sending\\u2026';
  var key=root.dataset.key;
  fetch(root.dataset.endpoint,{method:'POST',headers:{'Content-Type':'application/json',apikey:key,Authorization:'Bearer '+key},
    body:JSON.stringify({stream:st.stream,topic:st.topic,message:msg.value,whatsapp:wa.value,company_site:form.querySelector('[name=company_site]').value})})
  .then(function(r){return r.json().catch(function(){return{}}).then(function(b){return{ok:r.ok,b:b}})})
  .then(function(res){
    if(res.ok){show('done',true);return;}
    var b=res.b||{};
    if(b.field==='message'||b.field==='whatsapp'){err(b.field,b.error);form.querySelector('#cf-'+b.field).focus();}
    else if(b.field){show(b.field==='stream'?1:2,true);}
    else status.textContent=b.error||"Couldn't send that. Please try again.";
  })
  .catch(function(){status.textContent="Couldn't send that. Check your connection and try again.";})
  .then(function(){send.disabled=false;send.querySelector('span').textContent='Send';});
});
})();</script>`;

/**
 * The form, or nothing when this build has no project to send to (a local
 * preview without .env).
 */
export function contactForm({ endpoint, publicKey, replyWorkingDays }) {
  if (!endpoint || !publicKey) return '';
  const topics = Object.entries(CONTACT_TOPICS)
    .map(([stream, list], i) => `<div class="cf-options" data-topics="${stream}"${i ? ' hidden' : ''}>${list.map((t) => option('data-topic', t.id, t)).join('\n')}</div>`)
    .join('\n');
  return `<section class="cf" id="contact-form" aria-labelledby="cf-title" hidden data-endpoint="${esc(endpoint)}" data-key="${esc(publicKey)}">
<div class="card cf-card">
<div class="cf-top">
<h2 class="heading" id="cf-title">Send us a message</h2>
<p class="caption" data-cf-count aria-live="polite">Step 1 of 3</p>
</div>
<div class="cf-bar" aria-hidden="true"><span class="on"></span><span></span><span></span></div>
<form novalidate>
<div class="cf-step" data-step="1">
<h3 class="cf-q" tabindex="-1">What is it about?</h3>
<div class="cf-options cf-two">${CONTACT_STREAMS.map((s) => option('data-stream', s.id, s)).join('\n')}</div>
</div>
<div class="cf-step" data-step="2" hidden>
<div class="cf-nav">${back()}<span class="caption" data-cf-chosen="2"></span></div>
<h3 class="cf-q" tabindex="-1">What can we help with?</h3>
${topics}
</div>
<div class="cf-step" data-step="3" hidden>
<div class="cf-nav">${back()}<span class="caption" data-cf-chosen="3"></span></div>
<h3 class="cf-q" tabindex="-1">Anything to add?</h3>
<div class="cf-field">
<label class="label" for="cf-message">Your message <span class="cf-optional" data-cf-optional>(optional)</span></label>
<textarea id="cf-message" rows="4" maxlength="${CONTACT_MESSAGE_MAX}" placeholder="What happened, or what you'd like to know"></textarea>
<p class="cf-err" id="cf-message-err" role="alert" hidden></p>
</div>
<div class="cf-field">
<label class="label" for="cf-whatsapp">Your WhatsApp number</label>
<input id="cf-whatsapp" type="tel" inputmode="tel" autocomplete="tel" placeholder="98765 43210" aria-describedby="cf-whatsapp-hint">
<p class="caption" id="cf-whatsapp-hint">We reply on WhatsApp within ${replyWorkingDays} working days, and use it only for that. Indian numbers need no +91.</p>
<p class="cf-err" id="cf-whatsapp-err" role="alert" hidden></p>
</div>
<div class="cf-trap" aria-hidden="true"><label>Leave this empty <input name="company_site" tabindex="-1" autocomplete="off"></label></div>
<button type="submit" class="btn btn-primary btn-block cf-send">${icon('send', 18)}<span>Send</span></button>
<p class="cf-status caption" role="status"></p>
</div>
<div class="cf-step cf-done" data-step="done" hidden>
<span class="cf-done-icon">${icon('check-circle', 32)}</span>
<h3 class="cf-q" tabindex="-1">Thanks, we've got it</h3>
<p class="caption">We'll reply on WhatsApp within ${replyWorkingDays} working days.</p>
<button type="button" class="btn btn-secondary cf-again">Send another</button>
</div>
</form>
</div>
</section>
${SCRIPT}`;
}
