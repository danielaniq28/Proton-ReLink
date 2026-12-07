"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { Animation, Interaction } from "react-useanimations";
import archive from "react-useanimations/lib/archive";
import lock from "react-useanimations/lib/lock";
import plusToX from "react-useanimations/lib/plusToX";
import power from "react-useanimations/lib/power";
import type { ControlAction, Vehicle } from "@/lib/types";
import { AnimatedIcon } from "./animated-icon";

export type ConfirmPrompt = {
  action: ControlAction;
  eyebrow: string;
  title: string;
  subtitle: string;
  description: string;
  confirmLabel: string;
  badgeText: string;
  animation: Animation;
  interaction: Interaction;
  active?: boolean;
};

export function buildConfirmPrompt(action: ControlAction, vehicle: Vehicle): ConfirmPrompt | null {
  const subtitle = `${vehicle.carType} · ${vehicle.plate || vehicle.vin}`;

  if (action === "unlock") {
    return {
      action: "unlock",
      eyebrow: "Security",
      title: "Unlock Vehicle",
      subtitle,
      description:
        "Are you sure you want to unlock all doors? Anyone nearby will be able to enter the vehicle until it is locked again.",
      confirmLabel: "Unlock Doors",
      badgeText: "Vehicle Access",
      animation: lock,
      interaction: "click-toggle",
      active: true,
    };
  }

  if (action === "engine_start") {
    return {
      action: "engine_start",
      eyebrow: "Remote Ignition",
      title: "Start Engine Remotely",
      subtitle,
      description:
        "Are you sure you want to start the engine? Ensure the vehicle is parked safely in a well-ventilated outdoor location.",
      confirmLabel: "Start Engine",
      badgeText: "Engine Ignition",
      animation: power,
      interaction: "hover-replay",
    };
  }

  if (action === "trunk_open") {
    return {
      action: "trunk_open",
      eyebrow: "Cargo Access",
      title: "Open Trunk",
      subtitle,
      description:
        "Are you sure you want to unlatch and open the tailgate? Ensure there is sufficient clearance behind the vehicle.",
      confirmLabel: "Open Trunk",
      badgeText: "Tailgate Unlatch",
      animation: archive,
      interaction: "hover",
    };
  }

  return null;
}

export function CommandConfirmModal({
  prompt,
  onClose,
  onConfirm,
}: {
  prompt: ConfirmPrompt | null;
  onClose: () => void;
  onConfirm: (action: ControlAction) => void;
}) {
  return (
    <AnimatePresence>
      {prompt && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm cursor-pointer"
            onClick={onClose}
          />

          {/* Modal Container */}
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-prompt-title"
            initial={{ opacity: 0, y: 40, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="relative z-10 w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] border border-white/[0.12] bg-[#121316] p-5 pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+1rem))] sm:p-6 shadow-2xl backdrop-blur-2xl"
          >
            {/* Sheet handle on mobile */}
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/[0.08] text-white">
                  <AnimatedIcon
                    animation={prompt.animation}
                    interaction={prompt.interaction}
                    active={prompt.active}
                    triggerParent={false}
                    size={20}
                  />
                </div>
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-zinc-400">
                    {prompt.eyebrow}
                  </p>
                  <h3 id="confirm-prompt-title" className="text-xl sm:text-2xl font-bold tracking-tight text-white mt-0.5">
                    {prompt.title}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-zinc-400 hover:bg-white/[0.12] hover:text-white transition cursor-pointer"
                aria-label="Close"
              >
                <AnimatedIcon animation={plusToX} interaction="click-toggle" active size={16} />
              </button>
            </div>

            {/* Target Vehicle & Warning Card */}
            <div className="mt-4 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-4">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-zinc-200">{prompt.subtitle}</span>
                <span className="text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-white/[0.08] text-zinc-300">
                  {prompt.badgeText}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {prompt.description}
              </p>
            </div>

            {/* Action Buttons: Confirm & Cancel */}
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const actionToRun = prompt.action;
                  onClose();
                  onConfirm(actionToRun);
                }}
                className="w-full rounded-2xl bg-white py-3.5 text-sm font-semibold text-black hover:bg-zinc-200 transition active:scale-[0.99] cursor-pointer shadow-md"
              >
                {prompt.confirmLabel}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-2xl border border-white/[0.08] bg-white/[0.04] py-3 text-xs sm:text-sm font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white transition active:scale-[0.99] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
