const FONT_STACKS: Record<string, string> = {
  "book-serif":
    '"Book Serif", "Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", Georgia, "Times New Roman", serif',
  "book-read":
    '"Book Read", "Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", Georgia, "Times New Roman", serif',
  songti:
    '"Songti SC", "STSong", "SimSun", "Noto Serif SC", "Source Han Serif SC", serif',
  kaiti: '"Kaiti SC", "STKaiti", "KaiTi", "Noto Serif SC", serif',
  heiti:
    '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", "Helvetica Neue", Arial, sans-serif',
  fangsong: '"FangSong", "STFangsong", "FangSong_GB2312", "Songti SC", serif',
};

export type CategoryFontKey = "title_font" | "body_font";

export function categoryFontFamily(
  style: unknown,
  key: CategoryFontKey,
): string | undefined {
  if (!style || typeof style !== "object") return undefined;
  const value = (style as Record<string, unknown>)[key];
  if (typeof value !== "string") return undefined;
  return FONT_STACKS[value];
}
