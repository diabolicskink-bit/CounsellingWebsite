import type { ReactNode } from "react";
import { Search, type LucideIcon } from "lucide-react";
import "./workQueue.css";

type ListFilter<Key extends string> = {
  key: Key;
  label: string;
  count: number | null;
};

type QueueProps<Key extends string> = {
  lists: (ListFilter<Key> & { icon: LucideIcon; detail: string })[];
  shortcuts: ListFilter<Key>[];
  selected: Key;
  onSelect: (key: Key) => void;
  searchLabel: string;
  query: string;
  onSearch: (query: string) => void;
  tools?: ReactNode;
  children: ReactNode;
};

/** Cards and shortcuts select one list at a time. The search stays local, separate from the linkable filter. */
export function WorkQueue<Key extends string>({
  lists, shortcuts, selected, onSelect, searchLabel, query, onSearch, tools, children,
}: QueueProps<Key>) {
  return <>
    <div className="queue-lists">
      {lists.map(({ key, icon: Icon, label, count, detail }) =>
        <button key={key} type="button" aria-pressed={selected === key} onClick={() => onSelect(key)}>
          <span><Icon size={16} /> {label}</span>
          <strong>{count ?? "–"}</strong>
          <small>{detail}</small>
        </button>)}
    </div>
    <section className="practice-panel work-queue">
      <div className="queue-tools">
        <label>
          <Search size={16} />
          <input type="search" autoComplete="off" spellCheck={false} value={query} placeholder={searchLabel} aria-label={searchLabel}
            onChange={event => onSearch(event.target.value)} />
        </label>
        <div className="queue-shortcuts">
          {shortcuts.map(({ key, label, count }) =>
            <button key={key} type="button" aria-pressed={selected === key} onClick={() => onSelect(key)}>
              {label} <b>{count ?? "–"}</b>
            </button>)}
        </div>
        {tools}
      </div>
      {children}
    </section>
  </>;
}
