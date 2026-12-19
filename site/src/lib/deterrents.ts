/**
 * Casual devtools deterrents. This only discourages curious users: client code
 * can never be fully hidden, and MaceFlix does not pretend otherwise.
 */
export function installDeterrents(): () => void {
  const onContextMenu = (event: MouseEvent) => event.preventDefault();

  const onKeyDown = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    const blocked =
      event.key === "F12" ||
      (event.ctrlKey && event.shiftKey && ["i", "j", "c"].includes(key)) ||
      (event.ctrlKey && key === "u") ||
      (event.metaKey && event.altKey && ["i", "j", "c"].includes(key));
    if (blocked) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  document.addEventListener("contextmenu", onContextMenu);
  document.addEventListener("keydown", onKeyDown, true);

  // A friendly notice, not a claim that inspection is impossible.
  console.log(
    "%cStop right there.",
    "color:#e50914;font-size:22px;font-weight:900;",
  );
  console.log(
    "%cMaceFlix is built with care. If something looks off, use Settings > About instead of poking around the console.",
    "color:#9a9aa5;font-size:12px;",
  );

  return () => {
    document.removeEventListener("contextmenu", onContextMenu);
    document.removeEventListener("keydown", onKeyDown, true);
  };
}
