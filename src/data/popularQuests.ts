import { GameEntry } from "../types";

// Executable names MUST match what Discord's detectable-games list records exactly —
// Discord scans the OS process table by filename. Any mismatch means the Quest won't fire.
// References: https://discord.com/api/applications/detectable (live API)
export const POPULAR_QUEST_GAMES: GameEntry[] = [
  {
    id: "1261405904797044819",
    name: "Warhammer 40,000: Space Marine 2",
    category: "Action / Shooter",
    questDurationMinutes: 15,
    isPopular: true,
    executables: [
      // Discord detectable list uses "Warhammer 40000 Space Marine 2.exe" (no comma)
      { name: "Warhammer 40000 Space Marine 2.exe", os: "win32" },
      { name: "Warhammer 40,000: Space Marine 2.app", os: "darwin" },
      { name: "spacemarine2", os: "linux" },
    ],
  },
  {
    id: "367827983903490050",
    name: "Genshin Impact",
    category: "Action RPG",
    questDurationMinutes: 15,
    isPopular: true,
    executables: [
      { name: "GenshinImpact.exe", os: "win32" },
      { name: "Genshin Impact.app", os: "darwin" },
      { name: "GenshinImpact", os: "linux" },
    ],
  },
  {
    id: "1098196659600539659",
    name: "Honkai: Star Rail",
    category: "Turn-based RPG",
    questDurationMinutes: 15,
    isPopular: true,
    executables: [
      { name: "StarRail.exe", os: "win32" },
      { name: "Honkai: Star Rail.app", os: "darwin" },
      { name: "StarRail", os: "linux" },
    ],
  },
  {
    id: "1198656608511631481",
    name: "Zenless Zone Zero",
    category: "Urban Fantasy ARPG",
    questDurationMinutes: 15,
    isPopular: true,
    executables: [
      { name: "ZenlessZoneZero.exe", os: "win32" },
      { name: "Zenless Zone Zero.app", os: "darwin" },
      { name: "ZenlessZoneZero", os: "linux" },
    ],
  },
  {
    id: "1172605886619889694",
    name: "THE FINALS",
    category: "FPS Arena",
    questDurationMinutes: 15,
    isPopular: true,
    executables: [
      // Discord detectable uses "Discovery.exe" for THE FINALS
      { name: "Discovery.exe", os: "win32" },
      { name: "THE FINALS.app", os: "darwin" },
      { name: "Discovery", os: "linux" },
    ],
  },
  {
    id: "1169018448832016484",
    name: "Lethal Company",
    category: "Co-op Survival Horror",
    questDurationMinutes: 15,
    isPopular: true,
    executables: [
      { name: "Lethal Company.exe", os: "win32" },
      { name: "Lethal Company.app", os: "darwin" },
      { name: "Lethal Company", os: "linux" },
    ],
  },
  {
    id: "432980957394370572",
    name: "Fortnite",
    category: "Battle Royale",
    questDurationMinutes: 15,
    isPopular: true,
    executables: [
      { name: "FortniteClient-Win64-Shipping.exe", os: "win32" },
      { name: "Fortnite.app", os: "darwin" },
      { name: "FortniteClient-Linux-Shipping", os: "linux" },
    ],
  },
  {
    id: "700136079562375258",
    name: "VALORANT",
    category: "Tactical Shooter",
    questDurationMinutes: 15,
    isPopular: true,
    executables: [
      { name: "VALORANT-Win64-Shipping.exe", os: "win32" },
      { name: "VALORANT.app", os: "darwin" },
      { name: "VALORANT-Win64-Shipping", os: "linux" },
    ],
  },
  {
    id: "546877992928837642",
    name: "Apex Legends",
    category: "Hero Shooter",
    questDurationMinutes: 15,
    isPopular: true,
    executables: [
      { name: "r5apex.exe", os: "win32" },
      { name: "Apex Legends.app", os: "darwin" },
      { name: "r5apex", os: "linux" },
    ],
  },
  {
    id: "1023709043212075038",
    name: "Overwatch 2",
    category: "Team FPS",
    questDurationMinutes: 15,
    isPopular: true,
    executables: [
      // Discord detectable uses "Overwatch.exe" (not "Overwatch2.exe")
      { name: "Overwatch.exe", os: "win32" },
      { name: "Overwatch 2.app", os: "darwin" },
      { name: "Overwatch", os: "linux" },
    ],
  },
  {
    id: "356869127241236482",
    name: "League of Legends",
    category: "MOBA",
    questDurationMinutes: 15,
    isPopular: true,
    executables: [
      { name: "League of Legends.exe", os: "win32" },
      { name: "League of Legends.app", os: "darwin" },
      { name: "LeagueClient", os: "linux" },
    ],
  },
  {
    id: "426177874945441793",
    name: "Dead by Daylight",
    category: "Asymmetrical Horror",
    questDurationMinutes: 15,
    isPopular: true,
    executables: [
      { name: "DeadByDaylight-Win64-Shipping.exe", os: "win32" },
      { name: "Dead by Daylight.app", os: "darwin" },
      { name: "DeadByDaylight-Win64-Shipping", os: "linux" },
    ],
  },
  {
    id: "1236021665809272892",
    name: "HELLDIVERS 2",
    category: "Co-op Third-Person Shooter",
    questDurationMinutes: 15,
    isPopular: true,
    executables: [
      { name: "helldivers2.exe", os: "win32" },
      { name: "HELLDIVERS 2.app", os: "darwin" },
      { name: "helldivers2", os: "linux" },
    ],
  },
  {
    id: "647262071913971712",
    name: "Minecraft",
    category: "Sandbox",
    questDurationMinutes: 15,
    isPopular: true,
    executables: [
      { name: "Minecraft.exe", os: "win32" },
      { name: "Minecraft.app", os: "darwin" },
      { name: "minecraft", os: "linux" },
    ],
  },
];
