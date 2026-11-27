// Cookie Kingdom — configure these two values from your Supabase project.
const SUPABASE_URL = "https://https://npjoawnnnvrfibjgerqy.supabase.co/";
const SUPABASE_ANON_KEY = "sb_publishable_6zr26hgVBY4eEu6hI92-nA_FdpATxs1";
const configured = !SUPABASE_URL.includes("YOUR_PROJECT") && !SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");
const db = configured ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const $ = id => document.getElementById(id);
const upgrades = [
 {id:"cursor",name:"Magic Cursor",icon:"🖱️",desc:"A tiny helper that clicks for you.",base:15,cps:0.2},
 {id:"grandma",name:"Cookie Grandma",icon:"👵",desc:"Grandma knows the secret recipe.",base:100,cps:1},
 {id:"farm",name:"Cookie Farm",icon:"🌾",desc:"Fresh ingredients, endless batches.",base:500,cps:5},
 {id:"bakery",name:"Royal Bakery",icon:"🏰",desc:"A whole bakery working overtime.",base:2500,cps:20},
 {id:"factory",name:"Cookie Factory",icon:"🏭",desc:"Industrial-scale deliciousness.",base:12000,cps:90},
 {id:"portal",name:"Sugar Portal",icon:"🌀",desc:"Cookies from another dimension.",base:75000,cps:400}
];
const achievements=[
 {name:"First Crumb",icon:"🍪",desc:"Bake your very first cookie.",test:s=>s.total>=1},
 {name:"Getting Clicky",icon:"👆",desc:"Click the cookie 25 times.",test:s=>s.clicks>=25},
 {name:"Cookie Collector",icon:"🧺",desc:"Bake 1,000 cookies in total.",test:s=>s.total>=1000},
 {name:"Little Business",icon:"🛒",desc:"Buy your first upgrade.",test:s=>ownedCount(s)>=1},
 {name:"Cookie Tycoon",icon:"💰",desc:"Bake 100,000 cookies in total.",test:s=>s.total>=100000},
 {name:"Factory Owner",icon:"🏭",desc:"Own 10 upgrades.",test:s=>ownedCount(s)>=10}
];
let user=null, profile=null, state=defaultState(), tab="login", saveTimer=null, lastTick=Date.now(), settings={sound:true,compact:true};
function defaultState(){return {cookies:0,total:0,high:0,clicks:0,owned:{},perClick:1};}
function ownedCount(s){return Object.values(s.owned||{}).reduce((a,b)=>a+b,0)}
function fmt(n){if(settings.compact&&n>=1e9)return (n/1e9).toFixed(2)+"B";if(settings.compact&&n>=1e6)return (n/1e6).toFixed(2)+"M";if(settings.compact&&n>=1e3)return (n/1e3).toFixed(1)+"K";return Math.floor(n).toLocaleString()}
function cps(){return upgrades.reduce((v,u)=>v+(state.owned[u.id]||0)*u.cps,0)}
function price(u){return Math.floor(u.base*Math.pow(1.17,state.owned[u.id]||0))}
function toast(msg){$("toast").textContent=msg;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2300)}
function showAuth(){ $("auth-screen").classList.remove("hidden");$("game-screen").classList.add("hidden"); }
function showGame(){ $("auth-screen").classList.add("hidden");$("game-screen").classList.remove("hidden");$("player-name").textContent=profile?.username||user.email?.split("@")[0]||"Baker"; }
function setAuthTab(next){tab=next;document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));$("email-label").classList.toggle("hidden",tab!=="signup");$("auth-email").required=tab==="signup";$("auth-submit").innerHTML=tab==="login"?'Enter the kingdom <span>→</span>':'Create my kingdom <span>→</span>';$("auth-message").textContent="";}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>setAuthTab(b.dataset.tab)));
$("auth-form").addEventListener("submit",async e=>{
 e.preventDefault();if(!db){$("auth-message").textContent="First connect your Supabase project. See SETUP.md in the project folder.";return;}
 const username=$("auth-username").value.trim(),password=$("auth-password").value,email=$("auth-email").value.trim();
 $("auth-submit").disabled=true;$("auth-message").textContent="One moment...";
 try{
  if(tab==="signup"){
   const {data,error}=await db.auth.signUp({email,password,options:{data:{username}}});if(error)throw error;
   if(data.session){await startGame(data.user);}else{$("auth-message").textContent="Account created! Check your email to confirm, then log in.";}
  }else{
   // The server resolves the username privately; it never exposes the account email.
   const {data,error}=await db.functions.invoke("username-login",{body:{username,password}});
   if(error)throw error;if(data?.error)throw new Error(data.error);
   const {data:sessionData,error:setError}=await db.auth.setSession(data.session);if(setError)throw setError;
   await startGame(sessionData.user);
  }
 }catch(err){$("auth-message").textContent=err.message||"Something went wrong.";}finally{$("auth-submit").disabled=false;}
});
async function startGame(authUser){
 user=authUser;
 const {data:p,error:pe}=await db.from("profiles").select("*").eq("id",user.id).single();if(pe)throw pe;profile=p;
 const {data:g,error:ge}=await db.from("game_state").select("*").eq("user_id",user.id).single();if(ge)throw ge;
 state={...defaultState(),cookies:Number(g.cookies),total:Number(g.total_cookies),high:Number(g.high_score),clicks:Number(g.clicks),owned:g.owned_upgrades||{},perClick:1};
 const {data:roles}=await db.from("user_roles").select("role").eq("user_id",user.id);
 const roleNames=(roles||[]).map(x=>x.role);
 $("dev-nav").classList.toggle("hidden",!roleNames.includes("developer")&&!roleNames.includes("admin"));
 $("admin-nav").classList.toggle("hidden",!roleNames.includes("admin"));
 showGame();render();loadLeaderboard();setInterval(tick,1000);setInterval(saveGame,12000);
}
async function saveGame(){
 if(!user||!db)return;
 state.high=Math.max(state.high,state.total);
 const {error}=await db.from("game_state").upsert({user_id:user.id,cookies:Math.floor(state.cookies),total_cookies:Math.floor(state.total),high_score:Math.floor(state.high),clicks:state.clicks,owned_upgrades:state.owned,updated_at:new Date().toISOString()},{onConflict:"user_id"});
 if(error)console.warn("Save failed",error.message);
}
function tick(){if(!user)return;const now=Date.now(),elapsed=Math.min((now-lastTick)/1000,3);lastTick=now;const gain=cps()*elapsed;if(gain>0){state.cookies+=gain;state.total+=gain;state.high=Math.max(state.high,state.total);}renderStats();}
function clickCookie(){
 state.cookies+=state.perClick;state.total+=state.perClick;state.clicks++;state.high=Math.max(state.high,state.total);
 const el=document.createElement("span");el.className="float-text";el.textContent="+"+fmt(state.perClick);el.style.left=(43+Math.random()*20)+"%";el.style.top=(40+Math.random()*20)+"%";$("float-layer").appendChild(el);setTimeout(()=>el.remove(),850);
 if(settings.sound){try{const c=new AudioContext(),o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);o.frequency.value=520;g.gain.value=.035;o.start();o.stop(c.currentTime+.045);}catch{}}
 render();scheduleSave();
}
$("big-cookie").addEventListener("click",clickCookie);
$("golden-cookie").addEventListener("click",()=>{const bonus=Math.max(25,Math.floor((cps()*60+state.perClick*25)*2));state.cookies+=bonus;state.total+=bonus;state.high=Math.max(state.high,state.total);toast("Lucky bake! +"+fmt(bonus)+" cookies");render();scheduleSave();});
function buy(id){const u=upgrades.find(x=>x.id===id),cost=price(u);if(state.cookies<cost)return;state.cookies-=cost;state.owned[id]=(state.owned[id]||0)+1;toast(u.name+" purchased!");render();scheduleSave();}
function renderStats(){
 $("cookie-total").textContent=fmt(state.cookies);$("cps-total").textContent=fmt(cps());$("click-total").textContent=fmt(state.clicks);$("high-total").textContent=fmt(state.high);$("per-click").textContent="+"+fmt(state.perClick)+" 🍪";
 const milestones=[100,1000,10000,100000,1000000],next=milestones.find(x=>state.total<x)||milestones[milestones.length-1]*10,prev=milestones[milestones.indexOf(next)-1]||0;
 $("milestone-label").textContent=fmt(next)+" cookies";$("milestone-progress").style.width=Math.min(100,((state.total-prev)/(next-prev))*100)+"%";$("milestone-hint").textContent=fmt(Math.max(0,next-state.total))+" more cookies to your next milestone.";
 $("quest-clicks").textContent=Math.min(25,state.clicks)+"/25";$("quest-upgrades").textContent=Math.min(3,ownedCount(state))+"/3";
 const rank=state.total>=100000?"Cookie Royalty":state.total>=10000?"Master Baker":state.total>=1000?"Rising Baker":"Rookie Baker";$("rank-name").textContent=rank;
}
function renderUpgrades(){
 $("upgrade-list").innerHTML=upgrades.map(u=>{const cost=price(u),owned=state.owned[u.id]||0;return `<article class="upgrade-card"><div class="upgrade-icon">${u.icon}</div><div class="upgrade-info"><h4>${u.name} <span class="muted">×${owned}</span></h4><p>${u.desc}</p><small>+${u.cps} cookies / sec</small></div><button class="buy-btn" data-buy="${u.id}" ${state.cookies<cost?"disabled":""}>🍪 ${fmt(cost)}</button></article>`}).join("");
 document.querySelectorAll("[data-buy]").forEach(b=>b.addEventListener("click",()=>buy(b.dataset.buy)));
}
function renderAchievements(){$("achievement-list").innerHTML=achievements.map(a=>{const ok=a.test(state);return `<article class="achievement ${ok?"unlocked":""}"><span>${a.icon}</span><div><b>${a.name} ${ok?"✓":""}</b><p>${a.desc}</p></div></article>`}).join("")}
function render(){renderStats();renderUpgrades();renderAchievements();}
function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(saveGame,1800)}
async function loadLeaderboard(){
 const {data,error}=await db.from("leaderboard").select("username,high_score").order("high_score",{ascending:false}).limit(20);
 if(error){$("leaderboard-list").innerHTML='<p class="muted pad">Leaderboard is unavailable right now.</p>';return;}
 $("leaderboard-list").innerHTML=data.map((r,i)=>`<div class="leader-row"><span class="rank-number">${["🥇","🥈","🥉"][i]||"#"+(i+1)}</span><b>${escapeHtml(r.username)}</b><span class="score">${fmt(r.high_score)} 🍪</span></div>`).join("")||'<p class="muted pad">No bakers yet. Be the first!</p>';
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function navigate(page){
 document.querySelectorAll(".page").forEach(p=>p.classList.add("hidden"));$("page-"+page).classList.remove("hidden");
 document.querySelectorAll(".nav-item[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
 const titles={bakery:["The Royal Bakery","A kingdom is built one cookie at a time."],upgrades:["Upgrade shop","Invest in your future cookie empire."],achievements:["Hall of fame","Every great baker starts somewhere."],leaderboard:["Kingdom leaderboard","The top bakers in this kingdom."],dev:["Developer studio","A peek behind the oven door."],admin:["Kingdom control room","Manage accounts and game records."]};
 $("page-title").textContent=titles[page][0];$("page-subtitle").textContent=titles[page][1];
 if(page==="leaderboard")loadLeaderboard();if(page==="dev")loadDevStats();if(page==="admin")loadAdminUsers();
}
document.querySelectorAll(".nav-item[data-page]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.page)));
$("dev-nav").addEventListener("click",()=>navigate("dev"));$("admin-nav").addEventListener("click",()=>navigate("admin"));
$("settings-open").addEventListener("click",openSettings);$("settings-side").addEventListener("click",openSettings);
function openSettings(){$("settings-username").value=profile.username;$("sound-toggle").checked=settings.sound;$("compact-toggle").checked=settings.compact;$("settings-modal").classList.remove("hidden")}
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.close).classList.add("hidden")));
$("save-settings").addEventListener("click",async()=>{
 const username=$("settings-username").value.trim();if(username.length<3){$("settings-message").textContent="Username must be at least 3 characters.";return;}
 const {error}=await db.from("profiles").update({username}).eq("id",user.id);if(error){$("settings-message").textContent=error.message;return;}
 profile.username=username;settings.sound=$("sound-toggle").checked;settings.compact=$("compact-toggle").checked;$("player-name").textContent=username;$("settings-modal").classList.add("hidden");render();toast("Settings saved!");
});
async function loadDevStats(){
 const {data,error}=await db.from("leaderboard").select("high_score");if(error)return;
 $("dev-users").textContent=fmt(data.length);$("dev-cookies").textContent=fmt(data.reduce((a,b)=>a+Number(b.high_score||0),0));$("dev-top").textContent=fmt(Math.max(0,...data.map(x=>Number(x.high_score||0))));
}
$("refresh-stats").addEventListener("click",loadDevStats);
async function adminCall(action,payload={}){
 const {data:{session}}=await db.auth.getSession();const {data,error}=await db.functions.invoke("admin-action",{body:{action,...payload},headers:{Authorization:"Bearer "+session.access_token}});
 if(error)throw error; if(data?.error)throw new Error(data.error);return data;
}
async function loadAdminUsers(){
 $("admin-users").innerHTML='<p class="muted pad">Loading accounts...</p>';
 try{const data=await adminCall("list");renderAdminUsers(data.users||[]);}catch(e){$("admin-users").innerHTML=`<p class="message pad">${escapeHtml(e.message)}</p>`;}
}
function renderAdminUsers(users){
 const q=$("user-search").value.toLowerCase();const filtered=users.filter(u=>(u.username||"").toLowerCase().includes(q)||(u.email||"").toLowerCase().includes(q));
 $("admin-users").innerHTML=filtered.map(u=>`<div class="admin-user-row"><div><b>${escapeHtml(u.username||"Unknown")}</b><div class="muted">${escapeHtml(u.email||"")}</div></div><span>${fmt(u.cookies||0)}</span><span>${fmt(u.high_score||0)}</span><span><button class="small-action" data-edit="${u.id}">Edit</button><button class="small-action danger" data-delete="${u.id}">Delete</button></span></div>`).join("")||'<p class="muted pad">No matching accounts.</p>';
 document.querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",()=>{const u=users.find(x=>x.id===b.dataset.edit);$("edit-user-id").value=u.id;$("edit-username").value=u.username||"";$("edit-cookies").value=u.cookies||0;$("edit-high").value=u.high_score||0;$("edit-modal").classList.remove("hidden")}));
 document.querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",async()=>{if(!confirm("Permanently delete this account and its game data? This cannot be undone."))return;try{await adminCall("delete",{user_id:b.dataset.delete});toast("Account deleted.");loadAdminUsers();}catch(e){toast(e.message)}}));
}
$("load-users").addEventListener("click",loadAdminUsers);$("user-search").addEventListener("input",loadAdminUsers);
$("save-user").addEventListener("click",async()=>{
 const user_id=$("edit-user-id").value,username=$("edit-username").value.trim(),cookies=Number($("edit-cookies").value),high_score=Number($("edit-high").value);
 if(username.length<3||!Number.isFinite(cookies)||!Number.isFinite(high_score)||cookies<0||high_score<0){$("edit-message").textContent="Enter a valid username and non-negative scores.";return;}
 try{await adminCall("edit",{user_id,username,cookies,high_score});$("edit-modal").classList.add("hidden");toast("Account updated.");loadAdminUsers();}catch(e){$("edit-message").textContent=e.message;}
});
$("logout").addEventListener("click",async()=>{await saveGame();await db.auth.signOut();user=null;profile=null;showAuth();});
(async()=>{
 if(!configured){showAuth();$("auth-message").textContent="Connect Supabase to enable accounts. Follow SETUP.md.";return;}
 const {data:{session}}=await db.auth.getSession();if(session){try{await startGame(session.user)}catch(e){console.error(e);await db.auth.signOut();showAuth();}}
 db.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT")showAuth();});
})();
