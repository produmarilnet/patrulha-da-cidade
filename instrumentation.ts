export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.DATABASE_URL) {
    const { ligarRotina } = await import("./lib/rotina");
    ligarRotina();
  }
}
