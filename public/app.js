let token = '', sessionId = null;
const api = async (url, options = {}) => {
  const res = await fetch(url, { ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(options.headers || {}) } });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
};
const creds = () => ({ callsign: callsign.value, password: password.value, dzjInviteCode: invite.value });
async function register(){ const data = await api('/api/auth/register',{method:'POST',body:JSON.stringify(creds())}); token=data.token; me.textContent=JSON.stringify(data.user,null,2); load(); }
async function login(){ const data = await api('/api/auth/login',{method:'POST',body:JSON.stringify(creds())}); token=data.token; me.textContent=JSON.stringify(data.user,null,2); load(); }
async function load(){
  const chars = await api('/api/characters'); characters.innerHTML = chars.map(c=>`<div class="card"><b>${c.name}</b><p>${c.bio}</p><p>Suit: ${c.suit_name}</p><p>Claimed: ${c.claimed_by_callsign||'OPEN'}</p><button onclick="claim('${c.id}')">Claim Character</button></div>`).join('');
  const ms = await api('/api/missions'); missions.innerHTML = ms.map(m=>`<div class="card"><b>${m.name}</b><p>${m.briefing}</p><p>${m.status}</p><button onclick="joinMission('${m.id}')">Enter Mission Lobby</button></div>`).join('');
}
async function claim(id){ await api(`/api/characters/${id}/claim`,{method:'POST'}); load(); }
async function joinMission(id){ const data=await api(`/api/missions/${id}/join`,{method:'POST'}); sessionId=data.session.id; }
async function suitUp(){ await api(`/api/missions/${sessionId}/suit-up`,{method:'POST'}); }
async function power(power){ await api(`/api/missions/${sessionId}/powers`,{method:'POST',body:JSON.stringify({power})}); }
async function dzj(){ document.getElementById('dzj').textContent=JSON.stringify(await api('/api/dzj/control'),null,2); }
const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`); ws.onmessage = (msg) => { events.textContent = `${msg.data}\n${events.textContent}`; };
