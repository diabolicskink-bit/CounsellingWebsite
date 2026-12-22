import { Suspense, useEffect, useRef } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Outlet, useOutletContext } from "react-router-dom";
import "./shell.css";
import "./practice/practice.css";

export function useHideDashboard() {
  return useOutletContext<() => void>();
}

/** Keep the privacy screen above page changes, including Back. Showing it never reloads a client file. */
export default function DashboardWorkspace() {
  const screen = useRef<HTMLDialogElement>(null);
  const hide = () => screen.current?.showModal();

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      hide();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return <>
    <dialog className="dashboard-privacy" ref={screen} onCancel={event => event.preventDefault()}>
      <EyeOff size={32} />
      <h1>Dashboard hidden</h1>
      <button type="button" onClick={() => screen.current?.close()}><Eye size={17} /> Show dashboard</button>
    </dialog>
    <Suspense fallback={null}><Outlet context={hide} /></Suspense>
  </>;
}
