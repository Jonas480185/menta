// Preloaded (NODE_OPTIONS) into the seed and server processes: shifts the wall clock to
// SCREENS_NOW. The clock keeps running, so timeouts and durations behave normally.
const target = Date.parse(process.env.SCREENS_NOW || "");
if (!Number.isNaN(target)) {
  const RealDate = Date;
  const offset = target - RealDate.now();
  const now = () => RealDate.now() + offset;
  globalThis.Date = new Proxy(RealDate, {
    construct: (Target, args, NewTarget) =>
      Reflect.construct(Target, args.length ? args : [now()], NewTarget),
    apply: () => new RealDate(now()).toString(),
    get: (Target, key, receiver) => (key === "now" ? now : Reflect.get(Target, key, receiver)),
  });
}
