import { createElement, lazy, useState, type ComponentType } from "react";

function preloadable(importPage: () => Promise<ComponentType>) {
  let loaded: ComponentType | undefined;
  let pending: Promise<{ default: ComponentType }> | undefined;
  function load() {
    return pending ??= importPage().then(component => {
      loaded = component;
      return { default: component };
    }).catch(error => {
      pending = undefined;
      throw error;
    });
  }
  const LazyPage = lazy(load);
  return {
    Page: function Page() {
      const [Component] = useState(() => loaded ?? LazyPage);
      return createElement(Component);
    },
    preload: () => void load().catch(() => { /* The route handles a failed import when opened. */ }),
  };
}

export const productRoutes = {
  "/week": preloadable(() => import("./pages/WeekPage").then(module => module.WeekPage)),
  "/roadmap": preloadable(() => import("./pages/RoadmapPage").then(module => module.RoadmapPage)),
  "/resources": preloadable(() => import("./pages/ResourcesPage").then(module => module.ResourcesPage)),
  "/progress": preloadable(() => import("./pages/ProgressPage").then(module => module.ProgressPage)),
};

export function preloadProductRoute(href: string) {
  if (Object.hasOwn(productRoutes, href)) productRoutes[href as keyof typeof productRoutes].preload();
}
