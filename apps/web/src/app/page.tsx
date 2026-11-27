"use client";
import { useMemo, useState } from "react";
import { DEFAULT_SETTINGS, assignRoles, calculateVoteResult, chooseWord, validatePlayerNames, validateSettings, type Player, type PrivateRole } from "@imposter/game-engine";
import { CATEGORY_NAMES, WORD_DATABASE } from "@imposter/word-database";

type Screen = "home" | "setup" | "reveal" | "discussion" | "voting" | "results";
type Mode = "local" | "online";
const makeId = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);

export default function HomePage() {
  const [screen,setScreen]=useState<Screen>("home"),[mode,setMode]=useState<Mode>("local");
  const [names,setNames]=useState(["Player 1","Player 2","Player 3"]),[draft,setDraft]=useState("");
  const [maxPlayers,setMaxPlayers]=useState(20),[imposterCount,setImposterCount]=useState(1),[category,setCategory]=useState("Random");
  const [players,setPlayers]=useState<Player[]>([]),[roles,setRoles]=useState<Record<string,PrivateRole>>({});
  const [revealIndex,setRevealIndex]=useState(0),[revealed,setRevealed]=useState(false);
  const [votes,setVotes]=useState<Record<string,string>>({}),[voterIndex,setVoterIndex]=useState(0),[target,setTarget]=useState("");
  const [result,setResult]=useState<ReturnType<typeof calculateVoteResult>|null>(null),[lastWord,setLastWord]=useState<string>(),[error,setError]=useState("");
  const wordChoices=useMemo(()=>category==="Random"?WORD_DATABASE:WORD_DATABASE.filter((entry)=>entry.category===category),[category]);
  const activePlayer=players[revealIndex],activeRole=activePlayer?roles[activePlayer.id]:undefined;

  function addPlayer(){const name=draft.trim();if(!name||names.length>=maxPlayers)return;if(names.some(item=>item.toLowerCase()===name.toLowerCase())){setError("Player names must be unique.");return;}setNames(list=>[...list,name]);setDraft("");setError("");}
  function startLocal(){try{const clean=validatePlayerNames(names,maxPlayers);const settings={...DEFAULT_SETTINGS,maxPlayers,imposterCount};validateSettings(settings);
    const roster=clean.map((name,index)=>({id:"local-"+index+"-"+makeId(),name,connected:true,isHost:index===0,eliminated:false}));
    const word=chooseWord(wordChoices,lastWord);setLastWord(word.word);setPlayers(roster);setRoles(assignRoles(roster,word,imposterCount));
    setRevealIndex(0);setRevealed(false);setVotes({});setVoterIndex(0);setTarget("");setResult(null);setError("");setScreen("reveal");
  }catch(e){setError(e instanceof Error?e.message:"Unable to start game.");}}
  function vote(){const voter=players[voterIndex];if(!voter||!target)return;const next={...votes,[voter.id]:target};if(voterIndex===players.length-1){const imposters=players.filter(p=>roles[p.id]?.role==="imposter").map(p=>p.id);try{setVotes(next);setResult(calculateVoteResult(players.map(p=>p.id),next,imposters));setScreen("results");}catch(e){setError(e instanceof Error?e.message:"Voting failed.");}}else{setVotes(next);setVoterIndex(i=>i+1);setTarget("");setError("");}}
  function reset(){setScreen("home");setVotes({});setResult(null);setError("");}
  function again(){startLocal();}
  return <main className="shell">
    <header className="topbar"><button className="brand" onClick={reset}>◈ IMPOSTER</button><span className="pill">BETA · 3–20 PLAYERS</span></header>
    {screen==="home"&&<><section className="hero"><div className="eyebrow">A game of secrets & suspicion</div><h1>Find the <span className="gradient">Imposter.</span></h1><p className="subtitle">Everyone knows the word. Except one of you.<br/>Can your group uncover the liar?</p></section><section className="modeGrid">
      <button className="modeCard" onClick={()=>{setMode("local");setScreen("setup");setError("");}}><span className="modeIcon">📱</span><span><span className="modeTitle">Local game</span><br/><span className="modeDesc">One device. Pass it around. Keep your role secret.</span></span><span className="eyebrow">PLAY TOGETHER ↗</span></button>
      <button className="modeCard" onClick={()=>{setMode("online");setScreen("setup");setError("");}}><span className="modeIcon">🌐</span><span><span className="modeTitle">Online game</span><br/><span className="modeDesc">Create a room or join friends on separate phones.</span></span><span className="eyebrow">PLAY REMOTELY ↗</span></button>
    </section></>}
    {screen==="setup"&&<section className="card"><div className="eyebrow">{mode==="local"?"Same device":"Multiplayer"}</div><h2 className="sectionTitle">{mode==="local"?"Set up your game":"Online rooms"}</h2>
      {mode==="online"?<div className="notice">The online client connects to the realtime room server in the next integration milestone. Local mode is playable now.</div>:<p className="muted small">Add your group and choose the game settings.</p>}
      <div className="field"><label htmlFor="category">WORD CATEGORY</label><select id="category" className="select" value={category} onChange={e=>setCategory(e.target.value)}><option>Random</option>{CATEGORY_NAMES.map(c=><option key={c}>{c}</option>)}</select></div>
      <div className="field"><label htmlFor="imposters">IMPOSTERS</label><select id="imposters" className="select" value={imposterCount} onChange={e=>setImposterCount(Number(e.target.value))}>{Array.from({length:Math.min(5,Math.max(1,names.length-1))},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}</option>)}</select></div>
      <div className="field"><label htmlFor="maximum">MAX PLAYERS</label><select id="maximum" className="select" value={maxPlayers} onChange={e=>setMaxPlayers(Number(e.target.value))}>{[10,12,15,20].map(n=><option key={n}>{n}</option>)}</select></div>
      <div className="field"><label htmlFor="new-player">ADD PLAYER ({names.length}/{maxPlayers})</label><div className="row"><input id="new-player" className="input" value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addPlayer()} placeholder="Player name" maxLength={24}/><button className="btn secondary" onClick={addPlayer} disabled={!draft.trim()||names.length>=maxPlayers}>Add</button></div></div>
      <div className="playerList">{names.map((name,i)=><div className="playerRow" key={i}><span className="playerNumber">{i+1}</span><span style={{flex:1}}>{name}</span><button className="btn ghost" onClick={()=>setNames(list=>list.filter((_,index)=>index!==i))} disabled={names.length<=3} aria-label={"Remove "+name}>×</button></div>)}</div>
      {error&&<div className="error">{error}</div>}<div className="actions"><button className="btn full" disabled={mode==="online"} onClick={startLocal}>{mode==="local"?"START GAME ↗":"ONLINE SERVER COMING NEXT"}</button><button className="btn ghost" onClick={reset}>Back</button></div>
    </section>}
    {screen==="reveal"&&activePlayer&&activeRole&&<section className="card"><div className="eyebrow">Private role reveal · {revealIndex+1} of {players.length}</div><div className="roleCard">
      {!revealed?<><div className="roleSeal">PASS THE DEVICE</div><h2 className="sectionTitle" style={{marginTop:22}}>{activePlayer.name}</h2><p className="muted">Make sure nobody else can see the screen.</p><button className="btn full" onClick={()=>setRevealed(true)}>I’M READY — REVEAL</button></>:
      <><div className={"roleSeal "+(activeRole.role==="imposter"?"imposterSeal":"")}>{activeRole.role==="imposter"?"YOU ARE THE IMPOSTER":"YOU ARE A CIVILIAN"}</div>{activeRole.role==="imposter"?<><div className="roleWord">🎭 IMPOSTER</div><p className="muted">You do not know the secret word.</p></>:<><div className="roleWord gradient">{activeRole.word}</div><div style={{fontSize:24,marginBottom:10}}>{activeRole.word_hi}</div></>}<p className="muted">Category: {activeRole.category} · {activeRole.category_hi}</p><button className="btn full" onClick={()=>{setRevealed(false);if(revealIndex===players.length-1)setScreen("discussion");else setRevealIndex(i=>i+1);}}>{revealIndex===players.length-1?"EVERYONE’S READY — DISCUSS":"HIDE & PASS DEVICE"}</button></>}
    </div></section>}
    {screen==="discussion"&&<section className="card"><div className="eyebrow">Round 1 · Discussion</div><h2 className="sectionTitle">Talk it out.</h2><p className="subtitle">Give clues without saying the secret word directly. Watch for anyone who sounds like they are guessing.</p><div className="statGrid"><div className="stat"><strong>{players.length}</strong><span>PLAYERS</span></div><div className="stat"><strong>{imposterCount}</strong><span>IMPOSTERS</span></div><div className="stat"><strong>{WORD_DATABASE.length}</strong><span>WORDS</span></div></div><div className="notice">Pass the device for private voting. Each player gets exactly one vote.</div><button className="btn full" onClick={()=>{setVotes({});setVoterIndex(0);setTarget("");setScreen("voting");}}>START VOTING ↗</button></section>}
    {screen==="voting"&&<section className="card"><div className="eyebrow">Private voting · {voterIndex+1} of {players.length}</div><h2 className="sectionTitle">{players[voterIndex]?.name}, who is the imposter?</h2><p className="muted small">Your vote remains hidden until everyone has voted.</p>{players.filter(p=>p.id!==players[voterIndex]?.id).map(p=><button key={p.id} className={"voteOption "+(target===p.id?"selected":"")} onClick={()=>setTarget(p.id)}><span>{p.name}</span><span>{target===p.id?"✓":"○"}</span></button>)}{error&&<div className="error">{error}</div>}<button className="btn full" disabled={!target} onClick={vote}>{voterIndex===players.length-1?"REVEAL VOTES":"SUBMIT & PASS DEVICE"}</button></section>}
    {screen==="results"&&result&&<section className="card"><div className="eyebrow">Round 1 · Final results</div><h2 className="sectionTitle">{result.caught?"The group found them.":"The imposter escaped."}</h2><p className="subtitle">{result.caught?"The imposter was the unique highest-vote player.":"A tie or a different player received the highest vote count."}</p><div className="notice">Secret word: <strong>{roles[players.find(p=>roles[p.id]?.role==="civilian")?.id??""]?.word}</strong> · {roles[players.find(p=>roles[p.id]?.role==="civilian")?.id??""]?.word_hi}</div><div className="playerList">{players.map(p=><div className="playerRow" key={p.id}><span style={{flex:1}}>{p.name}{roles[p.id]?.role==="imposter"?" · 🎭 IMPOSTER":""}</span><span>{result.totals[p.id]} votes</span><strong className={result.points[p.id]>=0?"success":""}>{result.points[p.id]>0?"+":""}{result.points[p.id]} pts</strong></div>)}</div><div className="actions"><button className="btn full" onClick={again}>PLAY AGAIN ↗</button><button className="btn ghost" onClick={reset}>MAIN MENU</button></div></section>}
    <footer className="footer">IMPOSTER · ONE WORD. ONE LIAR. TRUST NO ONE.</footer>
  </main>;
}
