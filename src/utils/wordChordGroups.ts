import type { ChordChunk } from './layoutConstants';

export interface WordChordGroup {
  chunks: ChordChunk[];
  hasChords: boolean;
  isMultiChunkWord: boolean;
}

const endsWithWhitespace = (s: string): boolean => /\s$/.test(s);
const startsWithWhitespace = (s: string): boolean => /^\s/.test(s);

/**
 * Splits multi-word chunks along whitespace boundaries ONLY on sides that join
 * directly (without whitespace) to an adjacent chord chunk inside a word.
 *
 * Example:
 *   [{ chord: 'D', text: 'v srdci pus' }, { chord: 'Emadd9', text: 'tý' }, { chord: 'A', text: 'ch dnů' }]
 * becomes:
 *   [{ chord: 'D', text: 'v srdci ' }, { chord: null, text: 'pus' }, { chord: 'Emadd9', text: 'tý' }, { chord: 'A', text: 'ch ' }, { chord: null, text: 'dnů' }]
 *
 * That ensures only the word carrying multiple chords ("pustých ") is grouped
 * as an unbreakable unit with space reserved after it, while unrelated text
 * before ("v srdci ") and after ("dnů") keeps normal spacing and line-wrapping.
 */
function splitBoundaryMultiWordChunks(chunks: ChordChunk[]): ChordChunk[] {
  if (chunks.length <= 1) return chunks;

  const result: ChordChunk[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    if (c.isSectionRef || !c.text || !/\s/.test(c.text)) {
      result.push(c);
      continue;
    }

    const prev = i > 0 ? chunks[i - 1] : null;
    const next = i < chunks.length - 1 ? chunks[i + 1] : null;

    const joinsLeft = Boolean(
      prev &&
        !prev.isSectionRef &&
        !endsWithWhitespace(prev.text || '') &&
        !startsWithWhitespace(c.text),
    );
    const joinsRight = Boolean(
      next &&
        !next.isSectionRef &&
        !endsWithWhitespace(c.text) &&
        !startsWithWhitespace(next.text || ''),
    );

    if (!joinsLeft && !joinsRight) {
      result.push(c);
      continue;
    }

    let remainingText = c.text;
    let remainingChord: string | null = c.chord;

    if (joinsLeft) {
      const headMatch = remainingText.match(/^(\S+\s+)([\s\S]+)$/);
      if (headMatch) {
        result.push({ chord: remainingChord, text: headMatch[1] });
        remainingChord = null;
        remainingText = headMatch[2];
      }
    }

    if (joinsRight && remainingText) {
      const tailMatch = remainingText.match(/^([\s\S]*\s)(\S+)$/);
      if (tailMatch) {
        result.push({ chord: remainingChord, text: tailMatch[1] });
        result.push({ chord: null, text: tailMatch[2] });
        continue;
      }
    }

    result.push({ chord: remainingChord, text: remainingText });
  }

  return result;
}

const wordChordGroupCache = new WeakMap<ChordChunk[], WordChordGroup[]>();

/**
 * Groups consecutive chord/lyric chunks that share a single unbroken word
 * (no whitespace between them) so renderers never split a word across chord boxes.
 */
export function groupWordChordChunks(chunks: ChordChunk[]): WordChordGroup[] {
  if (!chunks || chunks.length === 0) return [];

  const cached = wordChordGroupCache.get(chunks);
  if (cached) return cached;

  const normalized = splitBoundaryMultiWordChunks(chunks);
  const groups: WordChordGroup[] = [];

  for (const chunk of normalized) {
    const prevGroup = groups.length > 0 ? groups[groups.length - 1] : null;
    const prevChunk = prevGroup ? prevGroup.chunks[prevGroup.chunks.length - 1] : null;

    const canJoinPrev = Boolean(
      prevGroup &&
        prevChunk &&
        !prevChunk.isSectionRef &&
        !chunk.isSectionRef &&
        !endsWithWhitespace(prevChunk.text || '') &&
        !startsWithWhitespace(chunk.text || ''),
    );

    if (canJoinPrev && prevGroup) {
      prevGroup.chunks.push(chunk);
      if (chunk.chord) prevGroup.hasChords = true;
      prevGroup.isMultiChunkWord = prevGroup.chunks.length > 1;
    } else {
      groups.push({
        chunks: [chunk],
        hasChords: Boolean(chunk.chord),
        isMultiChunkWord: false,
      });
    }
  }

  wordChordGroupCache.set(chunks, groups);
  return groups;
}

/**
 * Computes `chordsWidth` and `renderedWidth` in character units using word-level
 * grouping on normal lines so multi-chord words don't inflate estimated width
 * by splitting syllables, while reserving trailing space after words whose
 * chords extend beyond the word end.
 */
export function computeWordGroupLineWidthAggregates(
  chunks: ChordChunk[],
  isRep: boolean,
  chordPadding = 2,
): { chordsWidth: number; renderedWidth: number } {
  let chordsWidth = 0;
  let renderedWidth = 0;

  if (isRep) {
    for (const c of chunks) {
      const textWidth = c.text ? c.text.length : 0;
      const chordWidth = c.chord ? c.chord.length + chordPadding : 0;
      if (chordWidth > 0) chordsWidth += chordWidth;
      renderedWidth += textWidth + chordWidth;
    }
    return { chordsWidth, renderedWidth };
  }

  const groups = groupWordChordChunks(chunks);
  for (const group of groups) {
    if (group.chunks.length === 1) {
      const c = group.chunks[0];
      const textWidth = c.text ? c.text.length : 0;
      const chordWidth = c.chord ? c.chord.length + chordPadding : 0;
      if (chordWidth > 0) chordsWidth += chordWidth;
      renderedWidth += c.isSectionRef
        ? textWidth + chordWidth
        : Math.max(textWidth, chordWidth);
      continue;
    }

    let textCursor = 0;
    let chordCursor = 0;
    for (const c of group.chunks) {
      const textWidth = c.text ? c.text.length : 0;
      const chordWidth = c.chord ? c.chord.length + chordPadding : 0;
      if (chordWidth > 0) {
        chordsWidth += chordWidth;
        const chordStart = Math.max(textCursor, chordCursor);
        chordCursor = chordStart + chordWidth;
      }
      textCursor += textWidth;
    }
    renderedWidth += Math.max(textCursor, chordCursor);
  }

  return { chordsWidth, renderedWidth };
}
