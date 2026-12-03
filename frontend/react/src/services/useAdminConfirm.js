import { flushSync } from "react-dom";
import { useEffect, useRef, useState } from "react";

export default function useAdminConfirm() {
  const dialogRef = useRef(null);
  const trigger = useRef(null);
  const resolver = useRef(null);
  const [message, setMessage] = useState("");

  useEffect(() => () => resolver.current?.(false), []);

  function ask(question) {
    if (resolver.current || !dialogRef.current) return Promise.resolve(false);
    trigger.current = document.activeElement;
    flushSync(() => setMessage(question));
    return new Promise((resolve) => {
      resolver.current = resolve;
      dialogRef.current.showModal();
    });
  }

  function finish(confirmed) {
    const resolve = resolver.current;
    resolver.current = null;
    if (dialogRef.current?.open) dialogRef.current.close();
    trigger.current?.focus({ preventScroll: true });
    trigger.current = null;
    resolve?.(confirmed);
  }

  return { ask, dialogRef, finish, message };
}
