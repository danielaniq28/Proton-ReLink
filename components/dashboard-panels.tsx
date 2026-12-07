"use client";

import { useEffect, useState } from "react";
import { ClimateView } from "./climate-view";
import { ControlsView } from "./controls-view";
import { useDashboardNav } from "./dashboard-nav";
import { HealthView } from "./health-view";
import { MapView } from "./map-view";
import { Overview } from "./overview";

const PANELS = [
  { href: "/dashboard", View: Overview },
  { href: "/dashboard/controls", View: ControlsView },
  { href: "/dashboard/climate", View: ClimateView },
  { href: "/dashboard/health", View: HealthView },
  { href: "/dashboard/map", View: MapView },
] as const;

export function DashboardPanels() {
  const { path } = useDashboardNav();
  const [visited, setVisited] = useState<string[]>([path]);

  useEffect(() => {
    setVisited((prev) => (prev.includes(path) ? prev : [...prev, path]));
  }, [path]);

  return (
    <div className="w-full flex-1 flex flex-col min-h-0">
      {PANELS.map(({ href, View }) => {
        const active = href === path;
        if (!active && !visited.includes(href)) return null;
        return (
          <div
            key={href}
            aria-hidden={!active}
            className={active ? "w-full flex-1 flex flex-col min-h-0" : "hidden"}
          >
            <View />
          </div>
        );
      })}
    </div>
  );
}
