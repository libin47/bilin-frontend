export const THEME_STORAGE_KEY = "bilin_theme";

export function storedTheme(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function themeChoiceValue(themeId: number): string {
  return `theme:${themeId}`;
}

export function themeIdFromChoice(value: string | null): number | null {
  if (!value || !value.startsWith("theme:")) return null;
  const id = Number(value.slice(6));
  return Number.isInteger(id) && id > 0 ? id : null;
}
