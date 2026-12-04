import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Lang } from "./types";
import { readManualLang, useI18n } from "./i18n";

export type ProfileId = "levent" | "rana" | "amir";

const KEY = "fussga-profile";

export const profileLanguages: Record<ProfileId, Lang[]> = {
  levent: ["en", "tr"],
  rana: ["ar", "en"],
  amir: ["ar", "en"],
};

export const profileDefaultLang: Record<ProfileId, Lang> = {
  levent: "en",
  rana: "ar",
  amir: "ar",
};

export function readProfile(): ProfileId | null {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "levent" || saved === "rana" || saved === "amir" ? saved : null;
  } catch {
    return null;
  }
}

export function writeProfile(profile: ProfileId | null) {
  try {
    if (profile) localStorage.setItem(KEY, profile);
    else localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

type ProfileValue = {
  profile: ProfileId | null;
  /** Activate a profile (and switch the UI language to that person's default if needed). */
  activate: (profile: ProfileId, options?: { resetLang?: boolean }) => void;
  clear: () => void;
  /** Languages available in the language toggle for the active profile. */
  languages: Lang[];
};

const ProfileContext = createContext<ProfileValue | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<ProfileId | null>(readProfile);
  const { lang, setLang } = useI18n();

  const activate = useCallback((next: ProfileId, options?: { resetLang?: boolean }) => {
    setProfile(next);
    writeProfile(next);
    const allowed = profileLanguages[next];
    // A language the user picked with the toggle is kept (all three languages are always offered).
    if (readManualLang()) return;
    if (options?.resetLang || !allowed.includes(lang)) setLang(profileDefaultLang[next]);
  }, [lang, setLang]);

  const clear = useCallback(() => {
    setProfile(null);
    writeProfile(null);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.profile = profile ?? "";
  }, [profile]);

  const value = useMemo<ProfileValue>(() => ({
    profile,
    activate,
    clear,
    languages: profile ? profileLanguages[profile] : ["en", "ar"],
  }), [profile, activate, clear]);

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const value = useContext(ProfileContext);
  if (!value) throw new Error("Profile missing");
  return value;
}

export const profileInfo: Record<ProfileId, { nameEn: string; nameAr: string; langs: string; photos: string[]; report: ProfileId }> = {
  levent: { nameEn: "Levent KÖKLÜ", nameAr: "ليفنت كوكلو", langs: "EN/TR", photos: ["levent"], report: "levent" },
  rana: { nameEn: "Rana El Khatib", nameAr: "رنا الخطيب", langs: "AR/EN", photos: ["rana"], report: "rana" },
  amir: { nameEn: "Amir RASHED", nameAr: "أمير راشد", langs: "AR/EN", photos: ["amir"], report: "amir" },
};

export const PROFILE_ORDER: ProfileId[] = ["levent", "rana", "amir"];

export function teamPhoto(id: string) {
  return `${import.meta.env.BASE_URL}team/${id}.jpg`;
}
