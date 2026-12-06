import { useRef, useState, type ComponentProps } from "react";
import { ClipboardPaste } from "lucide-react";
import { cn } from "@/lib/utils";

const codeLength = 6;

type Props = Pick<ComponentProps<"input">, "id" | "readOnly" | "aria-describedby" | "aria-invalid"> & {
  value: string;
  onValueChange: (value: string) => void;
};

export function OtpInput({ value, onValueChange, ...props }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [pasteMessage, setPasteMessage] = useState("");

  function syncSelection(input: HTMLInputElement) {
    setSelection({ start: input.selectionStart ?? 0, end: input.selectionEnd ?? 0 });
  }

  function fillCode(input: HTMLInputElement, digits: string) {
    input.value = digits;
    input.setSelectionRange(codeLength, codeLength);
    onValueChange(digits);
    syncSelection(input);
    setPasteMessage("");
  }

  async function pasteFromClipboard() {
    const input = inputRef.current;
    if (!input || input.readOnly) return;
    const originalValue = input.value;
    try {
      const text = await navigator.clipboard.readText();
      if (inputRef.current !== input || input.readOnly || input.value !== originalValue) return;
      const digits = text.replace(/\D/g, "");
      input.focus();
      if (digits.length === codeLength) {
        fillCode(input, digits);
      } else {
        setPasteMessage("Copia los seis dígitos del correo e inténtalo de nuevo.");
      }
    } catch {
      if (inputRef.current !== input || input.readOnly) return;
      input.focus();
      setPasteMessage("Pega el código directamente en el campo.");
    }
  }

  return (
    <>
      <div dir="ltr" className="relative w-full max-w-88">
        <input
          {...props}
          ref={inputRef}
          name="otp"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          spellCheck={false}
          value={value}
          className="peer absolute inset-0 z-10 h-full w-full appearance-none border-0 bg-transparent p-0 text-base text-transparent caret-transparent outline-none selection:bg-transparent selection:text-transparent"
          onFocus={(event) => syncSelection(event.currentTarget)}
          onSelect={(event) => syncSelection(event.currentTarget)}
          onClick={(event) => {
            if (event.detail !== 1) return;
            const input = event.currentTarget;
            const bounds = input.getBoundingClientRect();
            const slot = Math.floor((event.clientX - bounds.left) / bounds.width * codeLength);
            const index = Math.max(0, Math.min(slot, value.length));
            input.setSelectionRange(index, index);
            syncSelection(input);
          }}
          onChange={(event) => {
            const input = event.currentTarget;
            const next = input.value.replace(/\D/g, "").slice(0, codeLength);
            if (next !== input.value) {
              const position = input.value.slice(0, input.selectionStart ?? 0).replace(/\D/g, "").length;
              input.value = next;
              input.setSelectionRange(position, position);
            }
            onValueChange(next);
            syncSelection(input);
            setPasteMessage("");
          }}
          onPaste={(event) => {
            const digits = event.clipboardData.getData("text").replace(/\D/g, "");
            if (props.readOnly || digits.length !== codeLength) return;
            event.preventDefault();
            fillCode(event.currentTarget, digits);
          }}
        />
        <div aria-hidden="true" className="grid grid-cols-6 gap-1.5 peer-focus:[&_[data-active=true]]:border-ring peer-focus:[&_[data-active=true]]:ring-2 peer-focus:[&_[data-active=true]]:ring-ring/40 peer-focus:[&_[data-selected=true]]:bg-accent/20 sm:gap-2">
          {Array.from({ length: codeLength }, (_, index) => {
            const selected = index >= selection.start && index < selection.end;
            const active = selection.start === selection.end && index === Math.min(selection.start, value.length, codeLength - 1);
            return (
              <span
                key={index}
                data-active={active}
                data-selected={selected}
                className={cn(
                  "flex h-12 min-w-0 items-center justify-center rounded-lg border bg-card text-xl font-semibold tabular-nums text-foreground sm:h-14 sm:text-2xl",
                  props["aria-invalid"] ? "border-danger" : value[index] ? "border-accent/60" : "border-input"
                )}
              >
                {value[index]}
              </span>
            );
          })}
        </div>
      </div>
      <button type="button" onClick={() => { void pasteFromClipboard(); }} disabled={props.readOnly}
        className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-semibold text-foreground hover:bg-accent/10 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50">
        <ClipboardPaste aria-hidden="true" className="size-4 text-accent" />
        Pegar código
      </button>
      {pasteMessage && <p role="status" className="text-xs text-muted-foreground">{pasteMessage}</p>}
    </>
  );
}
