"use client";
import { useEffect, useMemo, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { DEFAULT_SETTINGS, assignRoles, calculateVoteResult, chooseWord, validatePlayerNames, validateSettings, type Player, type PrivateRole, type GamePhase, type GameSettings } from "@imposter/game-engine";
import { CATEGORY_NAMES, WORD_DATABASE } from "@imposter/word-database";

type Screen = "home"|"setup"|"reveal"|"discussion"|"voting"|"results"|"online-lobby"|"online-game";
type Mode = "local"|"online";
type PublicRoom = {id:string;code:string;status:string;phase:GamePhase;hostPlayerId:string;settings:GameSettings;players:Player[];voteCount:number};
type Ack<T=unknown> = {ok:boolean;error?:string}&T;
type SavedOnlineSession = {code:string;playerId:string;sessionToken:string;nickname:string};
const SESSION_STORAGE_KEY = "imposter-online-session";
const makeId=()=>globalThis.crypto?.randomUUID?.()??Math.random().toString(36).slice(2);
const API_URL=process.env.NEXT_PUBLIC_GAME_SERVER_URL??"http://localhost:4000";

export default function HomePage(){
 const [screen,setScreen]=useState<Screen>("home"),[mode,setMode]=useState<Mode>("local");
 const [names,setNames]=useState(["Player 1","Player 2","Player 3"]),[draft,setDraft]=useState("");
 const [maxPlayers,setMaxPlayers]=useState(20),[imposterCount,setImposterCount]=useState(1),[category,setCategory]=useState("Random");
 const [players,setPlayers]=useState<Player[]>([]),[roles,setRoles]=useState<Record<string,PrivateRole>>({});
 const [revealIndex,setRevealIndex]=useState(0),[revealed,setRevealed]=useState(false);
 const [votes,setVotes]=useState<Record<string,string>>({}),[voterIndex,setVoterIndex]=useState(0),[target,setTarget]=useState("");
 const [result,setResult]=useState<ReturnType<typeof calculateVoteResult>|null>(null),[lastWord,setLastWord]=useState<string>(),[error,setError]=useState("");
 const [nickname,setNickname]=useState(""),[joinCode,setJoinCode]=useState(""),[room,setRoom]=useState<PublicRoom|null>(null);
 const [playerId,setPlayerId]=useState(""),[privateRole,setPrivateRole]=useState<PrivateRole|null>(null);
 const [socket,setSocket]=useState<Socket|null>(null),[onlineVoted,setOnlineVoted]=useState(false),[voteProgress,setVoteProgress]=useState({voteCount:0,totalEligible:0});
 const wordChoices=useMemo(()=>category==="Random"?WORD_DATABASE:WORD_DATABASE.filter(w=>w.category===category),[category]);
 const activePlayer=players[revealIndex],activeRole=activePlayer?roles[activePlayer.id]:undefined;
 const onlineHost=!!room&&playerId===room.hostPlayerId;

 useEffect(()=>{
  if(mode!=="online")return;
  let cancelled=false;
  const client=io(API_URL,{transports:["websocket","polling"],autoConnect:false});
  setSocket(client);
  const saved = readSavedSession();
  client.on("connect_error",()=>setError("Could not connect to the game server. Check the server URL and try again."));
  client.on("room:updated",(snapshot:PublicRoom)=>setRoom(snapshot));
  client.on("game:started",(snapshot:PublicRoom)=>{setRoom(snapshot);setScreen("online-game");});
  client.on("game:roleAssigned",(role:PrivateRole)=>setPrivateRole(role));
  client.on("game:phaseChanged",(snapshot:PublicRoom)=>{setRoom(snapshot);setOnlineVoted(false);});
  client.on("game:votingProgress",(progress:{voteCount:number;totalEligible:number})=>setVoteProgress(progress));
  client.on("game:results",(outcome:ReturnType<typeof calculateVoteResult>)=>setResult(outcome));
  client.on("connect",async()=>{
   if(!saved||cancelled)return;
   try {
    const restored=await emitWithSocket<{snapshot:PublicRoom;privateRole:PrivateRole|null}>(client,"room:reconnect",{code:saved.code,playerId:saved.playerId,sessionToken:saved.sessionToken});
    if(cancelled)return;
    if(!restored.ok)throw new Error(restored.error??"Saved session expired.");
    setNickname(saved.nickname);setRoom(restored.snapshot);setPlayerId(saved.playerId);setPrivateRole(restored.privateRole??null);
    setScreen(restored.snapshot.status==="lobby"?"online-lobby":"online-game");
    setError("");
   } catch {
    clearSavedSession();
    setError("Your previous room is no longer available. Create or join a room to continue.");
   }
  });
  client.connect();
  return()=>{cancelled=true;client.disconnect();setSocket(null);};
 },[mode]);

 function readSavedSession():SavedOnlineSession|null {
  try {
   const raw=window.localStorage.getItem(SESSION_STORAGE_KEY);
   if(!raw)return null;
   const parsed=JSON.parse(raw) as SavedOnlineSession;
   if(!parsed.code||!parsed.playerId||!parsed.sessionToken||!parsed.nickname)return null;
   return parsed;
  } catch {return null;}
 }
 function saveSession(session:SavedOnlineSession){
  try {window.localStorage.setItem(SESSION_STORAGE_KEY,JSON.stringify(session));}
  catch {setError("Browser storage is unavailable. Reconnect after refresh may not work on this device.");}
 }
 function clearSavedSession(){
  try {window.localStorage.removeItem(SESSION_STORAGE_KEY);} catch {}
 }
 function emitWithSocket<T>(client:Socket,event:string,payload:unknown):Promise<Ack<T>>{
  return new Promise(resolve=>{
   if(!client.connected){resolve({ok:false,error:"Not connected to the server."} as Ack<T>);return;}
   client.emit(event,payload,(response:Ack<T>)=>resolve(response));
  });
 }
 function addPlayer(){const name=draft.trim();if(!name||names.length>=maxPlayers)return;if(names.some(n=>n.toLowerCase()===name.toLowerCase())){setError("Player names must be unique.");return;}setNames(list=>[...list,name]);setDraft("");setError("");}
 function startLocal(){try{const clean=validatePlayerNames(names,maxPlayers);validateSettings({...DEFAULT_SETTINGS,maxPlayers,imposterCount:1});const roster=clean.map((name,i)=>({id:"local-"+i+"-"+makeId(),name,connected:true,isHost:i===0,eliminated:false}));const word=chooseWord(wordChoices,lastWord);setLastWord(word.word);setPlayers(roster);setRoles(assignRoles(roster,word,1));setRevealIndex(0);setRevealed(false);setVotes({});setVoterIndex(0);setTarget("");setResult(null);setError("");setScreen("reveal");}catch(e){setError(e instanceof Error?e.message:"Unable to start game.");}}
 function voteLocal(){const voter=players[voterIndex];if(!voter||!target)return;const next={...votes,[voter.id]:target};if(voterIndex===players.length-1){const imposters=players.filter(p=>roles[p.id]?.role==="imposter").map(p=>p.id);try{setVotes(next);setResult(calculateVoteResult(players.map(p=>p.id),next,imposters));setScreen("results");}catch(e){setError(e instanceof Error?e.message:"Voting failed.");}}else{setVotes(next);setVoterIndex(i=>i+1);setTarget("");setError("");}}
 function leaveRoom(){
  clearSavedSession();setMode("local");setScreen("home");setVotes({});setResult(null);setRoom(null);setPrivateRole(null);setPlayerId("");setError("");setSocket(current=>{current?.disconnect();return null;});
 }
 function reset(){leaveRoom();}
 function again(){
  if(mode==="online"&&room){setError("Online rematches are not available yet. Create a new room to play again.");return;}
  startLocal();
 }
 function emit<T>(event:string,payload:unknown):Promise<Ack<T>>{
  if(!socket)return Promise.resolve({ok:false,error:"Not connected to the server."} as Ack<T>);
  return emitWithSocket(socket,event,payload);
 }
 async function createRoom(){try{if(!nickname.trim())throw new Error("Enter your nickname.");const response=await emit<{roomId:string;roomCode:string;playerId:string;sessionToken:string;snapshot:PublicRoom}>("room:create",{nickname,settings:{...DEFAULT_SETTINGS,maxPlayers,imposterCount:1}});if(!response.ok)throw new Error(response.error);saveSession({code:response.roomCode,playerId:response.playerId,sessionToken:response.sessionToken,nickname:nickname.trim()});setRoom(response.snapshot);setPlayerId(response.playerId);setError("");setScreen("online-lobby");}catch(e){setError(e instanceof Error?e.message:"Room creation failed.");}}
 async function joinRoom(){try{if(!nickname.trim()||!joinCode.trim())throw new Error("Enter your nickname and room code.");const response=await emit<{playerId:string;sessionToken:string;snapshot:PublicRoom}>("room:join",{nickname,code:joinCode});if(!response.ok)throw new Error(response.error);saveSession({code:joinCode.trim().toUpperCase(),playerId:response.playerId,sessionToken:response.sessionToken,nickname:nickname.trim()});setRoom(response.snapshot);setPlayerId(response.playerId);setError("");setScreen("online-lobby");}catch(e){setError(e instanceof Error?e.message:"Could not join room.");}}
 async function startOnline(){if(!room)return;const response=await emit<{snapshot:PublicRoom}>("game:start",{code:room.code,playerId});if(!response.ok)setError(response.error??"Could not start game.");else{setRoom(response.snapshot);setScreen("online-game");}}
 async function phase(next:GamePhase){if(!room)return;const response=await emit<{snapshot:PublicRoom}>("game:phase",{code:room.code,playerId,phase:next});if(!response.ok)setError(response.error??"Phase transition failed.");else setRoom(response.snapshot);}
 async function submitOnlineVote(){if(!room||!target)return;const response=await emit("game:vote",{code:room.code,voterId:playerId,targetId:target});if(!response.ok)setError(response.error??"Vote rejected.");else{setOnlineVoted(true);setTarget("");}}
 const role=privateRole;
 return <main className="shell">
 <header className="topbar"><button className="brand" onClick={reset}>◈ IMPOSTER</button><span className="pill">BETA · 3–20 PLAYERS</span></header>
 {screen==="home"&&<><section className="hero"><div className="eyebrow">A game of secrets & suspicion</div><h1>Find the <span className="gradient">Imposter.</span></h1><p className="subtitle">Everyone knows the word. Except one of you.<br/>Can your group uncover the liar?</p></section><section className="modeGrid">
 <button className="modeCard" onClick={()=>{setMode("local");setScreen("setup");setError("");}}><span className="modeIcon">📱</span><span><span className="modeTitle">Local game</span><br/><span className="modeDesc">One device. Pass it around. Keep your role secret.</span></span><span className="eyebrow">PLAY TOGETHER ↗</span></button>
 <button className="modeCard" onClick={()=>{clearSavedSession();setMode("online");setScreen("setup");setError("");}}><span className="modeIcon">🌐</span><span><span className="modeTitle">Online game</span><br/><span className="modeDesc">Create a room or join friends on separate phones.</span></span><span className="eyebrow">PLAY REMOTELY ↗</span></button></section></>}
 {screen==="setup"&&<section className="card"><div className="eyebrow">{mode==="local"?"Same device":"Multiplayer rooms"}</div><h2 className="sectionTitle">{mode==="local"?"Set up your game":"Play online"}</h2>
 {mode==="local"?<>
 <div className="field"><label htmlFor="category">WORD CATEGORY</label><select id="category" className="select" value={category} onChange={e=>setCategory(e.target.value)}><option>Random</option>{CATEGORY_NAMES.map(c=><option key={c}>{c}</option>)}</select></div>
 <div className="field"><label htmlFor="imposters">IMPOSTERS</label><select id="imposters" className="select" value={imposterCount} onChange={e=>setImposterCount(Number(e.target.value))}><option value={1}>1</option></select></div>
 <div className="field"><label htmlFor="maximum">MAX PLAYERS</label><select id="maximum" className="select" value={maxPlayers} onChange={e=>setMaxPlayers(Number(e.target.value))}>{[10,12,15,20].map(n=><option key={n}>{n}</option>)}</select></div>
 <div className="field"><label htmlFor="new-player">ADD PLAYER ({names.length}/{maxPlayers})</label><div className="row"><input id="new-player" className="input" value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addPlayer()} placeholder="Player name" maxLength={24}/><button className="btn secondary" onClick={addPlayer} disabled={!draft.trim()||names.length>=maxPlayers}>Add</button></div></div>
 <div className="playerList">{names.map((name,i)=><div className="playerRow" key={i}><span className="playerNumber">{i+1}</span><span style={{flex:1}}>{name}</span><button className="btn ghost" onClick={()=>setNames(list=>list.filter((_,j)=>j!==i))} disabled={names.length<=3}>×</button></div>)}</div>
 <button className="btn full" onClick={startLocal}>START GAME ↗</button>
 </>:<>
 <div className="field"><label htmlFor="nickname">YOUR NICKNAME</label><input id="nickname" className="input" value={nickname} onChange={e=>setNickname(e.target.value)} maxLength={24} placeholder="Enter nickname"/></div>
 <div className="field"><label htmlFor="maximum-online">ROOM CAPACITY</label><select id="maximum-online" className="select" value={maxPlayers} onChange={e=>setMaxPlayers(Number(e.target.value))}>{[4,6,8,10,12,15,20].map(n=><option key={n}>{n}</option>)}</select></div>
 <div className="field"><label htmlFor="imposter-online">IMPOSTERS</label><select id="imposter-online" className="select" value={1} disabled><option value={1}>1</option></select></div>
 <div className="actions"><button className="btn full" onClick={createRoom}>CREATE ROOM</button></div><div className="field"><label htmlFor="room-code">JOIN WITH ROOM CODE</label><input id="room-code" className="input" value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase())} maxLength={5} placeholder="ABCDE"/></div><button className="btn secondary full" onClick={joinRoom}>JOIN ROOM ↗</button>
 </>}
 {error&&<div className="error">{error}</div>}<div className="actions"><button className="btn ghost" onClick={reset}>Back</button></div></section>}
 {screen==="online-lobby"&&room&&<section className="card"><div className="eyebrow">Private online room</div><h2 className="sectionTitle">Room {room.code}</h2><p className="muted small">Share the code with your friends. The lobby updates live as they join.</p><div className="notice row"><span>ROOM CODE</span><strong style={{fontSize:24,letterSpacing:".2em"}}>{room.code}</strong><button className="btn secondary" onClick={()=>navigator.clipboard?.writeText(room.code)}>COPY</button></div><div className="row"><strong>Players ({room.players.length}/{room.settings.maxPlayers})</strong><span className="pill">HOST: {room.players.find(p=>p.id===room.hostPlayerId)?.name}</span></div><div className="playerList">{room.players.map((p,i)=><div className="playerRow" key={p.id}><span className="playerNumber">{i+1}</span><span style={{flex:1}}>{p.name}</span>{p.isHost&&<span className="eyebrow">HOST</span>}<span className={p.connected?"success":"muted"}>{p.connected?"● Online":"○ Offline"}</span></div>)}</div><div className="notice">Category: Random · Imposters: {room.settings.imposterCount}</div>{error&&<div className="error">{error}</div>}<button className="btn full" disabled={!onlineHost||room.players.length<3} onClick={startOnline}>{onlineHost?"START GAME ↗":"WAITING FOR HOST"}</button><button className="btn ghost full" style={{marginTop:10}} onClick={leaveRoom}>LEAVE ROOM</button></section>}
 {screen==="online-game"&&room&&<section className="card"><div className="eyebrow">Online match · {room.phase.toUpperCase()}</div><h2 className="sectionTitle">{room.phase==="reveal"?"Your secret role":room.phase==="discussion"?"Talk it out.":room.phase==="voting"?"Cast your vote":room.phase==="results"?"Voting results":"Game finished"}</h2>
 {room.phase==="reveal"&&role&&<div className="roleCard"><div className={"roleSeal "+(role.role==="imposter"?"imposterSeal":"")}>{role.role==="imposter"?"YOU ARE THE IMPOSTER":"YOU ARE A CIVILIAN"}</div>{role.role==="imposter"?<div className="roleWord">🎭 IMPOSTER</div>:<><div className="roleWord gradient">{role.word}</div><div style={{fontSize:24}}>{role.word_hi}</div></>}<p className="muted">Category: {role.category} · {role.category_hi}</p></div>}
 {room.phase==="reveal"&&!role&&<div className="notice">Waiting for your private role assignment…</div>}
 {room.phase==="discussion"&&<div className="notice">Discuss clues with your group. The host will open voting when everyone is ready.</div>}
 {room.phase==="voting"&&<>{onlineVoted?<div className="notice">Your vote is locked. Waiting for the rest of the room ({voteProgress.voteCount}/{voteProgress.totalEligible}).</div>:<><p className="muted small">Choose one player. Your vote is private.</p>{room.players.filter(p=>p.id!==playerId&&!p.eliminated).map(p=><button key={p.id} className={"voteOption "+(target===p.id?"selected":"")} onClick={()=>setTarget(p.id)}>{p.name}<span>{target===p.id?"✓":"○"}</span></button>)}<button className="btn full" disabled={!target} onClick={submitOnlineVote}>SUBMIT VOTE</button></>}</>}
 {room.phase==="results"&&result&&<><p className="subtitle">{result.caught?"The imposter was caught!":"The imposter escaped!"}</p><div className="notice">Secret word: <strong>{privateRole?.role==="civilian"?privateRole.word:"—"}</strong> · {privateRole?.role==="civilian"?privateRole.word_hi:""}</div><div className="playerList">{room.players.map(p=><div className="playerRow" key={p.id}><span style={{flex:1}}>{p.name}</span><span>{result.totals[p.id]} votes</span><strong>{result.points[p.id]>0?"+":""}{result.points[p.id]} pts</strong></div>)}</div></>}
 {error&&<div className="error">{error}</div>}
 {onlineHost&&<div className="actions">{room.phase==="reveal"&&<button className="btn full" onClick={()=>phase("discussion")}>START DISCUSSION</button>}{room.phase==="discussion"&&<button className="btn full" onClick={()=>phase("voting")}>START VOTING</button>}{room.phase==="results"&&<button className="btn full" onClick={()=>phase("finished")}>FINISH GAME</button>}</div>}
 <button className="btn ghost full" style={{marginTop:10}} onClick={leaveRoom}>LEAVE GAME</button></section>}
 {screen==="reveal"&&activePlayer&&activeRole&&<section className="card"><div className="eyebrow">Private role reveal · {revealIndex+1} of {players.length}</div><div className="roleCard">{!revealed?<><div className="roleSeal">PASS THE DEVICE</div><h2 className="sectionTitle" style={{marginTop:22}}>{activePlayer.name}</h2><p className="muted">Make sure nobody else can see.</p><button className="btn full" onClick={()=>setRevealed(true)}>I’M READY — REVEAL</button></>:<><div className={"roleSeal "+(activeRole.role==="imposter"?"imposterSeal":"")}>{activeRole.role==="imposter"?"YOU ARE THE IMPOSTER":"YOU ARE A CIVILIAN"}</div>{activeRole.role==="imposter"?<div className="roleWord">🎭 IMPOSTER</div>:<><div className="roleWord gradient">{activeRole.word}</div><div style={{fontSize:24}}>{activeRole.word_hi}</div></>}<p className="muted">Category: {activeRole.category} · {activeRole.category_hi}</p><button className="btn full" onClick={()=>{setRevealed(false);if(revealIndex===players.length-1)setScreen("discussion");else setRevealIndex(i=>i+1);}}>{revealIndex===players.length-1?"EVERYONE’S READY — DISCUSS":"HIDE & PASS DEVICE"}</button></>}</div></section>}
 {screen==="discussion"&&<section className="card"><div className="eyebrow">Round 1 · Discussion</div><h2 className="sectionTitle">Talk it out.</h2><p className="subtitle">Give clues without saying the secret word directly.</p><div className="statGrid"><div className="stat"><strong>{players.length}</strong><span>PLAYERS</span></div><div className="stat"><strong>{imposterCount}</strong><span>IMPOSTERS</span></div><div className="stat"><strong>{WORD_DATABASE.length}</strong><span>WORDS</span></div></div><button className="btn full" onClick={()=>{setVotes({});setVoterIndex(0);setTarget("");setScreen("voting");}}>START VOTING ↗</button></section>}
 {screen==="voting"&&<section className="card"><div className="eyebrow">Private voting · {voterIndex+1} of {players.length}</div><h2 className="sectionTitle">{players[voterIndex]?.name}, who is the imposter?</h2><p className="muted small">Your vote remains hidden until everyone has voted.</p>{players.filter(p=>p.id!==players[voterIndex]?.id).map(p=><button key={p.id} className={"voteOption "+(target===p.id?"selected":"")} onClick={()=>setTarget(p.id)}><span>{p.name}</span><span>{target===p.id?"✓":"○"}</span></button>)}{error&&<div className="error">{error}</div>}<button className="btn full" disabled={!target} onClick={voteLocal}>{voterIndex===players.length-1?"REVEAL VOTES":"SUBMIT & PASS DEVICE"}</button></section>}
 {screen==="results"&&result&&<section className="card"><div className="eyebrow">Round 1 · Final results</div><h2 className="sectionTitle">{result.caught?"The group found them.":"The imposter escaped."}</h2><p className="subtitle">{result.caught?"The imposter was the unique highest-vote player.":"A tie or another player received the highest votes."}</p><div className="notice">Secret word: <strong>{roles[players.find(p=>roles[p.id]?.role==="civilian")?.id??""]?.word}</strong> · {roles[players.find(p=>roles[p.id]?.role==="civilian")?.id??""]?.word_hi}</div><div className="playerList">{players.map(p=><div className="playerRow" key={p.id}><span style={{flex:1}}>{p.name}{roles[p.id]?.role==="imposter"?" · 🎭 IMPOSTER":""}</span><span>{result.totals[p.id]} votes</span><strong className={result.points[p.id]>=0?"success":""}>{result.points[p.id]>0?"+":""}{result.points[p.id]} pts</strong></div>)}</div><div className="actions"><button className="btn full" onClick={again}>PLAY AGAIN ↗</button><button className="btn ghost" onClick={reset}>MAIN MENU</button></div></section>}
 <footer className="footer">IMPOSTER · ONE WORD. ONE LIAR. TRUST NO ONE.</footer></main>;
}
