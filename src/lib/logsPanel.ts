/** A one-line way to open the Logs panel from anywhere (e.g. the "View logs" action on an error popup), without
 * threading props through the whole tree. The sidebar subscribes; callers just call openLogs(). */
type Fn = () => void;
const subs = new Set<Fn>();

export function openLogs() {
  subs.forEach((f) => f());
}

export function onOpenLogs(cb: Fn) {
  subs.add(cb);
  return () => {
    subs.delete(cb);
  };
}
