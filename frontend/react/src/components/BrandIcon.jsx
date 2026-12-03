const paths = {
  dashboard: "M4 4h6v7H4zM14 4h6v4h-6zM4 15h6v5H4zM14 12h6v8h-6z",
  users: "M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m19 0v-2a4 4 0 0 0-3-4M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm4-3a3.5 3.5 0 0 1 0 7",

  arrow: "M4 12h15m-6-6 6 6-6 6",
  upRight: "M6 18 18 6M8 6h10v10",
  down: "m6 9 6 6 6-6",
  eye: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  eyeOff: "m3 3 18 18M10 6.2a11 11 0 0 1 2-.2c6.5 0 10 6 10 6a15 15 0 0 1-2.7 3.1M6.6 6.6A17 17 0 0 0 2 12s3.5 6 10 6c1.5 0 2.8-.3 4-.8",
  car: "m5 10 2-5h10l2 5M3 18v-6l2-2h14l2 2v6M3 15h18M6 13h2m8 0h2",
  quote: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6",
  send: "m3 4 18 8-18 8 3-8zm3 8h15",
  calendar: "M4 5h16v15H4zM8 3v4m8-4v4M4 10h16m-12 5 2 2 4-4",
  history: "M4 11a8 8 0 1 1 2 6M4 6v5h5m3-4v5l3 2",
};

export default function BrandIcon({ name }) {
  return <svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
