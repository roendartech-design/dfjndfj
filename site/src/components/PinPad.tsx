import { Delete } from "lucide-react";

/**
 * Four-digit PIN entry with an on-screen keypad, used by the app lock and by
 * Settings when creating or changing a PIN.
 */
export function PinPad({
  value,
  onChange,
  length = 4,
  error = false,
  disabled = false,
  label = "Enter your PIN",
}: {
  value: string;
  onChange: (next: string) => void;
  length?: number;
  error?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  const press = (digit: string) => {
    if (disabled) return;
    const next = (value + digit).slice(0, length);
    onChange(next);
  };

  return (
    <div className={`pinpad${error ? " shake" : ""}`}>
      <div className="pin-dots" role="status" aria-label={`${value.length} of ${length} digits entered`}>
        {Array.from({ length }, (_, index) => (
          <span key={index} className={`pin-dot${index < value.length ? " filled" : ""}`} />
        ))}
      </div>
      <p className="pin-label">{label}</p>
      <div className="pin-keys">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
          <button key={digit} type="button" onClick={() => press(digit)} disabled={disabled}>
            {digit}
          </button>
        ))}
        <button type="button" className="pin-key-muted" onClick={() => onChange("")} disabled={disabled} aria-label="Clear">
          Clear
        </button>
        <button type="button" onClick={() => press("0")} disabled={disabled}>
          0
        </button>
        <button
          type="button"
          className="pin-key-muted"
          onClick={() => onChange(value.slice(0, -1))}
          disabled={disabled}
          aria-label="Delete last digit"
        >
          <Delete size={18} />
        </button>
      </div>
    </div>
  );
}
