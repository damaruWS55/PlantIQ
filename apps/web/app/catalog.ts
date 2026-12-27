import id from "../../../locales/id-ID.json";
import en from "../../../locales/en-US.json";
import zh from "../../../locales/zh-CN.json";

export const catalogs = { "id-ID": id, "en-US": en, "zh-CN": zh };
export type Locale = keyof typeof catalogs;
export function localeOf(value?: string): Locale {
  return value && Object.hasOwn(catalogs, value) ? (value as Locale) : "id-ID";
}
