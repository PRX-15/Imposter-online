/**
 * Every UI label exists in English and Hindi. English is always shown; the Hindi translation is
 * added next to it when the player switches "Hindi" on (per device). Messages that come from the
 * server (errors) stay in English.
 */
export const STRINGS = {
  tagline: { en: "Find the liar among your friends.", hi: "दोस्तों के बीच छिपे झूठे को पकड़ो।" },
  online: { en: "ONLINE", hi: "ऑनलाइन" },
  connecting: { en: "CONNECTING", hi: "जुड़ रहे हैं" },
  wakingUp: {
    en: "The server is waking up (free hosting). This can take up to a minute.",
    hi: "सर्वर जाग रहा है (मुफ़्त होस्टिंग)। इसमें एक मिनट तक लग सकता है।"
  },
  kickedNotice: { en: "The host removed you from the room.", hi: "होस्ट ने आपको कमरे से हटा दिया।" },
  droppedNotice: {
    en: "You lost connection and were removed from the room. Join again to keep playing.",
    hi: "कनेक्शन टूट गया और आपको कमरे से हटा दिया गया। खेलने के लिए दोबारा जुड़ें।"
  },
  createRoom: { en: "Create room", hi: "कमरा बनाएँ" },
  joinRoom: { en: "Join room", hi: "कमरे में जाएँ" },
  nickname: { en: "Nickname", hi: "उपनाम" },
  roomCode: { en: "Room code", hi: "कमरे का कोड" },
  roomSettings: { en: "Room settings", hi: "कमरे की सेटिंग" },
  capacity: { en: "Room capacity", hi: "कमरे की क्षमता" },
  imposters: { en: "Imposters", hi: "इम्पोस्टर" },
  imposterCapHint: { en: "Up to {n} for a room of {c}.", hi: "{c} खिलाड़ियों के कमरे में अधिकतम {n}।" },
  mode: { en: "Discussion mode", hi: "चर्चा का तरीका" },
  modeClassic: { en: "IRL: talk in person", hi: "आमने-सामने: सामने बैठकर बात करें" },
  modeText: { en: "Text: chat in the app", hi: "टेक्स्ट: ऐप में चैट करें" },
  discussionTimer: { en: "Discussion timer", hi: "चर्चा का टाइमर" },
  votingTimer: { en: "Voting timer", hi: "वोटिंग का टाइमर" },
  noTimer: { en: "No timer (host advances)", hi: "कोई टाइमर नहीं (होस्ट आगे बढ़ाएगा)" },
  customTime: { en: "Custom…", hi: "अपना समय…" },
  minutes: { en: "min", hi: "मिनट" },
  seconds: { en: "sec", hi: "सेकंड" },
  maxTime: { en: "Max {t}, min 0:10", hi: "अधिकतम {t}, न्यूनतम 0:10" },
  anonymous: { en: "Anonymous voting", hi: "गुप्त वोटिंग" },
  anonymousOn: { en: "On: nobody sees who voted for whom", hi: "चालू: कौन किसे वोट देता है, कोई नहीं देख सकता" },
  anonymousOff: { en: "Off: votes are shown after each round", hi: "बंद: हर राउंड के बाद वोट दिखाए जाएँगे" },
  saveSettings: { en: "SAVE SETTINGS", hi: "सेटिंग सहेजें" },
  settingsSaved: { en: "Settings saved.", hi: "सेटिंग सहेज ली गईं।" },
  shareCode: { en: "Share this code with your friends", hi: "यह कोड अपने दोस्तों को बताएँ" },
  copy: { en: "Copy", hi: "कॉपी" },
  copied: { en: "Copied", hi: "कॉपी हो गया" },
  players: { en: "Players", hi: "खिलाड़ी" },
  host: { en: "HOST", hi: "होस्ट" },
  you: { en: "YOU", hi: "आप" },
  kick: { en: "Kick", hi: "निकालें" },
  startGame: { en: "START GAME", hi: "खेल शुरू करें" },
  waitingHost: { en: "Waiting for the host…", hi: "होस्ट का इंतज़ार…" },
  needPlayers: { en: "You need at least 3 players to start.", hi: "शुरू करने के लिए कम से कम 3 खिलाड़ी चाहिए।" },
  tooManyImposters: {
    en: "Too many imposters: {p} players allow at most {n}. Lower the imposter count in the room settings.",
    hi: "इम्पोस्टर बहुत ज़्यादा हैं: {p} खिलाड़ियों के लिए अधिकतम {n} हो सकते हैं। कमरे की सेटिंग में इम्पोस्टर कम करें।"
  },
  leaveRoom: { en: "Leave room", hi: "कमरा छोड़ें" },
  youAreCivilian: { en: "You are a CIVILIAN", hi: "आप सिविलियन हैं" },
  youAreImposter: { en: "You are the IMPOSTER", hi: "आप इम्पोस्टर हैं" },
  secretWord: { en: "Secret word", hi: "गुप्त शब्द" },
  hint: { en: "Hint", hi: "संकेत" },
  category: { en: "Category", hi: "श्रेणी" },
  teammates: { en: "Fellow imposters", hi: "आपके साथी इम्पोस्टर" },
  noTeammates: { en: "None. You are alone.", hi: "कोई नहीं। आप अकेले हैं।" },
  imposterHelp: { en: "You do not know the word. Blend in using the hint.", hi: "आपको शब्द नहीं पता। संकेत की मदद से घुल-मिल जाएँ।" },
  civilianHelp: { en: "Describe the word without giving it away.", hi: "शब्द बताए बिना उसका वर्णन करें।" },
  startDiscussion: { en: "START DISCUSSION", hi: "चर्चा शुरू करें" },
  memoriseRole: { en: "Memorise your role, then wait for the host.", hi: "अपनी भूमिका याद करें, फिर होस्ट का इंतज़ार करें।" },
  round: { en: "Round {n}", hi: "राउंड {n}" },
  discussion: { en: "Discussion", hi: "चर्चा" },
  voting: { en: "Voting", hi: "वोटिंग" },
  timeLeft: { en: "Time left", hi: "बचा हुआ समय" },
  noTimerLabel: { en: "No timer", hi: "कोई टाइमर नहीं" },
  classicHint: { en: "Talk in person. When you are ready, the host opens voting.", hi: "आमने-सामने बात करें। तैयार होने पर होस्ट वोटिंग खोलेगा।" },
  startVoting: { en: "START VOTING", hi: "वोटिंग शुरू करें" },
  endVoting: { en: "END VOTING", hi: "वोटिंग खत्म करें" },
  votesProgress: { en: "{v} of {n} voted. The host can end voting at {m}.", hi: "{n} में से {v} ने वोट दिया। होस्ट {m} वोट पर वोटिंग खत्म कर सकता है।" },
  pickSuspect: { en: "Who is the imposter?", hi: "इम्पोस्टर कौन है?" },
  castVote: { en: "VOTE", hi: "वोट दें" },
  changeVote: { en: "CHANGE VOTE", hi: "वोट बदलें" },
  voteSaved: { en: "Your vote: {name}. You can change it until voting closes.", hi: "आपका वोट: {name}। वोटिंग बंद होने तक आप इसे बदल सकते हैं।" },
  revoteNotice: { en: "Tie! Vote again. Only the tied players can be chosen.", hi: "बराबरी! फिर से वोट करें। केवल बराबर वाले खिलाड़ी चुने जा सकते हैं।" },
  ejectedYou: {
    en: "You were ejected. You can still watch and chat with other ejected players.",
    hi: "आपको बाहर कर दिया गया है। आप देख सकते हैं और बाहर हुए खिलाड़ियों से चैट कर सकते हैं।"
  },
  voted: { en: "voted", hi: "वोट दिया" },
  showRole: { en: "Show my role", hi: "मेरी भूमिका दिखाएँ" },
  hideRole: { en: "Hide", hi: "छिपाएँ" },
  chat: { en: "Chat", hi: "चैट" },
  chatPlaceholder: { en: "Type a message…", hi: "संदेश लिखें…" },
  send: { en: "SEND", hi: "भेजें" },
  chatEmpty: { en: "No messages yet.", hi: "अभी कोई संदेश नहीं।" },
  deadChatHint: {
    en: "Ejected chat: only ejected players see what you write. You can read everyone.",
    hi: "बाहर हुए खिलाड़ियों की चैट: आप जो लिखते हैं वह केवल बाहर हुए खिलाड़ी देखते हैं। आप सबकी चैट पढ़ सकते हैं।"
  },
  ejectedTag: { en: "ejected", hi: "बाहर" },
  roundResult: { en: "Round {n} result", hi: "राउंड {n} का नतीजा" },
  wasImposter: { en: "{name} was an IMPOSTER!", hi: "{name} इम्पोस्टर था!" },
  wasCivilian: { en: "{name} was a civilian.", hi: "{name} सिविलियन था।" },
  nobodyEjected: { en: "Nobody was ejected.", hi: "किसी को बाहर नहीं किया गया।" },
  nobodyTie: { en: "The revote was tied again.", hi: "दोबारा वोट में भी बराबरी रही।" },
  nobodyVotes: { en: "Not enough players voted.", hi: "पर्याप्त खिलाड़ियों ने वोट नहीं दिया।" },
  imposterLeft1: { en: "1 imposter is still hiding.", hi: "1 इम्पोस्टर अब भी छिपा है।" },
  imposterLeftN: { en: "{n} imposters are still hiding.", hi: "{n} इम्पोस्टर अब भी छिपे हैं।" },
  nextRound: { en: "NEXT ROUND", hi: "अगला राउंड" },
  votesLabel: { en: "Votes", hi: "वोट" },
  earlierTotals: { en: "Totals from earlier matches", hi: "पिछले मैचों का कुल स्कोर" },
  nextRoundSettings: { en: "Room settings for the next round", hi: "अगले राउंड के लिए कमरे की सेटिंग" },
  civiliansWin: { en: "CIVILIANS WIN", hi: "सिविलियन जीते" },
  impostersWin: { en: "IMPOSTERS WIN", hi: "इम्पोस्टर जीते" },
  matchEnded: { en: "MATCH ENDED", hi: "मैच खत्म" },
  wordWas: { en: "The secret word was", hi: "गुप्त शब्द था" },
  scoreboard: { en: "Scoreboard", hi: "स्कोरबोर्ड" },
  thisMatch: { en: "This match", hi: "यह मैच" },
  total: { en: "Total", hi: "कुल" },
  byRound: { en: "By round", hi: "राउंड के हिसाब से" },
  roleCivilian: { en: "Civilian", hi: "सिविलियन" },
  roleImposter: { en: "Imposter", hi: "इम्पोस्टर" },
  playAgain: { en: "PLAY AGAIN", hi: "फिर से खेलें" },
  backToLobby: { en: "BACK TO LOBBY", hi: "लॉबी में लौटें" },
  saveFirst: { en: "Save your settings first.", hi: "पहले सेटिंग सहेजें।" },
  loadingRole: { en: "Loading your role…", hi: "आपकी भूमिका लोड हो रही है…" },
  outcomeCivilians: { en: "The civilians found every imposter.", hi: "सिविलियन ने सभी इम्पोस्टर पकड़ लिए।" },
  outcomeImposters: { en: "The imposters survived.", hi: "इम्पोस्टर बच निकले।" }
} as const;

export type StringKey = keyof typeof STRINGS;

export function fmt(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ""));
}

export function text(key: StringKey, hindi: boolean, vars?: Record<string, string | number>): string {
  const entry = STRINGS[key];
  return hindi ? `${fmt(entry.en, vars)} / ${fmt(entry.hi, vars)}` : fmt(entry.en, vars);
}
