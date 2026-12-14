const $ = s => document.querySelector(s);
async function request(url, options={}) {
  const res = await fetch(url, { ...options, headers: { "Content-Type":"application/json", ...(options.headers||{}) }});
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(data.error || "Request gagal.");
  return data;
}
function showApp(loggedIn) { $("#loginView").hidden=loggedIn; $("#appView").hidden=!loggedIn; if(loggedIn) load(); }
async function boot(){try{const s=await request("/api/session");showApp(s.loggedIn)}catch(e){$("#loginError").textContent=e.message}}
$("#loginForm").addEventListener("submit",async e=>{e.preventDefault();$("#loginError").textContent="";const f=new FormData(e.target);try{await request("/api/login",{method:"POST",body:JSON.stringify(Object.fromEntries(f))});e.target.reset();showApp(true)}catch(err){$("#loginError").textContent=err.message}});
$("#logout").addEventListener("click",async()=>{await request("/api/logout",{method:"POST"});showApp(false)});
$("#refresh").addEventListener("click",load);
$("#addForm").addEventListener("submit",async e=>{e.preventDefault();$("#addError").textContent="";const f=new FormData(e.target);try{await request("/api/games",{method:"POST",body:JSON.stringify(Object.fromEntries(f))});e.target.reset();await load()}catch(err){$("#addError").textContent=err.message}});
async function load(){try{const d=await request("/api/dashboard");$("#total").textContent=d.total;$("#active").textContent=d.active;$("#empty").hidden=d.games.length>0;$("#games").innerHTML=d.games.map(g=>`<tr><td>${esc(g.game_name)}</td><td>${esc(g.universe_id)}</td><td><span class="pill ${g.enabled?"on":"off"}">${g.enabled?"AUTHORIZED":"BLOCKED"}</span></td><td><div class="actions"><button class="secondary" data-toggle="${esc(g.universe_id)}" data-enabled="${!g.enabled}">${g.enabled?"BLOCK":"ENABLE"}</button><button class="secondary" data-delete="${esc(g.universe_id)}">DELETE</button></div></td></tr>`).join("");$("#logs").innerHTML=d.logs.length?d.logs.map(l=>`<div class="log"><span>${esc(l.action)} ${l.universe_id? "· "+esc(l.universe_id):""}</span><span>${esc(l.created_at)}</span></div>`).join(""):'<p class="muted">Belum ada aktivitas.</p>';}catch(e){if(e.message.includes("login"))showApp(false);else alert(e.message)}}
$("#games").addEventListener("click",async e=>{const t=e.target.closest("[data-toggle]");const d=e.target.closest("[data-delete]");try{if(t)await request("/api/games/"+t.dataset.toggle,{method:"PATCH",body:JSON.stringify({enabled:t.dataset.enabled==="true"})});if(d&&confirm("Hapus game ini dari whitelist?"))await request("/api/games/"+d.dataset.delete,{method:"DELETE"});await load()}catch(err){alert(err.message)}});
function esc(v){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
boot();