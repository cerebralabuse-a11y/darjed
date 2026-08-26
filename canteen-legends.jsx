import { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, Flame, ArrowUp, ArrowDown, X, Sparkles } from "lucide-react";

/* ---------------------------------------------------------
   CANTEEN LEGENDS — a live tier-ranking machine for the
   most important democratic exercise on campus: whose
   canteen order actually slaps.
--------------------------------------------------------- */

const TIERS = ["S", "A", "B", "C", "D", "F"];
const TIER_VALUE = { S: 10, A: 8, B: 6, C: 4, D: 2, F: 0 };
const TIER_COLOR = {
  S: "#D64125",
  A: "#E8A63D",
  B: "#2F6B4F",
  C: "#3D5A80",
  D: "#6B5B4D",
  F: "#3A2C22",
};
const TIER_LABEL = {
  S: "LEGENDARY",
  A: "EXCELLENT",
  B: "SOLID",
  C: "AVERAGE",
  D: "SKIP IT",
  F: "CRIME",
};

const SEED = [
  { id: "p1", name: "Vada Pav", icon: "🥔", tag: "Cart No. 3, Gate Side" },
  { id: "p2", name: "Maggi", icon: "🍜", tag: "Canteen, Corner Stove" },
  { id: "p3", name: "Samosa", icon: "🔺", tag: "Evening Snack Counter" },
  { id: "p4", name: "Cutting Chai", icon: "🍵", tag: "The Tapri Outside Gate 2" },
  { id: "p5", name: "Misal Pav", icon: "🌶️", tag: "Monday Special Only" },
  { id: "p6", name: "Pav Bhaji", icon: "🍞", tag: "Wednesday Special Only" },
  { id: "p7", name: "Frankie Roll", icon: "🌯", tag: "Rolls Stall, Parking Side" },
  { id: "p8", name: "Cold Coffee", icon: "🥤", tag: "The Juice Corner" },
  { id: "p9", name: "Dahi Puri", icon: "🥣", tag: "Chaat Cart, Library Steps" },
  { id: "p10", name: "Grilled Sandwich", icon: "🥪", tag: "Xerox Shop Ki Bagal Mein" },
];

const PHANTOM_VOTERS = ["stranger-2214", "batchmate-0091", "senior-4471", "junior-8823", "cs-dept-112"];
const MY_VOTER_ID = "you";

function uid() {
  return Math.random().toString(36).slice(2, 9);
}

function seedRatings() {
  // give everyone a starting pulse so the board isn't empty
  const ratings = [];
  SEED.forEach((p, i) => {
    const n = 8 + Math.floor(Math.random() * 40);
    for (let k = 0; k < n; k++) {
      const tier = TIERS[Math.min(5, Math.max(0, Math.floor(Math.abs(gauss()) * 1.6) + (i % 3 === 0 ? 0 : 1)))];
      ratings.push({
        id: uid(),
        profileId: p.id,
        voterId: `seed-${uid()}`,
        tier,
        score: Math.random() > 0.4 ? clamp(TIER_VALUE[tier] + Math.round((Math.random() - 0.5) * 3), 1, 10) : null,
        ts: Date.now() - Math.random() * 1000000,
      });
    }
  });
  return ratings;
}
function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function computeStats(profiles, ratings) {
  const globalEffective = ratings.map((r) => r.score ?? TIER_VALUE[r.tier]);
  const globalMean = globalEffective.length
    ? globalEffective.reduce((a, b) => a + b, 0) / globalEffective.length
    : 5;
  const M = 6; // confidence constant — min votes before a profile is trusted on its own

  const stats = profiles.map((p) => {
    const rs = ratings.filter((r) => r.profileId === p.id);
    const v = rs.length;
    const eff = rs.map((r) => r.score ?? TIER_VALUE[r.tier]);
    const avg = v ? eff.reduce((a, b) => a + b, 0) / v : 0;
    const weighted = (v / (v + M)) * avg + (M / (v + M)) * globalMean;
    const tierCounts = TIERS.reduce((acc, t) => ({ ...acc, [t]: 0 }), {});
    rs.forEach((r) => (tierCounts[r.tier] += 1));
    let dominant = "C";
    if (weighted >= 8.7) dominant = "S";
    else if (weighted >= 7.2) dominant = "A";
    else if (weighted >= 5.6) dominant = "B";
    else if (weighted >= 3.6) dominant = "C";
    else if (weighted >= 1.8) dominant = "D";
    else dominant = "F";
    const myRating = rs.find((r) => r.voterId === MY_VOTER_ID) || null;
    return { ...p, votes: v, weighted, avg, tierCounts, dominant, myRating };
  });
  return stats.sort((a, b) => b.weighted - a.weighted);
}

export default function CanteenLegends() {
  const [ratings, setRatings] = useState(seedRatings);
  const [tab, setTab] = useState("rate");
  const [idx, setIdx] = useState(0);
  const [leaderMode, setLeaderMode] = useState("tier"); // tier | score
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [flash, setFlash] = useState(null);
  const [showScore, setShowScore] = useState(false);
  const prevRanks = useRef({});

  const stats = useMemo(() => computeStats(SEED, ratings), [ratings]);

  // remember previous rank position for animated up/down indicators
  useEffect(() => {
    const next = {};
    stats.forEach((s, i) => (next[s.id] = i));
    prevRanks.current = { ...prevRanks.current, __prev: prevRanks.current.__now, __now: next };
  }, [stats]);

  // simulate other people rating live
  useEffect(() => {
    const t = setInterval(() => {
      const profile = SEED[Math.floor(Math.random() * SEED.length)];
      const tier = TIERS[Math.floor(Math.abs(gauss()) * 1.3) % 6];
      setRatings((rs) => [
        ...rs,
        {
          id: uid(),
          profileId: profile.id,
          voterId: PHANTOM_VOTERS[Math.floor(Math.random() * PHANTOM_VOTERS.length)] + uid(),
          tier,
          score: Math.random() > 0.5 ? clamp(TIER_VALUE[tier] + Math.round((Math.random() - 0.5) * 3), 1, 10) : null,
          ts: Date.now(),
        },
      ]);
    }, 3400);
    return () => clearInterval(t);
  }, []);

  const current = SEED[idx % SEED.length];

  function submitRating(tier, score) {
    setRatings((rs) => {
      const others = rs.filter((r) => !(r.voterId === MY_VOTER_ID && r.profileId === current.id));
      return [...others, { id: uid(), profileId: current.id, voterId: MY_VOTER_ID, tier, score: score ?? null, ts: Date.now() }];
    });
    setFlash(tier);
    setTimeout(() => {
      setFlash(null);
      setShowScore(false);
      setIdx((i) => (i + 1) % SEED.length);
    }, 480);
  }

  const myList = stats.filter((s) => s.myRating);

  return (
    <div
      className="min-h-screen w-full flex flex-col relative overflow-hidden"
      style={{
        background: "#F3E9D2",
        fontFamily: "'Space Grotesk', sans-serif",
        color: "#201510",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,700;0,9..144,900;1,9..144,700&family=Space+Grotesk:wght@400;500;600;700&display=swap');
        .display { font-family: 'Fraunces', serif; }
        .halftone {
          background-image: radial-gradient(circle, rgba(32,21,16,0.08) 1px, transparent 1.2px);
          background-size: 8px 8px;
        }
        .perforate {
          background-image: radial-gradient(circle, #F3E9D2 2.5px, transparent 2.6px);
          background-size: 14px 14px;
          background-position: center;
        }
        ::-webkit-scrollbar { display: none; }
      `}</style>

      {/* top bar */}
      <div className="flex items-center justify-between px-5 pt-5 pb-3 relative z-10">
        <div className="flex items-center gap-1.5">
          <span className="display italic font-black text-[22px] tracking-tight" style={{ color: "#D64125" }}>
            CANTEEN
          </span>
          <span className="display italic font-black text-[22px] tracking-tight">LEGENDS</span>
        </div>
        <div className="flex items-center gap-2">
          <LiveDot />
          <button className="p-2 rounded-full" style={{ background: "#201510", color: "#F3E9D2" }}>
            <Menu size={16} />
          </button>
        </div>
      </div>

      <div className="flex-1 relative z-10 pb-24">
        <AnimatePresence mode="wait">
          {tab === "rate" && (
            <RateScreen
              key="rate"
              profile={current}
              idx={idx}
              stat={stats.find((s) => s.id === current.id)}
              flash={flash}
              showScore={showScore}
              setShowScore={setShowScore}
              onSubmit={submitRating}
              onNext={() => setIdx((i) => (i + 1) % SEED.length)}
            />
          )}
          {tab === "rankings" && (
            <RankingsScreen
              key="rankings"
              stats={stats}
              mode={leaderMode}
              setMode={setLeaderMode}
              onOpen={setSelectedProfile}
            />
          )}
          {tab === "mylist" && <MyListScreen key="mylist" list={myList} onOpen={setSelectedProfile} />}
        </AnimatePresence>
      </div>

      <BottomNav tab={tab} setTab={setTab} />

      <AnimatePresence>
        {selectedProfile && (
          <ProfileDetail profile={selectedProfile} onClose={() => setSelectedProfile(null)} />
        )}
      </AnimatePresence>
    </div>
  );
}

function LiveDot() {
  return (
    <div
      className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-widest"
      style={{ background: "#201510", color: "#E8A63D" }}
    >
      <motion.span
        className="w-1.5 h-1.5 rounded-full"
        style={{ background: "#D64125" }}
        animate={{ opacity: [1, 0.3, 1] }}
        transition={{ repeat: Infinity, duration: 1.4 }}
      />
      LIVE
    </div>
  );
}

function TierStamp({ tier, size = 64 }) {
  return (
    <div
      className="rounded-full flex items-center justify-center font-black display italic border-[3px] shrink-0"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        color: TIER_COLOR[tier],
        borderColor: TIER_COLOR[tier],
        transform: "rotate(-8deg)",
        background: "rgba(243,233,210,0.9)",
      }}
    >
      {tier}
    </div>
  );
}

function RateScreen({ profile, idx, stat, flash, showScore, setShowScore, onSubmit, onNext }) {
  return (
    <motion.div
      key={profile.id}
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -24 }}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
      className="px-5 flex flex-col items-center"
    >
      <div className="text-[11px] font-semibold tracking-[0.25em] mb-3" style={{ color: "#6B5B4D" }}>
        ENTRY №{String(idx + 1).padStart(2, "0")} / {String(10).padStart(2, "0")}
      </div>

      {/* the card */}
      <div className="relative w-full max-w-[340px]">
        <div
          className="absolute -inset-2 rounded-[26px] border-[3px]"
          style={{ borderColor: "#201510", transform: "rotate(1.5deg)" }}
        />
        <div
          className="relative rounded-[24px] border-[3px] px-6 pt-8 pb-6 halftone"
          style={{ borderColor: "#201510", background: "#FBF6E9" }}
        >
          <div className="absolute top-3 left-3 text-[9px] font-bold tracking-widest" style={{ color: "#6B5B4D" }}>
            REG. MARK ◎
          </div>
          <div className="absolute top-3 right-3 text-[9px] font-bold tracking-widest rotate-3" style={{ color: "#D64125" }}>
            #{profile.id.slice(1)}
          </div>

          <AnimatePresence>
            {flash && (
              <motion.div
                initial={{ scale: 0.4, opacity: 0, rotate: -20 }}
                animate={{ scale: 1.3, opacity: 1, rotate: -12 }}
                exit={{ opacity: 0, scale: 1.8 }}
                transition={{ type: "spring", stiffness: 300, damping: 14 }}
                className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none"
              >
                <div
                  className="w-28 h-28 rounded-full border-4 flex items-center justify-center font-black display text-5xl"
                  style={{ borderColor: TIER_COLOR[flash], color: TIER_COLOR[flash], background: "rgba(251,246,233,0.92)" }}
                >
                  {flash}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div
            className="mx-auto w-full aspect-[4/5] rounded-2xl flex items-center justify-center text-[92px] mb-4 border-[3px]"
            style={{ borderColor: "#201510", background: "#F0E4C8" }}
          >
            {profile.icon}
          </div>

          <div className="text-center">
            <div className="display italic font-black text-3xl leading-tight">{profile.name}</div>
            <div className="text-[11px] font-medium mt-1 tracking-wide" style={{ color: "#6B5B4D" }}>
              {profile.tag}
            </div>
            {stat && (
              <div className="text-[10px] font-bold mt-2 tracking-widest" style={{ color: "#D64125" }}>
                CURRENTLY {stat.dominant} TIER · {stat.votes} VOTES
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 text-[13px] font-bold tracking-[0.2em] display italic">HOW'S THE ORDER?</div>

      <div className="grid grid-cols-6 gap-1.5 mt-3 w-full max-w-[340px]">
        {TIERS.map((t) => (
          <motion.button
            key={t}
            whileTap={{ scale: 0.88 }}
            onClick={() => onSubmit(t, null)}
            className="aspect-square rounded-xl font-black display italic text-lg flex items-center justify-center border-[2.5px]"
            style={{ borderColor: "#201510", color: TIER_COLOR[t], background: "#FBF6E9" }}
          >
            {t}
          </motion.button>
        ))}
      </div>

      <button
        onClick={() => setShowScore((s) => !s)}
        className="mt-4 text-[11px] font-bold tracking-widest px-4 py-2 rounded-full border-2"
        style={{ borderColor: "#201510" }}
      >
        {showScore ? "− HIDE SCORE" : "+ SCORE 1–10"}
      </button>

      <AnimatePresence>
        {showScore && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden w-full max-w-[340px]"
          >
            <div className="grid grid-cols-5 gap-1.5 mt-3">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <motion.button
                  key={n}
                  whileTap={{ scale: 0.85 }}
                  onClick={() => onSubmit(n >= 8.7 * 1 ? tierFromScore(n) : tierFromScore(n), n)}
                  className="aspect-square rounded-lg font-bold text-sm border-2 flex items-center justify-center"
                  style={{ borderColor: "#201510", background: "#FBF6E9" }}
                >
                  {n}
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={onNext}
        className="mt-6 w-full max-w-[340px] py-3.5 rounded-full font-bold tracking-[0.15em] text-sm"
        style={{ background: "#201510", color: "#F3E9D2" }}
      >
        SKIP → NEXT
      </button>
    </motion.div>
  );
}

function tierFromScore(n) {
  if (n >= 9) return "S";
  if (n >= 7.5) return "A";
  if (n >= 6) return "B";
  if (n >= 4) return "C";
  if (n >= 2) return "D";
  return "F";
}

function RankChangeIcon({ profileId }) {
  return null;
}

function RankingsScreen({ stats, mode, setMode, onOpen }) {
  const grouped = TIERS.map((t) => ({ tier: t, items: stats.filter((s) => s.dominant === t) })).filter(
    (g) => g.items.length
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="px-5"
    >
      <div className="display italic font-black text-3xl mb-1">THE RANKINGS</div>
      <div className="text-[11px] font-medium mb-4 tracking-wide" style={{ color: "#6B5B4D" }}>
        Updated live as votes come in from around campus
      </div>

      <div className="flex gap-2 mb-5">
        <ToggleBtn active={mode === "tier"} onClick={() => setMode("tier")} label="TIER LIST" />
        <ToggleBtn active={mode === "score"} onClick={() => setMode("score")} label="SCOREBOARD" />
      </div>

      <AnimatePresence mode="wait">
        {mode === "score" ? (
          <motion.div key="score" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-2">
            {stats.map((s, i) => (
              <RankRow key={s.id} rank={i + 1} stat={s} onOpen={onOpen} />
            ))}
          </motion.div>
        ) : (
          <motion.div key="tier" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-5">
            {grouped.map((g) => (
              <div key={g.tier}>
                <div className="flex items-center gap-2 mb-2">
                  <div
                    className="w-7 h-7 rounded-full border-2 flex items-center justify-center font-black display italic text-sm"
                    style={{ borderColor: TIER_COLOR[g.tier], color: TIER_COLOR[g.tier] }}
                  >
                    {g.tier}
                  </div>
                  <div className="h-[2px] flex-1" style={{ background: "#20151022" }} />
                  <div className="text-[10px] font-bold tracking-widest" style={{ color: "#6B5B4D" }}>
                    {TIER_LABEL[g.tier]}
                  </div>
                </div>
                <div className="space-y-2">
                  {g.items.map((s) => (
                    <RankRow key={s.id} rank={stats.indexOf(s) + 1} stat={s} compact onOpen={onOpen} />
                  ))}
                </div>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function ToggleBtn({ active, onClick, label }) {
  return (
    <button
      onClick={onClick}
      className="flex-1 py-2.5 rounded-full text-[11px] font-bold tracking-widest border-2 transition-colors"
      style={{
        borderColor: "#201510",
        background: active ? "#201510" : "transparent",
        color: active ? "#F3E9D2" : "#201510",
      }}
    >
      {label}
    </button>
  );
}

function RankRow({ rank, stat, onOpen, compact }) {
  return (
    <motion.button
      layout
      onClick={() => onOpen(stat)}
      className="w-full flex items-center gap-3 p-3 rounded-2xl border-2 text-left"
      style={{ borderColor: "#201510", background: "#FBF6E9" }}
      transition={{ type: "spring", stiffness: 300, damping: 28 }}
    >
      <div className="display italic font-black text-2xl w-8 shrink-0" style={{ color: rank <= 3 ? "#D64125" : "#201510" }}>
        {String(rank).padStart(2, "0")}
      </div>
      <div className="text-2xl">{stat.icon}</div>
      <div className="flex-1 min-w-0">
        <div className="font-bold text-[14px] truncate">{stat.name}</div>
        <div className="text-[10px] font-medium tracking-wide" style={{ color: "#6B5B4D" }}>
          {stat.votes} votes
        </div>
      </div>
      {!compact && <TierStamp tier={stat.dominant} size={36} />}
      <div className="text-right shrink-0">
        <div className="font-bold text-sm">{stat.weighted.toFixed(1)}</div>
        <div className="text-[9px] font-medium" style={{ color: "#6B5B4D" }}>
          /10
        </div>
      </div>
    </motion.button>
  );
}

function MyListScreen({ list, onOpen }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="px-5">
      <div className="display italic font-black text-3xl mb-1">MY LIST</div>
      <div className="text-[11px] font-medium mb-5 tracking-wide" style={{ color: "#6B5B4D" }}>
        Only what you've personally rated — separate from the global board
      </div>

      {list.length === 0 ? (
        <div className="text-center py-16 border-2 border-dashed rounded-2xl" style={{ borderColor: "#20151044" }}>
          <div className="text-4xl mb-2">🫙</div>
          <div className="font-bold text-sm">Nothing rated yet</div>
          <div className="text-[11px] mt-1" style={{ color: "#6B5B4D" }}>
            Head to RATE to start building your list
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {list
            .sort((a, b) => (b.myRating?.score ?? TIER_VALUE[b.myRating.tier]) - (a.myRating?.score ?? TIER_VALUE[a.myRating.tier]))
            .map((s, i) => (
              <button
                key={s.id}
                onClick={() => onOpen(s)}
                className="w-full flex items-center gap-3 p-3 rounded-2xl border-2 text-left"
                style={{ borderColor: "#201510", background: "#FBF6E9" }}
              >
                <div className="display italic font-black text-xl w-7">{String(i + 1).padStart(2, "0")}</div>
                <div className="text-2xl">{s.icon}</div>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-[14px] truncate">{s.name}</div>
                  <div className="text-[10px] font-medium" style={{ color: "#6B5B4D" }}>
                    You rated this {s.myRating.tier}
                    {s.myRating.score ? ` · ${s.myRating.score}/10` : ""}
                  </div>
                </div>
                <TierStamp tier={s.myRating.tier} size={34} />
              </button>
            ))}
        </div>
      )}
    </motion.div>
  );
}

function ProfileDetail({ profile, onClose }) {
  const total = Object.values(profile.tierCounts).reduce((a, b) => a + b, 0) || 1;
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-30 flex items-end sm:items-center sm:justify-center"
      style={{ background: "rgba(32,21,16,0.55)" }}
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: "spring", stiffness: 280, damping: 30 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[380px] rounded-t-[28px] sm:rounded-[28px] p-6 relative halftone"
        style={{ background: "#FBF6E9", border: "3px solid #201510" }}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center"
          style={{ background: "#201510", color: "#F3E9D2" }}
        >
          <X size={16} />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center text-4xl border-[3px]"
            style={{ borderColor: "#201510", background: "#F0E4C8" }}
          >
            {profile.icon}
          </div>
          <div>
            <div className="display italic font-black text-2xl leading-tight">{profile.name}</div>
            <div className="text-[11px] font-medium" style={{ color: "#6B5B4D" }}>
              {profile.tag}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 mb-5">
          <TierStamp tier={profile.dominant} size={52} />
          <div>
            <div className="font-black text-2xl">{profile.weighted.toFixed(1)} / 10</div>
            <div className="text-[10px] font-bold tracking-widest" style={{ color: "#6B5B4D" }}>
              {profile.votes} RATINGS
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          {TIERS.map((t) => {
            const pct = Math.round(((profile.tierCounts[t] || 0) / total) * 100);
            return (
              <div key={t} className="flex items-center gap-2">
                <div className="w-4 text-[11px] font-bold" style={{ color: TIER_COLOR[t] }}>
                  {t}
                </div>
                <div className="flex-1 h-3 rounded-full overflow-hidden" style={{ background: "#20151014" }}>
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.6 }}
                    className="h-full rounded-full"
                    style={{ background: TIER_COLOR[t] }}
                  />
                </div>
                <div className="w-9 text-right text-[10px] font-bold">{pct}%</div>
              </div>
            );
          })}
        </div>

        {profile.myRating && (
          <div className="mt-5 pt-4 text-[11px] font-medium" style={{ borderTop: "2px dashed #20151033", color: "#6B5B4D" }}>
            You rated this <span className="font-bold" style={{ color: TIER_COLOR[profile.myRating.tier] }}>{profile.myRating.tier}</span>
            {profile.myRating.score ? ` · ${profile.myRating.score}/10` : ""}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

function BottomNav({ tab, setTab }) {
  const items = [
    { id: "rate", label: "RATE", icon: Flame },
    { id: "rankings", label: "RANKINGS", icon: Sparkles },
    { id: "mylist", label: "MY LIST", icon: ArrowUp },
  ];
  return (
    <div className="fixed bottom-0 left-0 right-0 z-20 px-5 pb-5 pt-2">
      <div
        className="flex rounded-full border-[3px] overflow-hidden mx-auto max-w-[340px]"
        style={{ borderColor: "#201510", background: "#FBF6E9" }}
      >
        {items.map((it) => (
          <button
            key={it.id}
            onClick={() => setTab(it.id)}
            className="flex-1 py-3 text-[10px] font-bold tracking-widest flex flex-col items-center gap-0.5"
            style={{
              background: tab === it.id ? "#201510" : "transparent",
              color: tab === it.id ? "#F3E9D2" : "#201510",
            }}
          >
            {it.label}
          </button>
        ))}
      </div>
    </div>
  );
}
