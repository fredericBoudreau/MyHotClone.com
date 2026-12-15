import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { getBalance, getPacks, buyPack } from "@/lib/auth/kups";

export const Route = createFileRoute("/kups")({
  component: KupsPage,
});

function useCurrency() {
  const [currency, setCurrency] = useState("USD");
  const [symbol, setSymbol] = useState("$");
  const [rate, setRate] = useState(1);

  useEffect(() => {
    const locale = navigator.language || "en-US";
    const region = locale.split("-")[1] || "US";
    const currencies: Record<string, { code: string; symbol: string; rate: number }> = {
      US: { code: "USD", symbol: "$", rate: 1 },
      CA: { code: "CAD", symbol: "CA$", rate: 1.36 },
      GB: { code: "GBP", symbol: "£", rate: 0.79 },
      EU: { code: "EUR", symbol: "€", rate: 0.92 },
      FR: { code: "EUR", symbol: "€", rate: 0.92 },
      DE: { code: "EUR", symbol: "€", rate: 0.92 },
      CN: { code: "CNY", symbol: "¥", rate: 7.24 },
      JP: { code: "JPY", symbol: "¥", rate: 149 },
      AU: { code: "AUD", symbol: "A$", rate: 1.53 },
      BR: { code: "BRL", symbol: "R$", rate: 5.05 },
      MX: { code: "MXN", symbol: "MX$", rate: 17.2 },
      IN: { code: "INR", symbol: "₹", rate: 83.5 },
    };
    const found = currencies[region] || currencies.US;
    setCurrency(found.code);
    setSymbol(found.symbol);
    setRate(found.rate);
  }, []);

  return { currency, symbol, rate };
}
function KupsPage() {
  const navigate = useNavigate();
  const { symbol, rate } = useCurrency();
  const [balance, setBalance] = useState(0);
  const [display, setDisplay] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [packs, setPacks] = useState<{ id: string; kups: number; price: number; bonus: string | null }[]>([]);
  const [buying, setBuying] = useState<string | null>(null);
  const [bought, setBought] = useState(0);
  const [showPlus, setShowPlus] = useState(false);

  useEffect(() => {
    void getBalance().then((b) => {
      setBalance(b.balance);
      setDisplay(b.balance);
      setLoaded(true);
    });
    void getPacks().then(setPacks);
  }, []);

  useEffect(() => {
    if (!loaded || display === balance) {
      if (showPlus && display === balance) {
        window.setTimeout(() => setShowPlus(false), 300);
      }
      return;
    }
    setShowPlus(true);
    const step = Math.ceil((balance - display) / 6);
    const timer = window.setTimeout(() => setDisplay((d) => Math.min(balance, d + step)), 8);
    return () => window.clearTimeout(timer);
  }, [balance, display, loaded]);

  const [paying, setPaying] = useState<{ kups: number; price: number } | null>(null);

  async function buy(packId: string) {
    const pack = packs.find((p) => p.id === packId);
    if (!pack) return;
    setPaying({ kups: pack.kups, price: pack.price });
  }

  return (
    <div className="min-h-dvh bg-[#090908] text-[#f6f3ee]">
      <header className="flex h-14 items-center gap-3 border-b border-[#2c2926] px-4">
        <button type="button" onClick={() => { localStorage.setItem("kupidz-nav", "account"); window.location.href = "/"; }} className="text-sm text-[#a39e96]">← Profile</button>
        <h1 className="text-lg font-semibold">Gold</h1>
      </header>
      <div className="mx-auto max-w-4xl px-6 py-10">
        <div className="relative mb-10 text-center">
          <p className="text-sm uppercase tracking-wider text-[#6f6a64]">Your balance</p>
          <p className="mt-2 flex items-center justify-center gap-3 text-5xl font-bold">{display.toLocaleString()} <img src="/gold.png" alt="" className="size-12 object-contain" /></p>
          {bought > 0 && showPlus ? (
            <p className="absolute left-1/2 mt-1 -translate-x-1/2 text-sm font-medium text-green-500" style={{ animation: display === balance ? "slideOut 0.3s ease-out forwards" : "slideIn 0.3s ease-out" }}>+{bought.toLocaleString()}</p>
          ) : null}
        </div>
        <p className="mb-8 text-center text-[#a39e96]">Get more Gold to unlock Clones, messages, and exclusive content.</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {packs.map((pack, i) => (
            <button
              key={pack.id}
              type="button"
              disabled={buying === pack.id}
              onClick={() => void buy(pack.id)}
              className="relative flex flex-col items-center rounded-xl border border-[#2c2926] bg-gradient-to-b from-[#1a3a5c] to-[#0d2137] p-4 transition-transform hover:scale-105 disabled:opacity-50"
            >
              {pack.bonus ? (
                <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-bold text-white">
                  {pack.bonus}
                </span>
              ) : null}
              <img src="/gold.png" alt="" className="my-3 object-contain" style={{ height: 52 + i * 14, width: 52 + i * 14 }} />
              <p className="text-lg font-bold">{pack.kups.toLocaleString()}</p>
              <p className="text-xs text-[#a39e96]">GOLD</p>
              <span className="mt-3 w-full rounded-lg bg-yellow-400 py-2 text-center text-sm font-bold text-black">
                {buying === pack.id ? "..." : `${symbol}${(pack.price * rate).toFixed(rate > 10 ? 0 : 2)}`}
              </span>
            </button>
          ))}
        </div>
      </div>
      {paying ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#141311] p-6">
            <p className="text-lg font-semibold">Checkout</p>
            <p className="mt-2 text-sm text-[#a39e96]">{paying.kups.toLocaleString()} Gold · {symbol}{(paying.price * rate).toFixed(rate > 10 ? 0 : 2)}</p>
            <div className="mt-6 flex h-32 items-center justify-center rounded-xl border border-dashed border-[#2c2926] text-sm text-[#6f6a64]">
              CCBill payment form
            </div>
            <div className="mt-4 flex gap-3">
              <button type="button" onClick={() => setPaying(null)} className="h-11 flex-1 rounded-full border border-[#2c2926] text-sm">Cancel</button>
              <button type="button" onClick={() => setPaying(null)} className="h-11 flex-1 rounded-full bg-amber-500 text-sm font-semibold text-black">Pay</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
