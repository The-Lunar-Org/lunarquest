import { useEffect, useState } from "react";

export type TimeOfDay = "dawn" | "day" | "dusk" | "night";

export function getAutoTimeOfDay(date = new Date()): TimeOfDay {
  const hour = date.getHours();
  if (hour >= 5 && hour < 8) return "dawn";
  if (hour >= 8 && hour < 18) return "day";
  if (hour >= 18 && hour < 21) return "dusk";
  return "night";
}

export function formatLocalTime(date = new Date()): string {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

export interface TimeOfDayInfo {
  tod: TimeOfDay;
  label: string;
  timeString: string;
  isAuto: boolean;
  cycle: () => void;
  resetAuto: () => void;
}

const ORDERED_TODS: TimeOfDay[] = ["night", "dawn", "day", "dusk"];

export function useTimeOfDay(): TimeOfDayInfo {
  const [manualTod, setManualTod] = useState<TimeOfDay | null>(null);
  const [currentDate, setCurrentDate] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentDate(new Date());
    }, 30000); // Check every 30s
    return () => window.clearInterval(timer);
  }, []);

  const autoTod = getAutoTimeOfDay(currentDate);
  const activeTod = manualTod ?? autoTod;

  const cycle = () => {
    const currentIndex = ORDERED_TODS.indexOf(activeTod);
    const nextIndex = (currentIndex + 1) % ORDERED_TODS.length;
    setManualTod(ORDERED_TODS[nextIndex]);
  };

  const resetAuto = () => {
    setManualTod(null);
  };

  const labelMap: Record<TimeOfDay, string> = {
    dawn: "Dawn",
    day: "Daylight",
    dusk: "Dusk",
    night: "Night",
  };

  return {
    tod: activeTod,
    label: labelMap[activeTod],
    timeString: formatLocalTime(currentDate),
    isAuto: manualTod === null,
    cycle,
    resetAuto,
  };
}
