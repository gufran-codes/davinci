export default function Loading() {
  return (
    <main className="loading-screen" role="status" aria-live="polite">
      <svg
        className="loading-mark"
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="24" cy="24" r="18" className="loading-track" />
        <path
          className="loading-arc"
          d="M36.5 11A18 18 0 1 0 42 24"
          pathLength="1"
        />
        <circle cx="39.6" cy="12.2" r="3" className="loading-dot" />
      </svg>
      <p>Getting your little space ready…</p>
    </main>
  );
}
