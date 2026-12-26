// A daily ceiling on Nebius tokens, so a bug or a busy day cannot spend the whole credit.
// The counter is in memory: it starts again at midnight UTC and when the server restarts.
// That is accepted, because there is one server and each restart can add at most one more budget.
export const DEFAULT_DAILY_TOKEN_BUDGET = 1_500_000;

export function dailyTokenBudget(env = process.env) {
  const raw = env.NEBIUS_DAILY_TOKEN_BUDGET?.trim();
  // 0 is valid and means "spend nothing". Anything that is not a whole number uses the default.
  return raw && /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : DEFAULT_DAILY_TOKEN_BUDGET;
}

// reserve() holds the most a call could use before it is sent, so calls made at the same moment
// cannot pass the limit together. settle() replaces that with what the call really used.
export function createTokenBudget({ env = process.env, clock = () => Date.now() } = {}) {
  let day = '', used = 0, held = 0;
  const today = () => {
    const now = new Date(clock()).toISOString().slice(0, 10);
    if (now !== day) { day = now; used = 0; }
  };
  return {
    reserve(tokens) {
      today();
      if (used + held + tokens > dailyTokenBudget(env)) return null;
      held += tokens;
      let open = true;
      return { settle(actual) { if (!open) return; open = false; held -= tokens; today(); used += Math.max(0, actual); } };
    },
    usage() { today(); return { day, used, limit: dailyTokenBudget(env) }; },
  };
}
