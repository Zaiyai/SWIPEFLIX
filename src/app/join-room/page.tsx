"use client";

import Header from "@/components/Header";
import { IonIcon, MaterialIcon, OcticonIcon } from "@/components/Icons";
import { useTheme } from "@/theme/ThemeProvider";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

const HELP_STEPS = [
  {
    title: "Join or Create a Room",
    description: "Enter a shared room code and nickname, or host a new party.",
  },
  {
    title: "Swipe Movie Posters",
    description: "Swipe right to match, left to pass, or tap to flip for details.",
  },
  {
    title: "Instant Match Party",
    description: "When everyone swipes right on the same movie, it's a match.",
  },
];

const makeRoomCode = () => `FLIX-${Math.floor(1000 + Math.random() * 9000)}`;

export default function JoinRoomPage() {
  const router = useRouter();
  const { colors, typography } = useTheme();

  const [code, setCode] = useState("");
  const [nick, setNick] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [createdCode, setCreatedCode] = useState("FLIX-9102");
  const [copied, setCopied] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const handleJoin = async (targetCode?: string) => {
    const cleanCode = (targetCode ?? code).trim().toUpperCase();
    if (!cleanCode || isSubmitting) return;
    setJoinError(null);
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(cleanCode)}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: nick.trim() || "Guest Explorer" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setJoinError(data.error || "Unable to join room.");
        return;
      }
      const qs = new URLSearchParams({
        code: data.room.code,
        nick: data.player.nickname,
      });
      if (data.room.status === "playing") {
        router.push(`/swiping?${qs.toString()}`);
      } else if (data.room.status === "finished") {
        router.push(`/results?${qs.toString()}`);
      } else if (data.player.isHost) {
        router.push(`/lobby?${qs.toString()}`);
      } else {
        router.push(`/guest-lobby?${qs.toString()}`);
      }
    } catch {
      setJoinError("Network error while joining room.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    handleJoin();
  };

  const handlePaste = async () => {
    try {
      if (navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        const cleaned = text.trim().toUpperCase();
        if (cleaned) {
          setCode(cleaned.slice(0, 9));
          return;
        }
      }
    } catch {
      // Clipboard access is optional; leave the code unchanged when unavailable.
    }
    setCode("FLIX-8429");
  };

  const openCreate = async () => {
    if (isCreating) return;
    setIsCreating(true);
    setJoinError(null);
    setCopied(false);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: nick.trim() || "Host" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setJoinError(data.error || "Could not create room.");
        return;
      }
      setCreatedCode(data.room.code);
      setShowCreate(true);
    } catch {
      setJoinError("Network error while creating room.");
    } finally {
      setIsCreating(false);
    }
  };

  const closeCreate = () => setShowCreate(false);

  const copyCreatedLink = async () => {
    try {
      const shareUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}/join-room?code=${createdCode}`
          : createdCode;
      await navigator.clipboard?.writeText(shareUrl);
    } catch {
      // Copy may be blocked by browser permissions; the code remains selectable.
    }
    setCopied(true);
  };

  const launchCreatedRoom = () => {
    const qs = new URLSearchParams({
      code: createdCode,
      nick: nick.trim() || "Host",
    });
    router.push(`/lobby?${qs.toString()}`);
  };

  const fieldStyle = {
    backgroundColor: colors.surfaceContainerHigh,
    borderColor: `${colors.outlineVariant}80`,
    color: colors.onSurface,
  };

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: colors.surface }}>
      <Header
        rightActions={
          <button
            type="button"
            onClick={() => setShowHelp(true)}
            className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition-opacity hover:opacity-90"
            style={{ backgroundColor: `${colors.surfaceContainerHigh}99` }}
            aria-label="Help and information"
          >
            <span
              style={{
                color: colors.onSurfaceVariant,
                fontFamily: typography.labelMd.fontFamily,
                fontSize: 18,
                fontWeight: 700,
              }}
            >
              ?
            </span>
          </button>
        }
      />

      <main className="relative flex-1 w-full overflow-hidden pt-16">
        <div
          className="pointer-events-none absolute -top-32 left-1/2 h-[340px] w-[720px] -translate-x-1/2 rounded-full blur-[130px]"
          style={{ backgroundColor: `${colors.primaryContainer}26` }}
        />
        <div
          className="pointer-events-none absolute top-1/3 -left-48 h-[400px] w-[400px] rounded-full blur-[100px]"
          style={{ backgroundColor: `${colors.surfaceContainerHigh}66` }}
        />

        <div className="relative z-10 mx-auto flex w-full max-w-[1152px] flex-col px-4 pb-8 pt-10 md:px-8 lg:px-14 lg:pt-14">
          <div className="grid items-stretch gap-6 lg:grid-cols-12">
            <section
              className="group relative overflow-hidden rounded-xl p-6 text-center shadow-xl md:p-8 lg:col-span-7 lg:p-10"
              style={{ backgroundColor: colors.surfaceContainerLow }}
            >
              <div
                className="pointer-events-none absolute right-0 top-0 h-80 w-80 rounded-full blur-3xl"
                style={{ backgroundColor: `${colors.primaryContainer}1A` }}
              />
              <div className="relative flex h-full flex-col justify-center">
                <h1
                  className="mb-2 uppercase"
                  style={{
                    color: colors.onSurface,
                    fontFamily: typography.displayHeroMobile.fontFamily,
                    fontSize: "clamp(44px, 6vw, 72px)",
                    lineHeight: "0.95",
                    letterSpacing: "0.04em",
                  }}
                >
                  Join a Watch Party
                </h1>
                <p
                  className="mx-auto mb-7 max-w-lg"
                  style={{
                    color: colors.secondary,
                    fontFamily: typography.bodyMd.fontFamily,
                    fontSize: 14,
                    lineHeight: "20px",
                  }}
                >
                  Enter your shared party ticket or passkey to stream instantly in sync with your friends.
                </p>

                <form onSubmit={handleSubmit} className="space-y-4 text-left">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="room-code-input"
                        className="uppercase"
                        style={{
                          color: colors.onSurface,
                          fontFamily: typography.labelMd.fontFamily,
                          fontSize: 12,
                          letterSpacing: "0.06em",
                        }}
                      >
                        Room Passcode <span style={{ color: colors.primaryContainer }}>*</span>
                      </label>
                      <button
                        type="button"
                        onClick={handlePaste}
                        className="flex items-center gap-1 hover:opacity-80"
                        style={{ color: colors.primaryContainer }}
                      >
                        <OcticonIcon name="paste" size={16} />
                        <span style={{ fontFamily: typography.labelSm.fontFamily, fontSize: 10 }}>Paste</span>
                      </button>
                    </div>
                    <div className="relative">
                      <MaterialIcon
                        name="key"
                        size={20}
                        color={colors.secondary}
                        className="absolute left-4 top-1/2 -translate-y-1/2"
                      />
                      <input
                        id="room-code-input"
                        type="text"
                        maxLength={9}
                        required
                        placeholder="FLIX-0000"
                        value={code}
                        onChange={(event) => setCode(event.target.value.toUpperCase())}
                        className="w-full rounded-lg border py-4 pl-12 pr-4 uppercase outline-none transition-all focus:border-white/40"
                        style={{
                          ...fieldStyle,
                          fontFamily: typography.headlineSm.fontFamily,
                          fontSize: 18,
                          letterSpacing: "0.15em",
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="nickname-input"
                        className="uppercase"
                        style={{
                          color: colors.onSurface,
                          fontFamily: typography.labelMd.fontFamily,
                          fontSize: 12,
                          letterSpacing: "0.06em",
                        }}
                      >
                        Display Alias <span style={{ color: colors.primaryContainer }}>*</span>
                      </label>
                      <span style={{ color: colors.secondary, fontSize: 12 }}>
                        {nick.length}/12
                      </span>
                    </div>
                    <div className="relative">
                      <MaterialIcon
                        name="badge"
                        size={20}
                        color={colors.secondary}
                        className="absolute left-4 top-1/2 -translate-y-1/2"
                      />
                      <input
                        id="nickname-input"
                        type="text"
                        maxLength={12}
                        required
                        placeholder="e.g. Alex"
                        value={nick}
                        onChange={(event) => setNick(event.target.value)}
                        className="w-full rounded-lg border py-4 pl-12 pr-4 outline-none transition-all focus:border-white/40"
                        style={{ ...fieldStyle, fontFamily: typography.bodyLg.fontFamily, fontSize: 16 }}
                      />
                    </div>
                  </div>

                  {joinError && (
                    <p
                      role="alert"
                      className="rounded-lg border px-3 py-2 text-xs"
                      style={{
                        backgroundColor: "rgba(229,9,20,0.12)",
                        borderColor: "rgba(229,9,20,0.4)",
                        color: colors.primary,
                      }}
                    >
                      {joinError}
                    </p>
                  )}

                  <div className="flex flex-col items-stretch gap-3 pt-2 sm:flex-row">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="btn-press flex flex-1 items-center justify-center gap-2 rounded-lg px-8 py-4 uppercase disabled:opacity-60"
                      style={{
                        backgroundColor: colors.primaryContainer,
                        color: colors.onPrimaryContainer,
                        boxShadow: "0 0 24px rgba(229,9,20,0.4)",
                        fontFamily: typography.labelMd.fontFamily,
                        fontSize: 12,
                        letterSpacing: "0.06em",
                      }}
                    >
                      <span>{isSubmitting ? "Joining..." : "Join Room"}</span>
                      <IonIcon name="arrow-forward" size={18} />
                    </button>
                  </div>
                </form>

                <button
                  type="button"
                  onClick={() => handleJoin("FLIX-8429")}
                  className="mx-auto mt-5 flex items-center gap-2 text-left"
                >
                  <MaterialIcon name="history" size={16} color={colors.primaryContainer} />
                  <span style={{ color: colors.secondary, fontSize: 12 }}>
                    Recent room <b style={{ color: colors.onSurface }}>FLIX-8429</b> · Rejoin
                  </span>
                </button>
              </div>
            </section>

            <section
              className="relative flex flex-col justify-between overflow-hidden rounded-xl p-6 shadow-xl md:p-8 lg:col-span-5"
              style={{ backgroundColor: colors.surfaceContainerLow }}
            >
              <div
                className="pointer-events-none absolute -bottom-16 -right-16 h-60 w-60 rounded-full blur-2xl"
                style={{ backgroundColor: `${colors.surfaceContainerHigh}99` }}
              />
              <div className="relative">
                <div className="mb-3 flex items-center justify-between">
                  <span
                    className="uppercase"
                    style={{ color: colors.secondary, fontFamily: typography.labelMd.fontFamily, fontSize: 12, letterSpacing: "0.08em" }}
                  >
                    Room Director
                  </span>
                </div>
                <h2
                  className="mb-2 uppercase"
                  style={{ color: colors.onSurface, fontFamily: typography.headlineLg.fontFamily, fontSize: 40, lineHeight: "44px", letterSpacing: "0.03em" }}
                >
                  Or Host a Party
                </h2>
                <p className="mb-6" style={{ color: colors.secondary, fontSize: 14, lineHeight: "20px" }}>
                  Start your private theater, curate the watchlist, and command synchronized playback.
                </p>

                <div className="mb-8 space-y-2">
                  {[
                    ["group_add", "No Guest Limit", "Invite friends with synchronized playback."],
                    ["how_to_vote", "Live Swipe Decisions", "Let the group resolve what to watch."],
                    ["graphic_eq", "Reactions & Audio", "Share reactions in real time."],
                  ].map(([icon, title, description]) => (
                    <div key={title} className="flex items-start gap-3 rounded-lg p-3" style={{ backgroundColor: colors.surfaceContainer }}>
                      <MaterialIcon name={icon} size={20} color={colors.primaryContainer} className="mt-0.5" />
                      <div>
                        <div style={{ color: colors.onSurface, fontFamily: typography.headlineSm.fontFamily, fontSize: 14, fontWeight: 600 }}>
                          {title}
                        </div>
                        <div style={{ color: colors.secondary, fontSize: 12, lineHeight: "16px" }}>{description}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={openCreate}
                  className="btn-press flex w-full items-center justify-center gap-2 rounded-lg px-6 py-4 uppercase"
                  style={{
                    backgroundColor: colors.surfaceContainerHigh,
                    color: colors.onSurface,
                    fontFamily: typography.labelMd.fontFamily,
                    fontSize: 12,
                    letterSpacing: "0.06em",
                  }}
                >
                  <MaterialIcon name="add_circle" size={20} />
                  <span>Create a Room</span>
                </button>
                <p className="mt-2 text-center" style={{ color: colors.secondary, fontSize: 12 }}>
                  Instant room link copied directly to your clipboard
                </p>
              </div>
            </section>
          </div>

          <footer
            className="mt-10 flex flex-col items-center justify-between gap-4 rounded-xl px-5 py-4 md:flex-row"
            style={{ backgroundColor: colors.surfaceContainerLowest }}
          >
            <div className="flex items-center gap-4">
              <div
                className="flex h-6 items-center rounded px-2"
                style={{ backgroundColor: colors.surfaceContainerHighest, color: colors.onSurface, fontFamily: typography.headlineSm.fontFamily, fontSize: 12, fontWeight: 700 }}
              >
                TMDB
              </div>
              <p className="max-w-2xl" style={{ color: colors.secondary, fontSize: 12, lineHeight: "16px" }}>
                This product uses the TMDB API but is not endorsed or certified by TMDB. Film titles, promotional imagery, metadata, and synopses are provided by The Movie Database.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-4">
              <a href="/rules" className="uppercase hover:opacity-80" style={{ color: colors.secondary, fontFamily: typography.labelSm.fontFamily, fontSize: 10 }}>Party Guidelines</a>
              <span style={{ color: colors.secondary }}>•</span>
              <button type="button" onClick={() => setShowHelp(true)} className="uppercase hover:opacity-80" style={{ color: colors.secondary, fontFamily: typography.labelSm.fontFamily, fontSize: 10 }}>Sync Troubleshooting</button>
            </div>
          </footer>
        </div>
      </main>

      {showCreate && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby="create-room-title">
          <button type="button" onClick={closeCreate} className="absolute inset-0 cursor-default" aria-label="Close create room dialog" />
          <div className="relative w-full max-w-md rounded-xl p-8 shadow-2xl" style={{ backgroundColor: colors.surfaceContainerLow }}>
            <button type="button" onClick={closeCreate} className="absolute right-4 top-4" aria-label="Close">
              <IonIcon name="close" size={24} color={colors.secondary} />
            </button>
            <span className="uppercase" style={{ color: colors.primaryFixedDim, fontFamily: typography.labelSm.fontFamily, fontSize: 10 }}>Host Wizard</span>
            <h3 id="create-room-title" className="mb-2 mt-1 uppercase" style={{ color: colors.onSurface, fontFamily: typography.headlineLg.fontFamily, fontSize: 40, lineHeight: "44px" }}>
              Creating Theater
            </h3>
            <p className="mb-6" style={{ color: colors.secondary, fontSize: 14 }}>
              Your private room is ready for instant deck synchronization.
            </p>
            <div className="space-y-4">
              <div className="rounded-lg p-4" style={{ backgroundColor: colors.surfaceContainer }}>
                <div className="mb-1 uppercase" style={{ color: colors.secondary, fontFamily: typography.labelSm.fontFamily, fontSize: 10 }}>Your Generated Invite Code</div>
                <div className="flex items-center justify-between gap-3">
                  <span className="tracking-widest" style={{ color: colors.onSurface, fontFamily: typography.headlineMd.fontFamily, fontSize: 22 }}>{createdCode}</span>
                  <button type="button" onClick={copyCreatedLink} className="rounded px-3 py-2 uppercase" style={{ backgroundColor: colors.surfaceContainerHigh, color: copied ? colors.primary : colors.onSurface, fontFamily: typography.labelSm.fontFamily, fontSize: 10 }}>
                    {copied ? "Copied!" : "Copy Link"}
                  </button>
                </div>
              </div>
              <button type="button" onClick={launchCreatedRoom} className="btn-press flex w-full items-center justify-center gap-2 rounded-lg py-4 uppercase" style={{ backgroundColor: colors.primaryContainer, color: colors.onPrimaryContainer, fontFamily: typography.labelMd.fontFamily, fontSize: 12, boxShadow: "0 0 20px rgba(229,9,20,0.4)" }}>
                <span>Launch Watch Party Room</span>
                <MaterialIcon name="play_arrow" size={18} />
              </button>
            </div>
          </div>
        </div>
      )}

      {showHelp && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-5" role="dialog" aria-modal="true" aria-labelledby="help-modal-title">
          <button type="button" onClick={() => setShowHelp(false)} className="absolute inset-0 cursor-default" aria-label="Close Help and Information" />
          <div className="relative w-full max-w-[380px] rounded-2xl border p-6" style={{ backgroundColor: colors.surfaceContainer, borderColor: `${colors.outlineVariant}33`, boxShadow: "0 16px 28px rgba(0,0,0,0.55)" }}>
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 id="help-modal-title" className="uppercase" style={{ color: colors.onSurface, fontFamily: typography.headlineLg.fontFamily, fontSize: 22, letterSpacing: "0.05em" }}>How Swipeflix Works</h2>
              <button type="button" onClick={() => setShowHelp(false)} className="flex h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: colors.surfaceContainerHigh }} aria-label="Close">
                <IonIcon name="close" size={18} color={colors.onSurface} />
              </button>
            </div>
            <div className="flex flex-col gap-4">
              {HELP_STEPS.map((step, index) => (
                <div key={step.title} className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: colors.surfaceContainerHigh, color: colors.primaryContainer, fontFamily: typography.headlineLg.fontFamily }}>{`0${index + 1}`}</div>
                  <div>
                    <div style={{ color: colors.onSurface, fontFamily: typography.headlineSm.fontFamily, fontSize: 15 }}>{step.title}</div>
                    <div style={{ color: colors.secondary, fontSize: 13, lineHeight: "18px" }}>{step.description}</div>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setShowHelp(false)} className="btn-press mt-5 w-full rounded-xl py-3 uppercase" style={{ backgroundColor: colors.primaryContainer, color: colors.onPrimaryContainer, fontFamily: typography.headlineLg.fontFamily, fontSize: 20, letterSpacing: "0.05em" }}>
              Got it, let&apos;s watch
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
