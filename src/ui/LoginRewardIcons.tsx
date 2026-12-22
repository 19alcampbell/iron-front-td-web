export function LoginHeaderEmblem() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <rect x="6" y="9" width="28" height="24" rx="4" fill="#1a2430" stroke="#f2b705" strokeWidth="2" />
      <path d="M6 15h28" stroke="#f2b705" strokeWidth="2" />
      <path d="M13 6v6M27 6v6" stroke="#f2b705" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M20 19.2l1.7 3.5 3.8.4-2.8 2.6.8 3.8L20 27.6l-3.5 1.9.8-3.8-2.8-2.6 3.8-.4z" fill="#f2b705" />
    </svg>
  );
}

export function LoginDayIcon({ day }: { day: number }) {
  if (day === 1) return <WarCreditCoin />;
  if (day === 2) return <GoldStar />;
  if (day === 3) return <MineAndCredit />;
  if (day === 4) return <CreditAndStar />;
  if (day === 5) return <EmpAndSupply />;
  if (day === 6) return <LargeCreditAndStar />;
  return <SupplyChest />;
}

function WarCreditCoin() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="14" fill="#6f7d3a" stroke="#f2b705" strokeWidth="2.4" />
      <circle cx="20" cy="20" r="9.5" fill="#243018" stroke="#d7c27a" strokeWidth="1.4" />
      <path d="M20 13.2l1.8 3.8 4.2.5-3.1 2.9.9 4.1L20 22.4l-3.8 2.1.9-4.1-3.1-2.9 4.2-.5z" fill="#f2b705" />
    </svg>
  );
}

function GoldStar() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path d="M20 5.5l4.1 9.1 9.9.9-7.5 6.4 2.3 9.7L20 26.4l-8.8 5.2 2.3-9.7-7.5-6.4 9.9-.9z" fill="#f2b705" stroke="#fff4c2" strokeWidth="1.4" />
    </svg>
  );
}

function MineAndCredit() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="16" cy="22" r="8.5" fill="#2a3340" stroke="#c5d0da" strokeWidth="1.8" />
      <path d="M16 11.5v4M16 28.5v4M5.5 22h4M22.5 22h4M8.4 14.4l2.8 2.8M20.8 26.8l2.8 2.8M8.4 29.6l2.8-2.8M20.8 17.2l2.8-2.8" stroke="#f2b705" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="16" cy="22" r="2.4" fill="#d9383a" />
      <circle cx="29" cy="12" r="7" fill="#6f7d3a" stroke="#f2b705" strokeWidth="1.6" />
      <path d="M29 8.6l.9 1.9 2.1.2-1.6 1.4.5 2.1-1.9-1.1-1.9 1.1.5-2.1-1.6-1.4 2.1-.2z" fill="#f2b705" />
    </svg>
  );
}

function CreditAndStar() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="15" cy="23" r="10" fill="#6f7d3a" stroke="#f2b705" strokeWidth="2" />
      <path d="M15 17.4l1.3 2.7 3 .3-2.2 2.1.6 3-2.7-1.5-2.7 1.5.6-3-2.2-2.1 3-.3z" fill="#f2b705" />
      <path d="M27 8.5l2.2 4.8 5.2.5-3.9 3.4 1.2 5.1-4.7-2.7-4.7 2.7 1.2-5.1-3.9-3.4 5.2-.5z" fill="#f2b705" stroke="#fff4c2" strokeWidth="1" />
    </svg>
  );
}

function EmpAndSupply() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path d="M16 5.5L8.5 21h6.2L12.2 34.5 24.5 16.5h-6.4z" fill="#3a86f5" stroke="#9fd0ff" strokeWidth="1.2" />
      <path d="M24 14c0-4 6.5-4 6.5 0" fill="none" stroke="#f2b705" strokeWidth="1.6" />
      <path d="M22.2 14.2h10.2l-1.4 3.2H23.6z" fill="#f2b705" />
      <path d="M27.2 17.4v3.2" stroke="#f2b705" strokeWidth="1.4" />
      <rect x="23.2" y="20.6" width="8.2" height="7.2" rx="1.2" fill="#6f7d3a" stroke="#f2b705" strokeWidth="1.4" />
    </svg>
  );
}

function LargeCreditAndStar() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="16" cy="22" r="12" fill="#6f7d3a" stroke="#f2b705" strokeWidth="2.2" />
      <circle cx="16" cy="22" r="7.4" fill="#243018" stroke="#d7c27a" strokeWidth="1.2" />
      <path d="M16 16.6l1.5 3.1 3.4.4-2.5 2.3.7 3.4-3.1-1.7-3.1 1.7.7-3.4-2.5-2.3 3.4-.4z" fill="#f2b705" />
      <path d="M29 7.2l2.4 5.2 5.7.5-4.3 3.7 1.3 5.6-5.1-3-5.1 3 1.3-5.6-4.3-3.7 5.7-.5z" fill="#f2b705" stroke="#fff4c2" strokeWidth="1" />
    </svg>
  );
}

export function SupplyChest() {
  return (
    <svg viewBox="0 0 48 40" aria-hidden="true">
      <rect x="5" y="16" width="38" height="18" rx="3" fill="#3a2a12" stroke="#f2b705" strokeWidth="2" />
      <path d="M5 20h38" stroke="#f2b705" strokeWidth="1.6" />
      <path d="M8 16c0-7 8-11 16-11s16 4 16 11" fill="#4a3414" stroke="#f2b705" strokeWidth="2" />
      <rect x="21" y="18" width="6" height="8" rx="1" fill="#f2b705" />
      <path d="M14 27h6M28 27h6" stroke="#d7c27a" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
