"use client";

import { AnimatePresence, motion } from "framer-motion";
import chevronLeft from "react-useanimations/lib/chevronLeft";
import chevronRight from "react-useanimations/lib/chevronRight";
import power from "react-useanimations/lib/power";
import { CLIMATE_MINUTES, clampClimateMinutes } from "@/lib/mock";
import type { ControlAction, Telemetry } from "@/lib/types";
import { AnimatedIcon } from "./animated-icon";

const MIN_TEMP = 18;
const MAX_TEMP = 31;

function FlipDigit({ char }: { char: string }) {
  return (
    <div className="relative inline-flex h-20 w-8 shrink-0 items-center justify-center overflow-hidden [perspective:600px]">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={char}
          initial={{ rotateX: -90, opacity: 0, y: -6 }}
          animate={{ rotateX: 0, opacity: 1, y: 0 }}
          exit={{ rotateX: 90, opacity: 0, y: 6 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          style={{
            transformStyle: "preserve-3d",
            backfaceVisibility: "hidden",
            transformOrigin: "center center",
          }}
          className="absolute inset-0 flex items-center justify-center font-light tabular-nums"
        >
          {char}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}

export function ClimatePanel({
  telemetry,
  minutes,
  pendingAction,
  commandNote,
  commandFailed,
  commandAction,
  onTemp,
  onMinutes,
  onToggle,
}: {
  telemetry: Telemetry;
  minutes: number;
  pendingAction: ControlAction | null;
  commandNote: string | null;
  commandFailed: boolean;
  commandAction: ControlAction | null;
  onTemp: (value: number) => void;
  onMinutes: (value: number) => void;
  onToggle: () => void;
}) {
  const temperature = Math.min(MAX_TEMP, Math.max(MIN_TEMP, telemetry.targetTemp || MIN_TEMP));
  const isAcOn = telemetry.climateOn;
  const isWarm = temperature >= 25;
  const climatePending = pendingAction === "climate_on" || pendingAction === "climate_off";
  const climateFailed = commandFailed && (commandAction === "climate_on" || commandAction === "climate_off");
  const run = clampClimateMinutes(minutes);

  return (
    <div className="flex w-full flex-1 flex-col justify-between min-h-0 gap-2.5 sm:gap-4">
      {/* 1. Target Temperature Section */}
      <div className="flex-1 flex flex-col min-h-0">
        <h2 className="text-xs sm:text-sm font-semibold tracking-[0.1em] uppercase text-zinc-400 mb-1.5 sm:mb-2.5 shrink-0">
          Target Temperature
        </h2>
        <motion.section
          initial={false}
          animate={
            isAcOn
              ? {
                  borderColor: isWarm
                    ? [
                        "rgba(253, 186, 116, 0.32)",
                        "rgba(251, 146, 60, 0.65)",
                        "rgba(253, 186, 116, 0.32)",
                      ]
                    : [
                        "rgba(125, 211, 252, 0.32)",
                        "rgba(56, 189, 248, 0.65)",
                        "rgba(125, 211, 252, 0.32)",
                      ],
                  boxShadow: isWarm
                    ? [
                        "0 0 22px rgba(251, 146, 60, 0.16), inset 0 0 24px rgba(253, 186, 116, 0.08)",
                        "0 0 44px rgba(251, 146, 60, 0.34), inset 0 0 38px rgba(253, 186, 116, 0.18)",
                        "0 0 22px rgba(251, 146, 60, 0.16), inset 0 0 24px rgba(253, 186, 116, 0.08)",
                      ]
                    : [
                        "0 0 22px rgba(56, 189, 248, 0.16), inset 0 0 24px rgba(125, 211, 252, 0.08)",
                        "0 0 44px rgba(56, 189, 248, 0.34), inset 0 0 38px rgba(125, 211, 252, 0.18)",
                        "0 0 22px rgba(56, 189, 248, 0.16), inset 0 0 24px rgba(125, 211, 252, 0.08)",
                      ],
                }
              : {
                  borderColor: "rgba(255, 255, 255, 0.08)",
                  boxShadow: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
                }
          }
          transition={
            isAcOn
              ? { duration: 2.8, repeat: Infinity, ease: "easeInOut" }
              : { duration: 0.35, ease: "easeOut" }
          }
          className="relative isolate overflow-hidden flex-1 flex flex-col justify-between items-center rounded-2xl sm:rounded-[28px] border border-white/[0.08] bg-white/[0.04] backdrop-blur-md p-4 sm:p-6 text-center shadow-sm min-h-0"
        >
          <AnimatePresence>
            {isAcOn ? (
              <motion.div
                key={isWarm ? "warm-glow" : "cool-glow"}
                aria-hidden="true"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{
                  opacity: [0.55, 0.95, 0.55],
                  scale: [0.96, 1.06, 0.96],
                }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{
                  opacity: { duration: 2.8, repeat: Infinity, ease: "easeInOut" },
                  scale: { duration: 3.4, repeat: Infinity, ease: "easeInOut" },
                }}
                style={{
                  background: isWarm
                    ? "radial-gradient(circle at 50% 48%, rgba(253, 186, 116, 0.22), rgba(251, 146, 60, 0.08) 46%, transparent 74%)"
                    : "radial-gradient(circle at 50% 48%, rgba(125, 211, 252, 0.22), rgba(56, 189, 248, 0.08) 46%, transparent 74%)",
                }}
                className="pointer-events-none absolute inset-0 -z-10"
              />
            ) : null}
          </AnimatePresence>
          {/* Interior & Exterior Temperatures Enclosed in Pills (matches Overview) */}
          <div className="flex items-center justify-center gap-2 text-xs shrink-0">
            <div className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-0.5 sm:px-3 sm:py-1">
              <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">Interior</span>
              <span className="font-semibold text-white">{telemetry.interiorTemp}°C</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-0.5 sm:px-3 sm:py-1">
              <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">Exterior</span>
              <span className="font-semibold text-white">{telemetry.exteriorTemp}°C</span>
            </div>
          </div>

          {/* Temperature Selector with Fixed Geometry (buttons do not move when changing temperature) */}
          <div className="my-auto flex items-center justify-center gap-3 sm:gap-6 text-zinc-100 py-1">
            {/* Subtle Blue Decrement Button */}
            <button
              type="button"
              aria-label="Decrease temperature"
              disabled={temperature <= MIN_TEMP}
              onClick={() => onTemp(temperature - 1)}
              className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full border border-sky-400/25 bg-sky-500/10 text-sky-400 shadow-[0_0_15px_rgba(56,189,248,0.08)] transition-all hover:bg-sky-500/20 hover:border-sky-400/40 hover:text-sky-300 active:scale-95 disabled:opacity-20 disabled:pointer-events-none cursor-pointer"
            >
              <AnimatedIcon animation={chevronLeft} interaction="hover-replay" size={22} />
            </button>

            {/* Strict Fixed Width Container to prevent any button shifting */}
            <div className="relative flex h-16 sm:h-20 w-28 sm:w-32 shrink-0 items-center justify-center gap-0.5 text-5xl sm:text-6xl font-light tracking-tight text-white select-none">
              <FlipDigit char={String(temperature).padStart(2, "0")[0]} />
              <FlipDigit char={String(temperature).padStart(2, "0")[1]} />
            </div>

            {/* Subtle Red Increment Button */}
            <button
              type="button"
              aria-label="Increase temperature"
              disabled={temperature >= MAX_TEMP}
              onClick={() => onTemp(temperature + 1)}
              className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full border border-rose-500/25 bg-rose-500/10 text-rose-400 shadow-[0_0_15px_rgba(244,63,94,0.08)] transition-all hover:bg-rose-500/20 hover:border-rose-500/40 hover:text-rose-300 active:scale-95 disabled:opacity-20 disabled:pointer-events-none cursor-pointer"
            >
              <AnimatedIcon animation={chevronRight} interaction="hover-replay" size={22} />
            </button>
          </div>
          <p className="text-[10px] sm:text-xs tracking-[0.16em] text-zinc-500 uppercase shrink-0">18–31°C</p>

          <button
            type="button"
            onClick={onToggle}
            disabled={pendingAction != null}
            className={`mx-auto mt-2 sm:mt-3 shrink-0 flex items-center gap-2.5 rounded-full px-5 py-2 sm:px-6 sm:py-2.5 text-xs sm:text-sm font-semibold transition-all active:scale-95 disabled:opacity-50 cursor-pointer ${
              telemetry.climateOn
                ? "bg-white text-black shadow-lg shadow-white/10 hover:bg-zinc-200"
                : "border border-white/[0.08] bg-white/[0.06] text-zinc-300 hover:bg-white/[0.1] hover:text-white"
            }`}
          >
            {climatePending ? (
              <span className={`h-2 w-2 rounded-full animate-pulse ${telemetry.climateOn ? "bg-black" : "bg-white"}`} />
            ) : (
              <AnimatedIcon animation={power} interaction="hover-replay" size={18} />
            )}
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={climatePending ? "pending" : telemetry.climateOn ? "on" : "off"}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                {climatePending
                  ? "Confirming…"
                  : telemetry.climateOn
                  ? "Air Conditioning On"
                  : "Air Conditioning Off"}
              </motion.span>
            </AnimatePresence>
          </button>
        </motion.section>
      </div>

      {/* 2. Duration & Schedule Section with Circle Preset Buttons */}
      <div className="shrink-0">
        <h2 className="text-xs sm:text-sm font-semibold tracking-[0.1em] uppercase text-zinc-400 mb-1.5 sm:mb-2">
          Preset Duration
        </h2>
        <section className="rounded-2xl sm:rounded-[28px] border border-white/[0.08] bg-white/[0.04] p-3.5 sm:p-4 shadow-sm">
          <div className="flex items-center justify-between gap-3 text-xs sm:text-sm text-zinc-300">
            <div>
              <span className="font-medium text-white text-xs sm:text-sm">Auto-off Timer</span>
              <p className="text-[11px] text-zinc-500 mt-0.5">Shuts down cabin A/C after preset runtime ({run} min)</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              {CLIMATE_MINUTES.map((m) => {
                const isSelected = run === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onMinutes(m)}
                    className={`flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full text-xs font-semibold transition-all active:scale-95 cursor-pointer ${
                      isSelected
                        ? "bg-white text-zinc-950 font-bold shadow-md shadow-white/10 ring-2 ring-white/50"
                        : "border border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                    }`}
                    aria-label={`Set auto-off to ${m} minutes`}
                  >
                    {m}
                  </button>
                );
              })}
              <span className="text-[10px] font-medium text-zinc-400 pl-0.5">min</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
