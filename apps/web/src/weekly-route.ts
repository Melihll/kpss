import { createElement, lazy, useState, type ComponentType } from "react";

let loaded: ComponentType | undefined;
let pending: ReturnType<typeof importWeekPage> | undefined;

function importWeekPage() {
  return import("./pages/WeekPage").then(module => {
    loaded = module.WeekPage;
    return { default: loaded };
  });
}

function loadWeekPage() {
  return pending ??= importWeekPage().catch(error => {
    pending = undefined;
    throw error;
  });
}

const LazyWeekPage = lazy(loadWeekPage);

export function WeekRoute() {
  const [Page] = useState(() => loaded ?? LazyWeekPage);
  return createElement(Page);
}

export function preloadWeekRoute() {
  void loadWeekPage().catch(() => { /* The route will report its own load failure. */ });
}
