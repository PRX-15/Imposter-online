"use client";
import {useEffect,useMemo,useState} from "react";
import {io,type Socket} from "socket.io-client";
import {DEFAULT_SETTINGS,imposterLimitForPlayers,type GamePhase,type GameSettings,type Player,type PrivateRole,type VoteResult} from "@imposter/game-engine";
type Room={id:string;code:string;status:"lobby"|"playing"|"finished";phase:GamePhase;hostPlayerId:string;settings:GameSettings;players:Player[];voteCount:number;votingRound:number;tieCount:number;pendingTieCandidates:string[];matchScores:Record<string,number>;outcome:"civilians"|"imposters"|null;remainingImposters:number};
type Ack<T=unknown>={ok:boolean;error?:string}&T;
type ChatEntry={playerId:string;name:string;message:string;at:number};
type SavedPreferences={nickname:string};
const API_URL=process.env.NEXT_PUBLIC_GAME_SERVER_URL??"http://localhost:4000";
const SESSION_KEY="imposter-online-session";
const DEFAULTS:GameSettings={...DEFAULT_SETTINGS,mode:"classic",anonymousVoting:true,discussionSeconds:180,votingSeconds:120,allowLateJoin:false};
function timerDefaults(playerCount:number){return playerCount<=5?{discussion:90,voting:45}:playerCount<=10?{discussion:180,voting:90}:playerCount<=15?{discussion:240,voting:120}:{discussion:300,voting:180};}


export default function HomePage(){
 const [screen,setScreen]=useState<"home"|"lobby"|"game">("home");
 const [socket,setSocket]=useState<Socket|null>(null),[connected,setConnected]=useState(false);
 const [nickname,setNickname]=useState(""),[joinCode,setJoinCode]=useState("");
 const [capacity,setCapacity]=useState(10),[imposters,setImposters]=useState(1);
 const [mode,setMode]=useState<"classic"|"text">("classic");
 const [discussionSeconds,setDiscussionSeconds]=useState(180),[votingSeconds,setVotingSeconds]=useState(120),[anonymousVoting,setAnonymousVoting]=useState(true);
 const [room,setRoom]=useState<Room|null>(null),[playerId,setPlayerId]=useState(""),[privateRole,setPrivateRole]=useState<PrivateRole|null>(null);
 const [target,setTarget]=useState(""),[hasVoted,setHasVoted]=useState(false),[result,setResult]=useState<VoteResult|null>(null);
 const [error,setError]=useState(""),[timeLeft,setTimeLeft]=useState<number|null>(null),[chat,setChat]=useState<ChatEntry[]>([]),[message,setMessage]=useState("");
 const [timerKey,setTimerKey]=useState("");
 const [revoteCandidates,setRevoteCandidates]=useState<string[]>([]);
 const [serverDeadline,setServerDeadline]=useState<number|null>(null);
 const isHost=!!room&&room.hostPlayerId===playerId;
 const eligible=useMemo(()=>room?.players.filter(p=>!p.eliminated)??[],[room]);
 useEffect(()=>{
  if(!room||!isHost)return;
  setCapacity(room.settings.maxPlayers);setImposters(room.settings.imposterCount);
  setMode(room.settings.mode??"classic");setDiscussionSeconds(room.settings.discussionSeconds);
  setVotingSeconds(room.settings.votingSeconds??0);setAnonymousVoting(room.settings.anonymousVoting??false);
 },[room?.id,room?.hostPlayerId,room?.settings,isHost]);
 useEffect(()=>{
  const client=io(API_URL,{transports:["websocket","polling"],autoConnect:false});setSocket(client);
  client.on("connect",()=>setConnected(true));client.on("disconnect",()=>setConnected(false));
  client.on("connect_error",()=>setError("Cannot connect to the game server. Verify the server URL."));
  client.on("room:updated",(snapshot:Room)=>setRoom(snapshot));
  client.on("game:started",(snapshot:Room)=>{setRoom(snapshot);setScreen("game");});
  client.on("game:roleAssigned",(role:PrivateRole)=>setPrivateRole(role));
  client.on("game:phaseChanged",(snapshot:Room)=>{setRoom(snapshot);setHasVoted(false);setTarget("");if(snapshot.phase!=="results"&&snapshot.phase!=="finished")setResult(null);if(snapshot.phase==="results"||snapshot.phase==="finished")setRevoteCandidates([]);if(snapshot.phase==="reveal"){setPrivateRole(null);setChat([]);}if(snapshot.phase==="lobby"){setScreen("lobby");setPrivateRole(null);setResult(null);setChat([]);setMessage("");setRevoteCandidates([]);setServerDeadline(null);}if(snapshot.phase==="discussion"){setRevoteCandidates([]);setMessage("");}});
  client.on("game:results",(vote:VoteResult)=>setResult(vote));
  client.on("game:timer",(timer:{phase:GamePhase;deadline:number})=>setServerDeadline(timer.deadline));
  client.on("game:phaseChanged",()=>setServerDeadline(null));
  client.on("game:revote",(payload:{candidates:string[]})=>{setRevoteCandidates(payload.candidates);setHasVoted(false);setTarget("");setError("Tie detected. Vote again; only tied candidates are eligible.");});
  client.on("chat:message",(entry:ChatEntry)=>setChat(list=>[...list,entry].slice(-100)));
  client.on("room:kicked",()=>{setRoom(null);setScreen("home");setError("You were removed from this room by the host.");});
  client.connect();
  try{const saved=window.localStorage.getItem(SESSION_KEY);if(saved){const old=JSON.parse(saved) as SavedPreferences;setNickname(old.nickname);}}
  catch{window.localStorage.removeItem(SESSION_KEY);}
  return()=>{client.disconnect();};
 },[]);
 useEffect(()=>{
  if(!room||(room.phase!=="discussion"&&room.phase!=="voting")){setTimeLeft(null);setTimerKey("");return;}
  const duration=room.phase==="discussion"?room.settings.discussionSeconds:(room.settings.votingSeconds??0);
  const key=room.phase+":"+room.votingRound+":"+room.tieCount+":"+duration;
  if(duration<=0||!serverDeadline){setTimeLeft(null);setTimerKey(key);return;}
  const update=()=>setTimeLeft(Math.max(0,Math.ceil((serverDeadline-Date.now())/1000)));
  update();const timer=window.setInterval(update,500);return()=>window.clearInterval(timer);
 },[room?.phase,room?.votingRound,room?.tieCount,room?.settings.discussionSeconds,room?.settings.votingSeconds,serverDeadline]);
 function storeNickname(){window.localStorage.setItem(SESSION_KEY,JSON.stringify({nickname:nickname.trim()} satisfies SavedPreferences));}
 function emit<T>(event:string,payload:unknown):Promise<Ack<T>>{return new Promise(resolve=>{if(!socket?.connected){resolve({ok:false,error:"Not connected to server."} as Ack<T>);return;}socket.emit(event,payload,(response:Ack<T>)=>resolve(response));});}
 async function createRoom(){try{if(!nickname.trim())throw new Error("Enter your nickname.");const settings={...DEFAULTS,maxPlayers:capacity,imposterCount:imposters,mode,discussionSeconds,votingSeconds,anonymousVoting};const r=await emit<{roomCode:string;playerId:string;snapshot:Room}>("room:create",{nickname,settings});if(!r.ok)throw new Error(r.error??"Room creation failed.");storeNickname();setPlayerId(r.playerId);setRoom(r.snapshot);setError("");setScreen("lobby");}catch(e){setError(e instanceof Error?e.message:"Room creation failed.");}}
 async function joinRoom(){try{if(!nickname.trim()||!joinCode.trim())throw new Error("Enter nickname and room code.");const r=await emit<{playerId:string;snapshot:Room}>("room:join",{nickname,code:joinCode});if(!r.ok)throw new Error(r.error??"Could not join room.");storeNickname();setPlayerId(r.playerId);setRoom(r.snapshot);setError("");setScreen("lobby");}catch(e){setError(e instanceof Error?e.message:"Could not join room.");}}
 async function phase(next:GamePhase){if(!room)return;const r=await emit<{snapshot:Room}>("game:phase",{code:room.code,playerId,phase:next});if(!r.ok)setError(r.error??"Phase transition failed.");else{setRoom(r.snapshot);if(next==="discussion"){setResult(null);setHasVoted(false);setTarget("");setRevoteCandidates([]);setServerDeadline(null);}if(next==="lobby"){setScreen("lobby");setPrivateRole(null);setResult(null);setChat([]);setHasVoted(false);setTarget("");setServerDeadline(null);}if(next==="reveal"){setResult(null);const role=await emit<{role:PrivateRole}>("game:role",{code:room.code,playerId});if(role.ok&&role.role)setPrivateRole(role.role);}}}
 async function start(){if(!room)return;const r=await emit<{snapshot:Room}>("game:start",{code:room.code,playerId});if(!r.ok)setError(r.error??"Could not start.");else{setRoom(r.snapshot);setPrivateRole(null);setResult(null);setHasVoted(false);setTarget("");setChat([]);setRevoteCandidates([]);setServerDeadline(null);setScreen("game");}}
 async function vote(){if(!room||!target)return;const r=await emit("game:vote",{code:room.code,voterId:playerId,targetId:target});if(!r.ok)setError(r.error??"Vote rejected.");else{setHasVoted(true);setTarget("");}}
 async function updateSettings(){if(!room)return;const settings={...room.settings,maxPlayers:capacity,imposterCount:imposters,mode,discussionSeconds,votingSeconds,anonymousVoting};const r=await emit<{snapshot:Room}>("room:settings",{code:room.code,playerId,settings});if(!r.ok)setError(r.error??"Settings update failed.");else setRoom(r.snapshot);}
 async function kick(id:string){if(!room)return;const r=await emit("room:kick",{code:room.code,playerId,targetPlayerId:id});if(!r.ok)setError(r.error??"Could not kick player.");}
 async function leave(){socket?.disconnect();window.localStorage.removeItem(SESSION_KEY);setRoom(null);setPlayerId("");setPrivateRole(null);setResult(null);setHasVoted(false);setTarget("");setChat([]);setMessage("");setRevoteCandidates([]);setServerDeadline(null);setTimeLeft(null);setScreen("home");setError("");}
 async function sendMessage(){if(!room||!message.trim())return;const cleaned=message.trim();const r=await emit("chat:send",{code:room.code,playerId,message:cleaned});if(!r.ok)setError(r.error??"Message rejected.");else setMessage("");}
 return <main className="shell">
  <header className="topbar"><button className="brand" onClick={()=>void leave()}>◈ IMPOSTER ONLINE</button><span className="pill">{connected?"● CONNECTED":"○ CONNECTING"}</span></header>
  {screen==="home"&&<><section className="hero"><div className="eyebrow">ONLINE SOCIAL DEDUCTION</div><h1>Find the <span className="gradient">Imposter.</span></h1><p className="subtitle">One secret word. One team of civilians. Up to four imposters.</p></section><section className="card">
   <div className="field"><label>YOUR NICKNAME</label><input className="input" value={nickname} maxLength={24} onChange={e=>setNickname(e.target.value)} placeholder="Enter nickname"/></div>
   <div className="field"><label>ROOM CAPACITY</label><select className="select" value={capacity} onChange={e=>{const n=Number(e.target.value);setCapacity(n);setImposters(v=>Math.min(v,imposterLimitForPlayers(n)));const defaults=timerDefaults(n);setDiscussionSeconds(defaults.discussion);setVotingSeconds(defaults.voting);}}>{Array.from({length:18},(_,i)=>i+3).map(n=><option key={n}>{n}</option>)}</select></div>
   <div className="field"><label>IMPOSTERS · MAX {imposterLimitForPlayers(capacity)}</label><select className="select" value={imposters} onChange={e=>setImposters(Number(e.target.value))}>{Array.from({length:imposterLimitForPlayers(capacity)},(_,i)=>i+1).map(n=><option key={n}>{n}</option>)}</select></div>
   <div className="field"><label>GAME MODE</label><select className="select" value={mode} onChange={e=>setMode(e.target.value as "classic"|"text")}><option value="classic">Classic — discuss in person</option><option value="text">Text — discuss in chat</option></select></div>
   <div className="field"><label>DISCUSSION TIMER</label><select className="select" value={discussionSeconds} onChange={e=>setDiscussionSeconds(Number(e.target.value))}><option value={0}>No timer · host advances</option><option value={60}>1 minute</option><option value={120}>2 minutes</option><option value={180}>3 minutes</option><option value={300}>5 minutes</option><option value={600}>10 minutes</option><option value={1800}>30 minutes</option></select></div>
   <div className="field"><label>VOTING TIMER</label><select className="select" value={votingSeconds} onChange={e=>setVotingSeconds(Number(e.target.value))}><option value={0}>No timer · host advances</option><option value={30}>30 seconds</option><option value={60}>1 minute</option><option value={120}>2 minutes</option><option value={180}>3 minutes</option><option value={300}>5 minutes</option></select></div>
   <label className="row">Anonymous voting<input type="checkbox" checked={anonymousVoting} onChange={e=>setAnonymousVoting(e.target.checked)}/></label>
   <div className="actions"><button className="btn full" onClick={()=>void createRoom()}>CREATE ROOM</button></div>
   <div className="field"><label>JOIN WITH ROOM CODE</label><input className="input" value={joinCode} maxLength={5} onChange={e=>setJoinCode(e.target.value.toUpperCase())} placeholder="ABCDE"/></div><button className="btn secondary full" onClick={()=>void joinRoom()}>JOIN ROOM</button>
  </section></>}
  {screen==="lobby"&&room&&<section className="card"><div className="eyebrow">PRIVATE ONLINE ROOM</div><h2 className="sectionTitle">Room {room.code}</h2><div className="notice row"><strong>{room.code}</strong><button className="btn secondary" onClick={()=>navigator.clipboard?.writeText(room.code)}>COPY CODE</button></div><p className="muted small">Players ({room.players.length}/{room.settings.maxPlayers})</p>
   <div className="playerList">{room.players.map((p,i)=><div className="playerRow" key={p.id}><span className="playerNumber">{i+1}</span><span style={{flex:1}}>{p.name}{p.isHost?" · HOST":""}</span><span className="success">Online</span>{isHost&&p.id!==playerId&&<button className="btn ghost" onClick={()=>void kick(p.id)}>KICK</button>}</div>)}</div>
   {isHost&&<><h3>Host settings</h3><div className="field"><label>CAPACITY</label><select className="select" value={capacity} onChange={e=>{const n=Number(e.target.value);setCapacity(n);setImposters(v=>Math.min(v,imposterLimitForPlayers(n)));}}>{Array.from({length:18},(_,i)=>i+3).map(n=><option>{n}</option>)}</select></div><div className="field"><label>IMPOSTERS</label><select className="select" value={imposters} onChange={e=>setImposters(Number(e.target.value))}>{Array.from({length:imposterLimitForPlayers(capacity)},(_,i)=>i+1).map(n=><option>{n}</option>)}</select></div><div className="field"><label>MODE</label><select className="select" value={mode} onChange={e=>setMode(e.target.value as "classic"|"text")}><option value="classic">Classic</option><option value="text">Text</option></select></div><div className="field"><label>DISCUSSION SECONDS</label><input className="input" type="number" min={0} max={1800} value={discussionSeconds} onChange={e=>setDiscussionSeconds(Number(e.target.value))}/></div><div className="field"><label>VOTING SECONDS</label><input className="input" type="number" min={0} max={300} value={votingSeconds} onChange={e=>setVotingSeconds(Number(e.target.value))}/></div><label className="row">Anonymous voting<input type="checkbox" checked={anonymousVoting} onChange={e=>setAnonymousVoting(e.target.checked)}/></label><button className="btn secondary full" onClick={()=>void updateSettings()}>SAVE SETTINGS</button></>}
   <button className="btn full" disabled={!isHost||room.players.length<3} onClick={()=>void start()}>{isHost?"START GAME":"WAITING FOR HOST"}</button><button className="btn ghost full" style={{marginTop:10}} onClick={()=>void leave()}>LEAVE ROOM</button>
  </section>}
  {screen==="game"&&room&&<section className="card"><div className="eyebrow">{room.settings.mode?.toUpperCase()} MODE · {room.phase.toUpperCase()} · VOTING ROUND {room.votingRound||1}</div><h2 className="sectionTitle">{room.outcome?room.outcome==="civilians"?"CIVILIANS WIN":"IMPOSTERS WIN":room.phase==="reveal"?"Your secret role":room.phase==="discussion"?"Discussion":room.phase==="voting"?"Vote for the imposter":room.phase==="results"?"Round results":"Match finished"}</h2>
   {room.phase==="reveal"&&privateRole&&<div className="roleCard"><div className={"roleSeal "+(privateRole.role==="imposter"?"imposterSeal":"")}>{privateRole.role==="imposter"?"YOU ARE AN IMPOSTER":"YOU ARE A CIVILIAN"}</div>{privateRole.role==="imposter"?<div className="roleWord">HINT: {privateRole.hint} · {privateRole.hint_hi}</div>:<><div className="roleWord gradient">{privateRole.word}</div><div>{privateRole.word_hi}</div></>}{privateRole.role==="imposter"&&<p className="muted">Fellow imposters: {privateRole.imposterNames?.join(", ")||"None"}</p>}<p className="muted">Category: {privateRole.category} · {privateRole.category_hi}</p></div>}
   {room.phase==="reveal"&&!privateRole&&<div className="notice">Waiting for role delivery…</div>}
   {room.phase==="discussion"&&<><div className="notice">{timeLeft===null?"No timer · host advances":`Time remaining: ${timeLeft}s`}</div>{room.settings.mode==="classic"?<p className="subtitle">Discuss in person. The host will open voting when ready.</p>:<><div className="chatLog">{chat.map((entry,i)=><p key={i}><strong>{entry.name}: </strong>{entry.message}</p>)}</div><div className="row"><input className="input" value={message} maxLength={280} onChange={e=>setMessage(e.target.value)} placeholder="Write a clue…"/><button className="btn" onClick={()=>void sendMessage()}>SEND</button></div></>}</>}
   {room.phase==="voting"&&<>{room.players.find(p=>p.id===playerId)?.eliminated?<div className="notice">You have been eliminated and cannot vote.</div>:<>{timeLeft!==null&&<div className="notice">Voting closes in {timeLeft}s</div>}{hasVoted?<div className="notice">Vote submitted · {room.voteCount}/{eligible.length}</div>:<>{(revoteCandidates.length?eligible.filter(p=>revoteCandidates.includes(p.id)):eligible).filter(p=>p.id!==playerId).map(p=><button key={p.id} className={"voteOption "+(target===p.id?"selected":"")} onClick={()=>setTarget(p.id)}>{p.name}<span>{target===p.id?"✓":"○"}</span></button>)}<button className="btn full" disabled={!target} onClick={()=>void vote()}>SUBMIT VOTE</button></>}</>}</>}
   {revoteCandidates.length>0&&<div className="notice">Tie revote · candidates: {revoteCandidates.map(id=>room.players.find(p=>p.id===id)?.name).join(", ")}</div>}
   {room.phase==="results"&&result&&<><div className="notice">{result.eliminatedPlayerId?"A player was eliminated.":"No elimination this round."} · {room.remainingImposters} imposters remain.</div><div className="playerList">{room.players.map(p=><div className="playerRow" key={p.id}><span style={{flex:1}}>{p.name}</span>{!room.settings.anonymousVoting&&<span>{result.totals[p.id]??0} votes</span>}{p.eliminated&&<strong>ELIMINATED</strong>}</div>)}{result.votes&&<div className="playerList"><p className="muted small">VOTE BREAKDOWN</p>{Object.entries(result.votes).map(([voter,target])=><div className="playerRow" key={voter}><span style={{flex:1}}>{room.players.find(p=>p.id===voter)?.name??"Player"}</span><span>→ {room.players.find(p=>p.id===target)?.name??"Player"}</span></div>)}</div>}</div></>}
   {isHost&&room.phase==="results"&&<div className="card"><h3>Host settings · next round</h3>
   <div className="field"><label>ROOM CAPACITY</label><select className="select" value={capacity} onChange={e=>{const n=Number(e.target.value);setCapacity(n);setImposters(v=>Math.min(v,imposterLimitForPlayers(n)));}}>{Array.from({length:18},(_,i)=>i+3).map(n=><option key={n}>{n}</option>)}</select></div>
   <div className="field"><label>IMPOSTERS</label><select className="select" value={imposters} onChange={e=>setImposters(Number(e.target.value))}>{Array.from({length:imposterLimitForPlayers(capacity)},(_,i)=>i+1).map(n=><option key={n}>{n}</option>)}</select></div>
   <div className="field"><label>GAME MODE</label><select className="select" value={mode} onChange={e=>setMode(e.target.value as "classic"|"text")}><option value="classic">Classic</option><option value="text">Text</option></select></div>
   <div className="field"><label>DISCUSSION TIMER</label><select className="select" value={discussionSeconds} onChange={e=>setDiscussionSeconds(Number(e.target.value))}><option value={0}>No timer · host advances</option><option value={60}>1 minute</option><option value={120}>2 minutes</option><option value={180}>3 minutes</option><option value={300}>5 minutes</option><option value={600}>10 minutes</option><option value={1800}>30 minutes</option></select></div>
   <div className="field"><label>VOTING TIMER</label><select className="select" value={votingSeconds} onChange={e=>setVotingSeconds(Number(e.target.value))}><option value={0}>No timer · host advances</option><option value={30}>30 seconds</option><option value={60}>1 minute</option><option value={120}>2 minutes</option><option value={180}>3 minutes</option><option value={300}>5 minutes</option></select></div>
   <label className="row">Anonymous voting<input type="checkbox" checked={anonymousVoting} onChange={e=>setAnonymousVoting(e.target.checked)}/></label>
   <button className="btn secondary full" onClick={()=>void updateSettings()}>SAVE SETTINGS FOR NEXT ROUND</button>
  </div>}{room.status==="finished"&&<><div className="notice">Match complete · winner: {room.outcome??"unknown"}</div>{isHost&&<><button className="btn full" onClick={()=>void start()}>PLAY AGAIN</button><button className="btn secondary full" onClick={()=>void phase("lobby")}>RETURN TO LOBBY</button></>}<div className="field"><label>MATCH SCORES</label><div className="playerList">{[...room.players].sort((a,b)=>(room.matchScores[b.id]??0)-(room.matchScores[a.id]??0)).map(p=><div className="playerRow" key={p.id}><span style={{flex:1}}>{p.name}</span><strong>{room.matchScores[p.id]??0} pts</strong></div>)}</div></div></>}
   {isHost&&<div className="actions">{room.phase==="reveal"&&<button className="btn full" onClick={()=>{setPrivateRole(null);void phase("discussion")}}>START DISCUSSION</button>}{room.phase==="discussion"&&discussionSeconds===0&&<button className="btn full" onClick={()=>void phase("voting")}>START VOTING</button>}{room.phase==="voting"&&votingSeconds===0&&<button className="btn full" disabled={room.voteCount<eligible.length} onClick={()=>void phase("results")}>END VOTING</button>}{room.phase==="results"&&<button className="btn full" onClick={()=>void phase("discussion")}>NEXT ROUND</button>}</div>}
   <button className="btn ghost full" style={{marginTop:10}} onClick={()=>void leave()}>LEAVE GAME</button>
  </section>}
  {error&&<div className="error">{error}</div>}<footer className="footer">IMPOSTER ONLINE · ONE WORD. ONE LIAR. TRUST NO ONE.</footer>
 </main>;
}
