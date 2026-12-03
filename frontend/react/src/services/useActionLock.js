import { useRef, useState } from "react";

export default function useActionLock() {
  const running = useRef(false);
  const [pending, setPending] = useState(false);

  function begin() {
    if (running.current) return false;
    running.current = true;
    setPending(true);
    return true;
  }

  function finish() {
    running.current = false;
    setPending(false);
  }

  return { pending, begin, finish };
}
