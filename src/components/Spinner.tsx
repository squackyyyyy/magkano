/** Spectrum-style progress circle. Sized to the surrounding text, coloured by currentColor. */
export function Spinner({ className = "" }: { className?: string }) {
  return (
    <svg className={`spinner ${className}`} viewBox="0 0 20 20" aria-hidden focusable="false">
      <circle className="spinner__track" cx="10" cy="10" r="8" />
      <circle className="spinner__fill" cx="10" cy="10" r="8" />
    </svg>
  );
}
