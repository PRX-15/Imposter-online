// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, type PrivateRole, type PublicRoom } from "@imposter/game-engine";
import type { GameClient } from "../lib/game-client";
import { LangProvider } from "./lang";
import { ChatPanel } from "./ChatPanel";
import { TimerInput } from "./TimerInput";
import { FinishedScreen, HomeScreen, LobbyScreen, PlayScreen, ResultsScreen } from "./screens";

afterEach(cleanup);

const ok = () => Promise.resolve({ ok: true });
function makeClient(overrides: Partial<GameClient> = {}): GameClient {
  return {
    room: null, me: null, role: null, chat: [], connected: true, slow: false, notice: null, error: "", busy: false, myVote: null,
    serverNow: () => Date.now(), clearError: vi.fn(), clearNotice: vi.fn(),
    create: vi.fn(ok), join: vi.fn(ok), saveSettings: vi.fn(ok), kick: vi.fn(ok), start: vi.fn(ok),
    changePhase: vi.fn(ok), vote: vi.fn(ok), sendChat: vi.fn(() => Promise.resolve("")), leave: vi.fn(),
    ...overrides
  } as GameClient;
}

const names = ["Host", "Asha", "Ravi", "Meera", "Kabir"];
function makeRoom(overrides: Partial<PublicRoom> = {}): PublicRoom {
  return {
    id: "r", code: "ABCDE", status: "playing", phase: "voting", hostPlayerId: "p0",
    settings: { ...DEFAULT_SETTINGS, maxPlayers: 10, discussionSeconds: 0, votingSeconds: 0 },
    players: names.map((name, i) => ({ id: `p${i}`, name, connected: true, isHost: i === 0, eliminated: false })),
    votedPlayerIds: [], voteCount: 0, votesNeeded: 3, votingRound: 1, tieCount: 0, pendingTieCandidates: [], ballotId: 1,
    matchScores: {}, matchesPlayed: 0, outcome: null, remainingImposters: 1, imposterLimit: 1, revealedRoles: {},
    deadline: null, serverNow: Date.now(), result: null, report: null,
    ...overrides
  };
}
const civilian: PrivateRole = { role: "civilian", word: "Tea", word_hi: "चाय", hint: null, hint_hi: null, category: "Drinks", category_hi: "पेय" };

const voteOption = (name: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(".voteOption")).find((el) => el.textContent?.includes(name))!;
const scoreRow = (name: string) => Array.from(document.querySelectorAll<HTMLElement>(".scoreRow")).find((el) => el.textContent?.includes(name))!;

const renderWith = (ui: React.ReactElement, hindi = false) => render(<LangProvider hindi={hindi}>{ui}</LangProvider>);

describe("home", () => {
  it("needs a nickname before creating and sends the chosen settings", async () => {
    const client = makeClient();
    renderWith(<HomeScreen client={client} />);
    const create = screen.getAllByRole("button", { name: /create room/i }).at(-1)!;
    expect(create).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText("Nickname"), { target: { value: "PRX" } });
    expect(create).toBeEnabled();
    fireEvent.click(create);
    await waitFor(() => expect(client.create).toHaveBeenCalledTimes(1));
    const [nickname, settings] = (client.create as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(nickname).toBe("PRX");
    expect(settings).toMatchObject({ maxPlayers: 10, imposterCount: 1, anonymousVoting: true });
  });
  it("shows Hindi next to English only when Hindi is on", () => {
    const { unmount } = renderWith(<HomeScreen client={makeClient()} />);
    expect(screen.queryByText("उपनाम")).toBeNull();
    unmount();
    renderWith(<HomeScreen client={makeClient()} />, true);
    expect(screen.getAllByText("उपनाम").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Nickname/).length).toBeGreaterThan(0); // English is still there
  });
  it("lets a player join with a code", async () => {
    const client = makeClient();
    renderWith(<HomeScreen client={client} />);
    fireEvent.click(screen.getAllByRole("button", { name: /join room/i })[0]);
    fireEvent.change(screen.getByPlaceholderText("Nickname"), { target: { value: "Asha" } });
    fireEvent.change(screen.getByPlaceholderText("ABCDE"), { target: { value: "xk4m9" } });
    fireEvent.click(screen.getAllByRole("button", { name: /join room/i }).at(-1)!);
    await waitFor(() => expect(client.join).toHaveBeenCalledWith("XK4M9", "Asha"));
  });
});

describe("lobby", () => {
  it("blocks START with a message when there are too many imposters for the joined players", () => {
    const room = makeRoom({ phase: "lobby", status: "lobby", settings: { ...DEFAULT_SETTINGS, maxPlayers: 20, imposterCount: 2 }, imposterLimit: 1 });
    renderWith(<LobbyScreen client={makeClient({ room, me: { code: "ABCDE", playerId: "p0" } })} room={room} meId="p0" />);
    expect(screen.getByText(/Too many imposters: 5 players allow at most 1/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /start game/i })).toBeDisabled();
  });
  it("lets the host start and kick, but not ordinary players", () => {
    const room = makeRoom({ phase: "lobby", status: "lobby" });
    const client = makeClient({ room });
    const { unmount } = renderWith(<LobbyScreen client={client} room={room} meId="p0" />);
    expect(screen.getByRole("button", { name: /start game/i })).toBeEnabled();
    fireEvent.click(screen.getAllByRole("button", { name: /kick/i })[0]);
    expect(client.kick).toHaveBeenCalledWith("p1");
    unmount();
    renderWith(<LobbyScreen client={client} room={room} meId="p2" />);
    expect(screen.queryByRole("button", { name: /start game/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /kick/i })).toBeNull();
  });
});

describe("voting", () => {
  it("lists everyone but yourself, casts a vote and allows changing it", async () => {
    const room = makeRoom();
    const client = makeClient({ room, role: civilian });
    const { rerender } = renderWith(<PlayScreen client={client} room={room} meId="p1" />);
    const options = document.querySelectorAll(".voteOption");
    expect(options).toHaveLength(4);
    expect(voteOption("Asha")).toBeUndefined(); // that is me
    fireEvent.click(voteOption("Ravi"));
    fireEvent.click(screen.getByRole("button", { name: /^vote$/i }));
    await waitFor(() => expect(client.vote).toHaveBeenCalledWith("p2"));

    // the server confirmed: the vote is remembered for this ballot, even when others vote
    const voted = makeClient({ room: makeRoom({ votedPlayerIds: ["p1", "p3"], voteCount: 2 }), role: civilian, myVote: { ballotId: 1, target: "p2" } });
    rerender(<LangProvider hindi={false}><PlayScreen client={voted} room={voted.room!} meId="p1" /></LangProvider>);
    expect(screen.getByText(/Your vote: Ravi/)).toBeInTheDocument();
    const change = screen.getByRole("button", { name: /change vote/i });
    expect(change).toBeDisabled(); // same target as the saved vote
    fireEvent.click(voteOption("Meera"));
    expect(change).toBeEnabled();
    fireEvent.click(change);
    await waitFor(() => expect(voted.vote).toHaveBeenCalledWith("p3"));
  });
  it("forgets the old selection when a new ballot opens", () => {
    const room = makeRoom({ ballotId: 2 });
    const client = makeClient({ room, role: civilian, myVote: { ballotId: 1, target: "p2" } });
    renderWith(<PlayScreen client={client} room={room} meId="p1" />);
    expect(screen.queryByText(/Your vote:/)).toBeNull();
    expect(screen.getByRole("button", { name: /^vote$/i })).toBeDisabled();
  });
  it("only offers the tied players in a revote", () => {
    const room = makeRoom({ pendingTieCandidates: ["p2", "p3"], tieCount: 1 });
    renderWith(<PlayScreen client={makeClient({ room, role: civilian })} room={room} meId="p1" />);
    expect(document.querySelectorAll(".voteOption")).toHaveLength(2);
    expect(screen.getByText(/Tie! Vote again/)).toBeInTheDocument();
  });
  it("only lets the host end voting once half of the living players voted", () => {
    const base = makeRoom({ voteCount: 2, votedPlayerIds: ["p0", "p1"] });
    const client = makeClient({ room: base, role: civilian });
    const { unmount } = renderWith(<PlayScreen client={client} room={base} meId="p0" />);
    expect(screen.getByRole("button", { name: /end voting/i })).toBeDisabled();
    expect(screen.getByText(/2 of 5 voted. The host can end voting at 3./)).toBeInTheDocument();
    unmount();
    const enough = makeRoom({ voteCount: 3, votedPlayerIds: ["p0", "p1", "p2"] });
    renderWith(<PlayScreen client={makeClient({ room: enough, role: civilian })} room={enough} meId="p0" />);
    expect(screen.getByRole("button", { name: /end voting/i })).toBeEnabled();
  });
  it("hides the voting list from ejected players and tells them about the ejected chat", () => {
    const room = makeRoom({ settings: { ...DEFAULT_SETTINGS, mode: "text" }, players: names.map((name, i) => ({ id: `p${i}`, name, connected: true, isHost: i === 0, eliminated: i === 3 })), revealedRoles: { p3: "civilian" } });
    renderWith(<PlayScreen client={makeClient({ room, role: civilian })} room={room} meId="p3" />);
    expect(document.querySelectorAll(".voteOption")).toHaveLength(0);
    expect(screen.getAllByText(/only ejected players see what you write/).length).toBeGreaterThan(0);
  });
  it("shows the chat in text mode (discussion and voting) and not in IRL mode", () => {
    const text = makeRoom({ settings: { ...DEFAULT_SETTINGS, mode: "text" } });
    const { unmount } = renderWith(<PlayScreen client={makeClient({ room: text, role: civilian })} room={text} meId="p1" />);
    expect(screen.getByPlaceholderText("Type a message…")).toBeInTheDocument();
    unmount();
    const irl = makeRoom({ phase: "discussion" });
    renderWith(<PlayScreen client={makeClient({ room: irl, role: civilian })} room={irl} meId="p1" />);
    expect(screen.queryByPlaceholderText("Type a message…")).toBeNull();
    expect(screen.getByText(/Talk in person/)).toBeInTheDocument();
  });
  it("shows the countdown as mm:ss", () => {
    const room = makeRoom({ phase: "discussion", deadline: Date.now() + 125_000 });
    renderWith(<PlayScreen client={makeClient({ room, role: civilian })} room={room} meId="p1" />);
    expect(screen.getByText(/^2:0[4-5]$/)).toBeInTheDocument();
  });
});

describe("results", () => {
  const players = names.map((name, i) => ({ id: `p${i}`, name, connected: true, isHost: i === 0, eliminated: i === 2 }));
  it("reveals the ejected player's role and the imposters that remain", () => {
    const room = makeRoom({
      phase: "results", players, remainingImposters: 1, revealedRoles: { p2: "civilian" },
      result: { totals: {}, leaders: ["p2"], caught: false, eliminatedPlayerId: "p2", eliminatedRole: "civilian" }
    });
    renderWith(<ResultsScreen client={makeClient({ room })} room={room} meId="p0" />);
    expect(screen.getByText("Ravi was a civilian.")).toBeInTheDocument();
    expect(screen.getAllByText("1 imposter is still hiding.").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /next round/i })).toBeEnabled();
  });
  it("announces a caught imposter and explains a tie", () => {
    const caught = makeRoom({ phase: "results", players, result: { totals: {}, leaders: ["p2"], caught: true, eliminatedPlayerId: "p2", eliminatedRole: "imposter" } });
    const { unmount } = renderWith(<ResultsScreen client={makeClient({ room: caught })} room={caught} meId="p1" />);
    expect(screen.getByText("Ravi was an IMPOSTER!")).toBeInTheDocument();
    unmount();
    const tie = makeRoom({ phase: "results", result: { totals: {}, leaders: ["p1", "p2"], caught: false, eliminatedPlayerId: null, eliminatedRole: null } });
    renderWith(<ResultsScreen client={makeClient({ room: tie })} room={tie} meId="p1" />);
    expect(screen.getByText("Nobody was ejected.")).toBeInTheDocument();
    expect(screen.getByText("The revote was tied again.")).toBeInTheDocument();
  });
  it("never shows live scores between rounds", () => {
    const room = makeRoom({ phase: "results", result: { totals: {}, leaders: [], caught: false, eliminatedPlayerId: null, eliminatedRole: null } });
    renderWith(<ResultsScreen client={makeClient({ room })} room={room} meId="p1" />);
    expect(screen.queryByText(/Scoreboard/)).toBeNull();
    expect(screen.queryByText(/Totals from earlier matches/)).toBeNull();
  });
});

describe("finished", () => {
  const report = {
    outcome: "civilians" as const, word: "Tea", word_hi: "चाय", category: "Drinks", category_hi: "पेय",
    roles: { p0: "civilian", p1: "imposter", p2: "civilian", p3: "civilian", p4: "civilian" } as const,
    rounds: [{ round: 1, ejectedPlayerId: "p1", points: { p0: 2, p1: -1, p2: 2, p3: 2, p4: 2 } }],
    points: { p0: 2, p1: -1, p2: 2, p3: 2, p4: 2 }
  };
  const room = makeRoom({ phase: "finished", status: "finished", outcome: "civilians", report: { ...report, roles: { ...report.roles } }, matchesPlayed: 2, matchScores: { p0: 5, p1: 0, p2: 3, p3: 1, p4: 2 } });
  it("reveals the word, roles and scores and lets the host rematch", () => {
    const client = makeClient({ room });
    renderWith(<FinishedScreen client={client} room={room} meId="p0" />);
    expect(screen.getByText("CIVILIANS WIN")).toBeInTheDocument();
    expect(screen.getByText("Tea")).toBeInTheDocument();
    expect(scoreRow("Asha")).toHaveTextContent("Imposter");
    expect(scoreRow("Asha")).toHaveTextContent("-1");
    fireEvent.click(screen.getByRole("button", { name: /play again/i }));
    expect(client.start).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /back to lobby/i }));
    expect(client.changePhase).toHaveBeenCalledWith("lobby");
  });
  it("does not offer a rematch to ordinary players", () => {
    renderWith(<FinishedScreen client={makeClient({ room })} room={room} meId="p2" />);
    expect(screen.queryByRole("button", { name: /play again/i })).toBeNull();
  });
});

describe("chat panel", () => {
  it("shows the server's rejection and keeps the draft", async () => {
    const onSend = vi.fn(() => Promise.resolve("Links and phone numbers are not allowed in chat."));
    renderWith(<ChatPanel lines={[]} ejected={false} onSend={onSend} />);
    const input = screen.getByPlaceholderText("Type a message…");
    fireEvent.change(input, { target: { value: "call 9876543210" } });
    fireEvent.click(screen.getByRole("button", { name: /send/i }));
    expect(await screen.findByText(/not allowed in chat/)).toBeInTheDocument();
    expect(input).toHaveValue("call 9876543210");
  });
  it("clears the draft after a successful send", async () => {
    const onSend = vi.fn(() => Promise.resolve(""));
    renderWith(<ChatPanel lines={[]} ejected={false} onSend={onSend} />);
    const input = screen.getByPlaceholderText("Type a message…");
    fireEvent.change(input, { target: { value: "hello" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(input).toHaveValue(""));
    expect(onSend).toHaveBeenCalledWith("hello");
  });
});

describe("timer input", () => {
  it("accepts a custom minutes:seconds time and clamps it to the maximum", () => {
    const onChange = vi.fn();
    renderWith(<TimerInput label="discussionTimer" value={437} max={1800} presets={[60, 120]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /^0?7:17$/ }));
    const [minutes, seconds] = screen.getAllByRole("spinbutton");
    expect(minutes).toHaveValue(7);
    expect(seconds).toHaveValue(17);
    fireEvent.change(minutes, { target: { value: "99" } });
    expect(onChange).toHaveBeenLastCalledWith(1800);
    fireEvent.change(seconds, { target: { value: "30" } });
    expect(onChange).toHaveBeenLastCalledWith(7 * 60 + 30);
  });
  it("offers presets and a no-timer option", () => {
    const onChange = vi.fn();
    renderWith(<TimerInput label="votingTimer" value={0} max={300} presets={[30, 60]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "No timer (host advances)" }));
    const sheet = within(screen.getByRole("dialog"));
    expect(sheet.getByRole("button", { name: "No timer (host advances)" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(sheet.getByRole("button", { name: /^0?1:00$/ }));
    expect(onChange).toHaveBeenCalledWith(60);
  });
});
