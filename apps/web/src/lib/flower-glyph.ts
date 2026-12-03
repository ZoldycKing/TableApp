/** Shared flower glyph / tint map for Касса tiles, склад, букеты, продажи. */

export type FlowerGlyphKey =
  | 'rose'
  | 'tulip'
  | 'chrys'
  | 'eucalyptus'
  | 'ribbon'
  | 'kraft'
  | 'gift'
  | 'leaf'
  | 'bloom'
  | 'mix'

export type FlowerGlyphKind = 'flower' | 'green' | 'pack' | 'unknown'

export type FlowerGlyph = {
  key: FlowerGlyphKey
  /** ProtoIcon name */
  icon: 'flower' | 'leaf' | 'gift' | 'plant'
}

function haystack(...parts: Array<string | null | undefined>) {
  return parts.filter(Boolean).join(' ').toLocaleLowerCase('ru-RU')
}

/** Infer stock category when type id is unavailable (sales journal / free text). */
export function flowerGlyphKindFromText(text: string): FlowerGlyphKind {
  const hay = haystack(text)
  if (/лент|крафт|упаков|короб|лента|бумага|пленк|пакет/.test(hay) && !/роз|тюльпан|хризантем|эвкалипт/.test(hay)) {
    return 'pack'
  }
  if (/эвкалипт|зелен|рускус|папоротник/.test(hay) && !/роз|тюльпан|хризантем/.test(hay)) return 'green'
  if (/роз|тюльпан|хризантем|альстромер|пион|гербер|цветок/.test(hay)) return 'flower'
  return 'unknown'
}

/**
 * Glyph for a nomenclature name (+ optional type kind from flower.type*).
 * Packaging → gift; greenery → leaf; flowers → flower tinted by colour/species.
 */
export function flowerGlyphForItem(
  name: string,
  kind: FlowerGlyphKind = 'unknown',
): FlowerGlyph {
  const hay = haystack(name)
  const resolved = kind !== 'unknown' ? kind : flowerGlyphKindFromText(name)

  if (resolved === 'pack') {
    if (/лент/.test(hay)) return { key: 'ribbon', icon: 'gift' }
    if (/крафт|бумаг/.test(hay)) return { key: 'kraft', icon: 'gift' }
    return { key: 'gift', icon: 'gift' }
  }
  if (resolved === 'green') {
    if (/эвкалипт/.test(hay)) return { key: 'eucalyptus', icon: 'leaf' }
    return { key: 'leaf', icon: 'leaf' }
  }

  if (/роз/.test(hay) && !/тюльпан|хризантем|микс/.test(hay)) return { key: 'rose', icon: 'flower' }
  if (/тюльпан/.test(hay) && !/микс|хризантем/.test(hay)) return { key: 'tulip', icon: 'flower' }
  if (/хризантем|бел/.test(hay) && !/роз|тюльпан/.test(hay)) return { key: 'chrys', icon: 'flower' }
  return { key: 'bloom', icon: 'flower' }
}

export type FlowerDotTint = FlowerGlyphKey | 'white' | 'pink' | 'blue'

/** Dot tint for sale-hall rows: colour words in the name win over the species tint. */
export function flowerSaleDotTint(
  name: string,
  kind: FlowerGlyphKind = 'unknown',
): FlowerDotTint {
  const hay = haystack(name)
  if (/бел|кремов|white|cream/.test(hay)) return 'white'
  if (/розов|pink/.test(hay)) return 'pink'
  if (/красн|бордо|red/.test(hay)) return 'rose'
  if (/син|голуб|пленк|blue/.test(hay)) return 'blue'
  if (/крафт|kraft/.test(hay)) return 'kraft'
  if (/эвкалипт/.test(hay)) return 'eucalyptus'
  if (/зел[её]н|рускус|папоротник|green/.test(hay)) return 'leaf'
  return flowerGlyphForItem(name, kind).key
}

/** Main flower of a bouquet / sale composition for list avatars. */
export function flowerGlyphForComposition(name: string, composition = ''): FlowerGlyph {
  const hay = haystack(name, composition)
  if (/микс/.test(hay) || (/роз/.test(hay) && /тюльпан/.test(hay))) return { key: 'mix', icon: 'plant' }
  if (/роз/.test(hay) && !/тюльпан|хризантем/.test(hay)) return { key: 'rose', icon: 'flower' }
  if (/тюльпан/.test(hay) && !/хризантем|микс/.test(hay)) return { key: 'tulip', icon: 'flower' }
  if (/хризантем/.test(hay)) return { key: 'chrys', icon: 'flower' }
  if (/эвкалипт/.test(hay)) return { key: 'eucalyptus', icon: 'leaf' }
  return { key: 'bloom', icon: 'flower' }
}

/** First personal name for seller column (never show email). */
export function flowerPersonFirstName(raw: string | null | undefined, fallback = 'Сотрудник') {
  const text = String(raw ?? '').trim()
  if (!text) return fallback
  if (text.includes('@')) return fallback
  return text.split(/\s+/u)[0] || fallback
}
