"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ControlAction, Telemetry, Vehicle } from "@/lib/types";
import { clampClimateMinutes } from "@/lib/mock";
import { performAutoRelogin } from "@/lib/local-store";

const BROADCAST_NAME = "proton_vehicle_channel";
const COMMAND_SEND_TIMEOUT_MS = 5000;
const COMMAND_CONFIRM_TIMEOUT_MS = 5000;

function waitMs(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const onAbort = () => {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      resolve();
    };
    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function isCommandConfirmed(
  action: ControlAction,
  previous: Telemetry | null,
  next: Telemetry,
  targetTemp?: number,
): boolean {
  const fresher = previous ? next.updatedAt > previous.updatedAt : true;
  switch (action) {
    case "lock":
      return next.locked === true && (!previous || !previous.locked || fresher);
    case "unlock":
      return next.locked === false && (!previous || previous.locked || fresher);
    case "engine_start":
      return next.engineOn === true && (!previous || !previous.engineOn || fresher);
    case "engine_stop":
      return next.engineOn === false && (!previous || previous.engineOn || fresher);
    case "trunk_open":
      return next.trunkOpen === true && (!previous || !previous.trunkOpen || fresher);
    case "trunk_close":
      return next.trunkOpen === false && (!previous || previous.trunkOpen || fresher);
    case "windows_open":
      return next.windowsOpen === true && (!previous || !previous.windowsOpen || fresher);
    case "windows_vent":
      return (
        (next.windowsVent === true || next.windowsOpen === true) &&
        (!previous || (!previous.windowsVent && !previous.windowsOpen) || fresher)
      );
    case "windows_close":
      return (
        !next.windowsOpen &&
        !next.windowsVent &&
        (!previous || previous.windowsOpen || previous.windowsVent || fresher)
      );
    case "climate_on":
      return (
        next.climateOn === true &&
        (!previous ||
          !previous.climateOn ||
          (typeof targetTemp === "number" && next.targetTemp === targetTemp) ||
          fresher)
      );
    case "climate_off":
      return next.climateOn === false && (!previous || previous.climateOn || fresher);
    case "horn":
      return true;
  }
}

function commandConfirmLabel(action: ControlAction): string {
  switch (action) {
    case "lock":
      return "Vehicle locked";
    case "unlock":
      return "Vehicle unlocked";
    case "engine_start":
      return "Engine started";
    case "engine_stop":
      return "Engine stopped";
    case "trunk_open":
      return "Trunk opened";
    case "trunk_close":
      return "Trunk closed";
    case "windows_open":
      return "Windows opened";
    case "windows_vent":
      return "Windows vented";
    case "windows_close":
      return "Windows closed";
    case "climate_on":
      return "Air conditioning on";
    case "climate_off":
      return "Air conditioning off";
    case "horn":
      return "Horn & flashers triggered";
  }
}

function broadcastTelemetry(telemetry: Telemetry) {
  try {
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      const bc = new BroadcastChannel(BROADCAST_NAME);
      bc.postMessage({ type: "TELEMETRY_SYNC", telemetry });
      bc.close();
    }
  } catch {}
}

type GarageResponse = {
  vehicles: Vehicle[];
  selectedVin: string | null;
  warning: string | null;
  demo: boolean;
  fallback?: boolean;
  error?: string;
};

type StatusResponse = {
  telemetry: Telemetry;
  warning: string | null;
  fallback: boolean;
};

type CommandResponse = {
  message?: string;
  applied?: "live" | "mock";
  telemetry?: Telemetry;
};

type VehicleContextValue = {
  vehicles: Vehicle[];
  vehicle: Vehicle | null;
  telemetry: Telemetry | null;
  warning: string | null;
  demo: boolean;
  fallback: boolean;
  loading: boolean;
  pendingAction: ControlAction | null;
  commandNote: string | null;
  commandFailed: boolean;
  commandAction: ControlAction | null;
  selectVehicle: (vin: string) => Promise<void>;
  refresh: () => Promise<void>;
  refreshIfStale: () => Promise<void>;
  send: (action: ControlAction, temperature?: number, minutes?: number) => Promise<void>;
  setTargetTemp: (value: number) => void;
  setClimateMinutes: (value: number) => void;
  updatePlate: (plate: string) => void;
};

const VehicleContext = createContext<VehicleContextValue | null>(null);
const STATUS_CACHE = "pl_last_status";
const GARAGE_CACHE = "pl_cached_garage";

type CachedGarage = {
  vehicles: Vehicle[];
  selectedVin: string | null;
  demo: boolean;
  savedAt: number;
};

function readCachedGarage(): CachedGarage | null {
  try {
    const raw = window.localStorage.getItem(GARAGE_CACHE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedGarage;
    if (!Array.isArray(parsed?.vehicles) || parsed.vehicles.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedGarage(data: CachedGarage) {
  try {
    window.localStorage.setItem(GARAGE_CACHE, JSON.stringify(data));
  } catch {
    /* private mode can block storage */
  }
}

function clearCachedDashboard() {
  try {
    window.localStorage.removeItem(STATUS_CACHE);
    window.localStorage.removeItem(GARAGE_CACHE);
  } catch {}
}

function resolveVehiclePlates(list: Vehicle[]): Vehicle[] {
  return list.map((v) => {
    let plate = v.plate;
    if (!plate) {
      try {
        const stored = window.localStorage.getItem(`pl_plate_${v.vin}`);
        if (stored) plate = stored;
      } catch {}
    }
    return { ...v, plate };
  });
}

function readCachedStatus(vin: string): Telemetry | null {
  try {
    const raw = window.localStorage.getItem(STATUS_CACHE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, Telemetry>;
    return parsed[vin] ?? null;
  } catch {
    return null;
  }
}

function writeCachedStatus(telemetry: Telemetry) {
  try {
    const raw = window.localStorage.getItem(STATUS_CACHE);
    const parsed = raw ? (JSON.parse(raw) as Record<string, Telemetry>) : {};
    parsed[telemetry.vin] = telemetry;
    window.localStorage.setItem(STATUS_CACHE, JSON.stringify(parsed));
    broadcastTelemetry(telemetry);
  } catch {
    /* private mode can block storage; the server still keeps the last status */
  }
}

export function useVehicle() {
  const value = useContext(VehicleContext);
  if (!value) throw new Error("useVehicle must be used inside the dashboard");
  return value;
}

export function VehicleProvider({ children }: { children: React.ReactNode }) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pendingAction, setPendingAction] = useState<ControlAction | null>(null);
  const [commandNote, setCommandNote] = useState<string | null>(null);
  const [commandFailed, setCommandFailed] = useState(false);
  const [commandAction, setCommandAction] = useState<ControlAction | null>(null);
  const statusGeneration = useRef(0);
  const commandGeneration = useRef(0);
  const pendingRef = useRef<ControlAction | null>(null);
  const commandAbortRef = useRef<AbortController | null>(null);
  const lastStatusFetchRef = useRef(0);
  const hasHydratedCacheRef = useRef(false);

  const cancelInflightCommand = useCallback(() => {
    commandGeneration.current += 1;
    commandAbortRef.current?.abort();
    commandAbortRef.current = null;
    pendingRef.current = null;
    setPendingAction(null);
  }, []);

  useEffect(() => {
    return () => {
      commandGeneration.current += 1;
      commandAbortRef.current?.abort();
      commandAbortRef.current = null;
    };
  }, []);

  // Synchronize status across browser tabs and windows
  useEffect(() => {
    if (typeof window === "undefined") return;

    let channel: BroadcastChannel | null = null;
    try {
      if ("BroadcastChannel" in window) {
        channel = new BroadcastChannel(BROADCAST_NAME);
        channel.onmessage = (event) => {
          const data = event.data;
          if (data?.type === "TELEMETRY_SYNC" && data.telemetry) {
            setTelemetry((current) => {
              if (current && current.vin !== data.telemetry.vin) return current;
              return data.telemetry;
            });
          }
        };
      }
    } catch {}

    const onStorage = (event: StorageEvent) => {
      if (event.key === STATUS_CACHE && event.newValue && vehicle) {
        try {
          const map = JSON.parse(event.newValue) as Record<string, Telemetry>;
          if (map[vehicle.vin]) {
            setTelemetry(map[vehicle.vin]);
          }
        } catch {}
      }
    };
    window.addEventListener("storage", onStorage);

    return () => {
      channel?.close();
      window.removeEventListener("storage", onStorage);
    };
  }, [vehicle]);

  const isReauthenticating = useRef(false);

  const handleSessionExpired = useCallback(async (): Promise<boolean> => {
    if (isReauthenticating.current) return false;
    isReauthenticating.current = true;
    try {
      const ok = await performAutoRelogin();
      return ok;
    } catch {
      return false;
    } finally {
      isReauthenticating.current = false;
    }
  }, []);

  const fetchStatusPayload = useCallback(
    async (
      vin: string,
      carType?: string,
      backend?: string,
      signal?: AbortSignal,
      quick = false,
    ): Promise<StatusResponse | null> => {
      const params = new URLSearchParams();
      if (carType) params.set("carType", carType);
      if (backend) params.set("backend", backend);
      if (quick) params.set("quick", "1");
      const query = params.toString() ? `?${params.toString()}` : "";
      try {
        let response = await fetch(`/api/vehicles/${encodeURIComponent(vin)}/status${query}`, {
          cache: "no-store",
          signal,
        });
        if (response.status === 401) {
          const refreshed = await handleSessionExpired();
          if (refreshed) {
            response = await fetch(`/api/vehicles/${encodeURIComponent(vin)}/status${query}`, {
              cache: "no-store",
              signal,
            });
          } else {
            window.location.href = "/login?session_expired=1";
            return null;
          }
        }
        if (!response.ok) return null;
        const data = (await response.json()) as StatusResponse;
        if (!data?.telemetry) return null;
        if (data.fallback && !demo) return null;
        return data;
      } catch {
        return null;
      }
    },
    [demo, handleSessionExpired],
  );

  const loadStatus = useCallback(async (vin: string, carType?: string, backend?: string) => {
    const generation = ++statusGeneration.current;
    const data = await fetchStatusPayload(vin, carType, backend);
    if (!data || generation !== statusGeneration.current) return;
    // Prevent background polling from racing with an active command confirmation
    if (pendingRef.current) return;

    setTelemetry((current) => {
      if (!current || current.vin !== data.telemetry.vin) return data.telemetry;
      return {
        ...data.telemetry,
        targetTemp: current.targetTemp,
        climateMinutes: current.climateMinutes,
      };
    });
    writeCachedStatus(data.telemetry);
    lastStatusFetchRef.current = Date.now();
    setFallback(Boolean(data.fallback));
    setWarning(data.warning);
  }, [fetchStatusPayload]);

  const loadGarage = useCallback(async () => {
    try {
      const response = await fetch("/api/vehicles", { cache: "no-store" });
      if (response.status === 401) {
        const refreshed = await handleSessionExpired();
        if (refreshed) {
          return loadGarage();
        }
        clearCachedDashboard();
        window.location.href = "/login?session_expired=1";
        return;
      }
      if (!response.ok) {
        setWarning("Temporarily unable to reach Proton services. Reconnecting…");
        return;
      }
      const data = (await response.json()) as GarageResponse;
      if (!data?.vehicles || data.vehicles.length === 0 || (data.fallback && !data.demo)) {
        if (response.status === 404 && data?.error === "no_vehicles") {
          clearCachedDashboard();
          window.location.href = "/login?signout=1&error=no_vehicles";
          return;
        }
        setWarning("No vehicles currently returned by Proton gateway.");
        return;
      }
      const resolvedVehicles = resolveVehiclePlates(data.vehicles);
      setVehicles(resolvedVehicles);
      setDemo(data.demo);
      const selected = resolvedVehicles.find((item) => item.vin === data.selectedVin) ?? resolvedVehicles[0] ?? null;
      if (!selected) {
        clearCachedDashboard();
        window.location.href = "/login?signout=1&error=no_vehicles";
        return;
      }
      writeCachedGarage({
        vehicles: resolvedVehicles,
        selectedVin: selected.vin,
        demo: Boolean(data.demo),
        savedAt: Date.now(),
      });
      setVehicle(selected);
      setWarning(data.warning);
      setFallback(Boolean(data.fallback));
      const cached = readCachedStatus(selected.vin);
      if (cached) setTelemetry((curr) => curr ?? cached);
      setLoading(false);
      await loadStatus(selected.vin, selected.carType, selected.backend);
    } catch {
      if (hasHydratedCacheRef.current) {
        setWarning("Offline or unable to reach Proton services. Showing cached vehicle status.");
      } else {
        window.location.href = "/login?signout=1&error=no_vehicles";
      }
    } finally {
      setLoading(false);
    }
  }, [handleSessionExpired, loadStatus]);

  useEffect(() => {
    const cachedGarage = readCachedGarage();
    if (cachedGarage) {
      const resolved = resolveVehiclePlates(cachedGarage.vehicles);
      const selected =
        resolved.find((item) => item.vin === cachedGarage.selectedVin) ?? resolved[0] ?? null;
      if (selected) {
        hasHydratedCacheRef.current = true;
        setVehicles(resolved);
        setVehicle(selected);
        setDemo(Boolean(cachedGarage.demo));
        const cachedStatus = readCachedStatus(selected.vin);
        if (cachedStatus) setTelemetry(cachedStatus);
        setLoading(false);
      }
    }
    void loadGarage();
  }, [loadGarage]);

  useEffect(() => {
    if (!vehicle) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !pendingRef.current) {
        void loadStatus(vehicle.vin, vehicle.carType, vehicle.backend);
      }
    }, 18000);
    return () => window.clearInterval(timer);
  }, [vehicle, loadStatus]);

  useEffect(() => {
    if (!vehicle) return;
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible" && !pendingRef.current) void loadStatus(vehicle.vin, vehicle.carType, vehicle.backend);
    };
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("focus", refreshIfVisible);
    return () => {
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("focus", refreshIfVisible);
    };
  }, [vehicle, loadStatus]);

  const selectVehicle = useCallback(
    async (vin: string) => {
      const next = vehicles.find((item) => item.vin === vin);
      if (!next) return;
      cancelInflightCommand();
      setVehicle(next);
      writeCachedGarage({
        vehicles,
        selectedVin: vin,
        demo,
        savedAt: Date.now(),
      });
      const cached = readCachedStatus(vin);
      setTelemetry(cached);
      await fetch("/api/vehicles/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vin }),
      });
      await loadStatus(vin, next.carType, next.backend);
    },
    [cancelInflightCommand, demo, loadStatus, vehicles],
  );

  const send = useCallback(
    async (action: ControlAction, temperature?: number, minutes?: number) => {
      if (!vehicle || pendingRef.current) return;

      const commandRunId = ++commandGeneration.current;
      commandAbortRef.current?.abort();
      const commandController = new AbortController();
      commandAbortRef.current = commandController;

      const previousTelemetry = telemetry;
      pendingRef.current = action;
      setPendingAction(action);
      setCommandAction(action);
      setCommandNote(null);
      setCommandFailed(false);

      const targetVin = vehicle.vin;
      const targetCarType = vehicle.carType;
      const targetBackend = vehicle.backend;

      const sendRequest = async (signal: AbortSignal) => {
        return fetch(`/api/vehicles/${encodeURIComponent(targetVin)}/control`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, temperature, minutes, fallback }),
          signal,
        });
      };

      const isClimateAction = action === "climate_on" || action === "climate_off";
      const sendTimeoutMs = isClimateAction ? null : COMMAND_SEND_TIMEOUT_MS;
      const confirmTimeoutMs = isClimateAction ? null : COMMAND_CONFIRM_TIMEOUT_MS;

      const sendController = new AbortController();
      const onParentAbort = () => sendController.abort();
      commandController.signal.addEventListener("abort", onParentAbort, { once: true });
      const sendTimeout =
        sendTimeoutMs != null
          ? window.setTimeout(() => sendController.abort(), sendTimeoutMs)
          : null;

      const verifyConfirmedOnce = async (): Promise<StatusResponse | null> => {
        if (action === "horn") return null;
        const checkController = new AbortController();
        const onAbort = () => checkController.abort();
        commandController.signal.addEventListener("abort", onAbort, { once: true });
        const checkTimer = window.setTimeout(() => checkController.abort(), 4000);
        try {
          const statusData = await fetchStatusPayload(
            targetVin,
            targetCarType,
            targetBackend,
            checkController.signal,
            true,
          );
          if (
            statusData?.telemetry &&
            isCommandConfirmed(action, previousTelemetry, statusData.telemetry, temperature)
          ) {
            return statusData;
          }
          return null;
        } finally {
          window.clearTimeout(checkTimer);
          commandController.signal.removeEventListener("abort", onAbort);
        }
      };

      const applyConfirmedStatus = (confirmedData: StatusResponse) => {
        statusGeneration.current += 1;
        const confirmedTelemetry: Telemetry = {
          ...confirmedData.telemetry,
          targetTemp:
            action === "climate_on" && typeof temperature === "number"
              ? temperature
              : previousTelemetry?.targetTemp ?? confirmedData.telemetry.targetTemp,
          climateMinutes:
            (action === "climate_on" || action === "engine_start") && typeof minutes === "number"
              ? clampClimateMinutes(minutes)
              : previousTelemetry?.climateMinutes ?? confirmedData.telemetry.climateMinutes,
        };
        setTelemetry(confirmedTelemetry);
        writeCachedStatus(confirmedTelemetry);
        lastStatusFetchRef.current = Date.now();
        setFallback(Boolean(confirmedData.fallback));
        setWarning(confirmedData.warning);
        setCommandFailed(false);
        setCommandNote(commandConfirmLabel(action));
      };

      try {
        let response: Response;
        try {
          response = await sendRequest(sendController.signal);
          if (response.status === 401) {
            const refreshed = await handleSessionExpired();
            if (refreshed && !sendController.signal.aborted) {
              response = await sendRequest(sendController.signal);
            } else {
              window.location.href = "/login?session_expired=1";
              return;
            }
          }
        } catch (err) {
          if (commandRunId !== commandGeneration.current || commandController.signal.aborted) {
            return;
          }
          if (err instanceof DOMException && err.name === "AbortError") {
            const lateConfirm = await verifyConfirmedOnce();
            if (commandRunId !== commandGeneration.current || commandController.signal.aborted) {
              return;
            }
            if (lateConfirm) {
              applyConfirmedStatus(lateConfirm);
              return;
            }
            const timeoutSec = Math.round((sendTimeoutMs ?? COMMAND_SEND_TIMEOUT_MS) / 1000);
            throw new Error(`Command failed — timed out after ${timeoutSec}s waiting for gateway response`);
          }
          throw err;
        } finally {
          if (sendTimeout != null) window.clearTimeout(sendTimeout);
          commandController.signal.removeEventListener("abort", onParentAbort);
        }

        const data = (await response.json().catch(() => ({}))) as CommandResponse;
        if (!response.ok) {
          if (response.status === 502 || response.status === 504) {
            const lateConfirm = await verifyConfirmedOnce();
            if (commandRunId !== commandGeneration.current || commandController.signal.aborted) {
              return;
            }
            if (lateConfirm) {
              applyConfirmedStatus(lateConfirm);
              return;
            }
          }
          throw new Error(data.message || "Command failed");
        }
        if (commandRunId !== commandGeneration.current || commandController.signal.aborted) {
          return;
        }

        if (data.applied === "mock") {
          if (
            !data.telemetry ||
            !isCommandConfirmed(action, previousTelemetry, data.telemetry, temperature)
          ) {
            throw new Error("Command failed — vehicle did not confirm change");
          }
          statusGeneration.current += 1;
          setTelemetry(data.telemetry);
          writeCachedStatus(data.telemetry);
          lastStatusFetchRef.current = Date.now();
          setCommandFailed(false);
          setCommandNote(data.message ?? commandConfirmLabel(action));
          return;
        }

        if (action === "horn") {
          statusGeneration.current += 1;
          setCommandFailed(false);
          setCommandNote(commandConfirmLabel(action));
          return;
        }

        // Wait and poll vehicle status until the physical state change is confirmed (or timeout elapses for non-climate commands)
        const confirmDeadline = confirmTimeoutMs != null ? Date.now() + confirmTimeoutMs : null;
        let confirmedData: StatusResponse | null = null;
        let lastPollAt = 0;

        while (confirmDeadline == null || Date.now() < confirmDeadline) {
          const sinceLastPoll = lastPollAt === 0 ? 0 : Date.now() - lastPollAt;
          const minInterval = confirmDeadline == null ? 1200 : 900;
          const waitDuration = lastPollAt === 0 ? 0 : Math.max(0, minInterval - sinceLastPoll);

          if (confirmDeadline != null) {
            const remaining = confirmDeadline - Date.now();
            if (remaining <= 0) break;
            if (waitDuration > 0) {
              const actualWait = remaining > waitDuration + 400 ? waitDuration : Math.max(0, remaining - 400);
              if (actualWait > 0) {
                await waitMs(actualWait, commandController.signal);
              }
            }
          } else if (waitDuration > 0) {
            await waitMs(waitDuration, commandController.signal);
          }
          if (commandRunId !== commandGeneration.current || commandController.signal.aborted) {
            return;
          }

          const pollBudget = confirmDeadline != null ? Math.max(400, confirmDeadline - Date.now()) : 8000;
          const pollController = new AbortController();
          const onPollParentAbort = () => pollController.abort();
          commandController.signal.addEventListener("abort", onPollParentAbort, { once: true });
          const pollTimer = window.setTimeout(() => pollController.abort(), pollBudget);
          lastPollAt = Date.now();
          try {
            const statusData = await fetchStatusPayload(
              targetVin,
              targetCarType,
              targetBackend,
              pollController.signal,
              true,
            );
            if (
              statusData?.telemetry &&
              isCommandConfirmed(action, previousTelemetry, statusData.telemetry, temperature)
            ) {
              confirmedData = statusData;
              break;
            }
          } finally {
            window.clearTimeout(pollTimer);
            commandController.signal.removeEventListener("abort", onPollParentAbort);
          }
        }

        if (commandRunId !== commandGeneration.current || commandController.signal.aborted) {
          return;
        }

        if (!confirmedData) {
          const timeoutSec = Math.round((confirmTimeoutMs ?? COMMAND_CONFIRM_TIMEOUT_MS) / 1000);
          throw new Error(`Command failed — no change confirmed within ${timeoutSec}s`);
        }

        applyConfirmedStatus(confirmedData);
      } catch (error) {
        if (commandRunId !== commandGeneration.current) return;
        setCommandFailed(true);
        setCommandNote(error instanceof Error ? error.message : "Command failed");
      } finally {
        if (commandRunId === commandGeneration.current) {
          commandAbortRef.current = null;
          pendingRef.current = null;
          setPendingAction(null);
        }
      }
    },
    [fallback, fetchStatusPayload, handleSessionExpired, telemetry, vehicle],
  );

  const setTargetTemp = useCallback((value: number) => {
    const temperature = Math.min(31, Math.max(18, Math.round(value)));
    setTelemetry((current) => (current ? { ...current, targetTemp: temperature } : current));
  }, []);

  const setClimateMinutes = useCallback((value: number) => {
    const minutes = clampClimateMinutes(value);
    setTelemetry((current) => (current ? { ...current, climateMinutes: minutes } : current));
  }, []);

  const refresh = useCallback(async () => {
    if (vehicle) await loadStatus(vehicle.vin, vehicle.carType, vehicle.backend);
  }, [loadStatus, vehicle]);

  const refreshIfStale = useCallback(async () => {
    if (!vehicle) return;
    if (Date.now() - lastStatusFetchRef.current < 10_000) return;
    await loadStatus(vehicle.vin, vehicle.carType, vehicle.backend);
  }, [loadStatus, vehicle]);

  const updatePlate = useCallback(
    (newPlate: string) => {
      if (!vehicle) return;
      const trimmed = newPlate.trim().toUpperCase();
      try {
        window.localStorage.setItem(`pl_plate_${vehicle.vin}`, trimmed);
      } catch {}
      const updatedVehicle = { ...vehicle, plate: trimmed };
      const updatedList = vehicles.map((v) => (v.vin === vehicle.vin ? updatedVehicle : v));
      setVehicle(updatedVehicle);
      setVehicles(updatedList);
      writeCachedGarage({
        vehicles: updatedList,
        selectedVin: updatedVehicle.vin,
        demo,
        savedAt: Date.now(),
      });
    },
    [demo, vehicle, vehicles],
  );

  const value = useMemo<VehicleContextValue>(
    () => ({
      vehicles,
      vehicle,
      telemetry,
      warning,
      demo,
      fallback,
      loading,
      pendingAction,
      commandNote,
      commandFailed,
      commandAction,
      selectVehicle,
      refresh,
      refreshIfStale,
      send,
      setTargetTemp,
      setClimateMinutes,
      updatePlate,
    }),
    [commandAction, commandFailed, commandNote, demo, fallback, loading, pendingAction, refresh, refreshIfStale, selectVehicle, send, setClimateMinutes, setTargetTemp, telemetry, updatePlate, vehicle, vehicles, warning],
  );

  return <VehicleContext.Provider value={value}>{children}</VehicleContext.Provider>;
}
