"use client";

import { motion } from "framer-motion";
import navigation2 from "react-useanimations/lib/navigation2";
import refreshCcw from "react-useanimations/lib/refreshCcw";
import { formatDateTime } from "@/lib/format";
import { AnimatedIcon } from "./animated-icon";
import { useVehicle } from "./vehicle-provider";

export function MapView() {
  const { vehicle, telemetry, refresh } = useVehicle();
  if (!vehicle || !telemetry) return <div className="h-80 animate-pulse rounded-3xl bg-white/5" />;

  const pad = 0.003;
  const bbox = `${telemetry.longitude - pad},${telemetry.latitude - pad},${telemetry.longitude + pad},${telemetry.latitude + pad}`;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik`;
  const maps = `https://www.google.com/maps/search/?api=1&query=${telemetry.latitude},${telemetry.longitude}`;
  const updated = formatDateTime(telemetry.updatedAt);

  return (
    <div className="flex w-full flex-col gap-5 sm:gap-6">
      {/* Consistent iOS Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-zinc-400">Location</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white mt-0.5">Find My Car</h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            {telemetry.place || "Parked position"} · Updated {updated}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-all hover:bg-white/[0.08] hover:text-white active:scale-95 cursor-pointer shadow-sm"
        >
          <AnimatedIcon animation={refreshCcw} interaction="hover-replay" size={14} />
          <span>Refresh</span>
        </button>
      </div>

      {/* 1. Live Map Section */}
      <div>
        <h2 className="text-xs sm:text-sm font-semibold tracking-[0.1em] uppercase text-zinc-400 mb-2.5 sm:mb-3">
          Live Map
        </h2>
        <motion.div
          initial={{ opacity: 0, scale: 0.99 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-white/[0.08]"
        >
          <iframe title="Vehicle location" src={src} className="block h-64 w-full sm:h-[400px] [filter:grayscale(1)_invert(0.92)_contrast(0.9)]" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            <span className="absolute top-1/2 left-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500/70 ring-4 ring-red-500/25" />
            <svg
              viewBox="0 0 28 36"
              className="absolute top-1/2 left-1/2 h-10 w-8 -translate-x-1/2 -translate-y-full drop-shadow-[0_4px_10px_rgba(0,0,0,0.7)]"
            >
              <path
                d="M14 1.5C7.1 1.5 1.5 7.1 1.5 14c0 8.6 10.6 18.8 11.9 20a.9.9 0 0 0 1.2 0c1.3-1.2 11.9-11.4 11.9-20C26.5 7.1 20.9 1.5 14 1.5Z"
                fill="#ef4444"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <circle cx="14" cy="14" r="4.5" fill="#ffffff" />
            </svg>
          </div>
        </motion.div>

        <motion.a
          href={maps}
          target="_blank"
          rel="noreferrer"
          whileTap={{ scale: 0.98 }}
          className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-sm font-semibold text-black transition-all hover:bg-zinc-200 active:scale-[0.98] shadow-sm cursor-pointer"
        >
          <AnimatedIcon animation={navigation2} interaction="hover-replay" size={17} className="text-black" />
          <span>Open directions in Google Maps</span>
        </motion.a>
      </div>

      {/* 2. Coordinates & Telemetry Section */}
      <div>
        <h2 className="text-xs sm:text-sm font-semibold tracking-[0.1em] uppercase text-zinc-400 mb-2.5 sm:mb-3">
          Coordinates & Telemetry
        </h2>
        <section className="grid gap-2.5 sm:gap-3.5 sm:grid-cols-3">
          {[
            { label: "Latitude", value: telemetry.latitude.toFixed(5) },
            { label: "Longitude", value: telemetry.longitude.toFixed(5) },
            { label: "Updated", value: updated },
          ].map((item, index) => (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: index * 0.03 }}
              className="rounded-2xl border border-white/[0.08] bg-white/[0.04] p-4"
            >
              <p className="text-[10px] sm:text-[11px] font-medium tracking-wider text-zinc-400 uppercase">{item.label}</p>
              <p className="mt-1 font-semibold break-words text-white">{item.value}</p>
            </motion.div>
          ))}
        </section>

        <p className="mt-3 text-xs text-zinc-500 text-center sm:text-left">
          {vehicle.carType} · heading {Math.round(telemetry.heading)}° · speed {telemetry.speedKmh} km/h
        </p>
      </div>
    </div>
  );
}
