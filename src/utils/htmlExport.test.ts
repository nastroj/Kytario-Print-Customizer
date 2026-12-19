import { describe, expect, it } from 'vitest';
import { buildStandaloneHtmlSongbook } from './htmlExport';
import { DEFAULT_PRINT_SETTINGS } from '../config/constants';
import type { SongbookData } from '../types';

describe('buildStandaloneHtmlSongbook', () => {
  const sampleData: SongbookData = {
    title: 'Moje Písničky & Songbook <Test>',
    songs: [
      {
        id: '1',
        title: 'Stánky',
        artist: 'Brontosauři',
        text: '[G]U stánků [C]na levnou krásu\n[G]postávaj a [D]zejou',
      },
      {
        id: '2',
        title: 'Severní vítr',
        artist: 'Jaroslav Uhlíř',
        text: 'R:\n[C]Severní vítr je [Am]krutý\n[F]počítej [G]lásko má s [C]tím',
        tonalKey: 'F#m',
        capo: 2,
      },
    ],
  };

  it('generates a valid, self-contained HTML document with escaped title', () => {
    const html = buildStandaloneHtmlSongbook(sampleData, DEFAULT_PRINT_SETTINGS);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<html lang="cs">');
    expect(html).toContain('<title>Moje Písničky &amp; Songbook &lt;Test&gt;</title>');
    expect(html).toContain('</html>');
  });

  it('includes Table of Contents with working internal anchor links', () => {
    const html = buildStandaloneHtmlSongbook(sampleData, DEFAULT_PRINT_SETTINGS);
    expect(html).toContain('<a href="#song-0" class="toc-link">');
    expect(html).toContain('Stánky');
    expect(html).toContain('Brontosauři');
    expect(html).toContain('<a href="#song-1" class="toc-link">');
    expect(html).toContain('Severní vítr');
  });

  it('renders song sections, chords, lyrics, and capo information', () => {
    const html = buildStandaloneHtmlSongbook(sampleData, DEFAULT_PRINT_SETTINGS);
    expect(html).toContain('id="song-0"');
    expect(html).toContain('id="song-1"');
    expect(html).toContain('Key: F#m · Capo 2');
    expect(html).toContain('<span class="song-chord">G</span>');
    expect(html).toContain('<span class="song-chord">C</span>');
    expect(html).toContain('class="song-section refrain"');
  });

  it('includes embedded print media styles for direct browser printing', () => {
    const html = buildStandaloneHtmlSongbook(sampleData, DEFAULT_PRINT_SETTINGS);
    expect(html).toContain('@media print');
    expect(html).toContain('break-after: page');
    expect(html).toContain('print-color-adjust: exact');
  });
});
