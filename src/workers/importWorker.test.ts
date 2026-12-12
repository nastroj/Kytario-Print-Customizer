import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { handleImportMessage } from './importWorker';

describe('import worker', () => {
  it('parses pasted songbook JSON and replies with the parsed data', async () => {
    const reply = await handleImportMessage({
      type: 'PARSE_JSON',
      payload: {
        id: 7,
        rawString: JSON.stringify({
          title: 'Worker Book',
          songs: [{ title: 'First', content: 'la la' }],
        }),
      },
    });

    expect(reply?.type).toBe('JSON_PARSED');
    if (reply?.type !== 'JSON_PARSED') throw new Error('unexpected reply');
    expect(reply.payload.id).toBe(7);
    expect(reply.payload.data.title).toBe('Worker Book');
    expect(reply.payload.data.songs).toHaveLength(1);
    expect(reply.payload.data.songs?.[0].title).toBe('First');
  });

  it('normalizes multiple uploaded JSON files in one request', async () => {
    const reply = await handleImportMessage({
      type: 'PARSE_FILES',
      payload: {
        id: 8,
        files: [
          { name: 'good.json', text: JSON.stringify({ title: 'Good', content: 'ok' }) },
          { name: 'broken.json', text: '{ nope' },
        ],
      },
    });

    expect(reply?.type).toBe('FILES_PARSED');
    if (reply?.type !== 'FILES_PARSED') throw new Error('unexpected reply');
    expect(reply.payload.songs.map((song) => song.title)).toEqual(['Good']);
    expect(reply.payload.unreadableFiles).toEqual(['broken.json']);
  });

  it('extracts songs from a Kytario export ZIP archive', async () => {
    const zip = new JSZip();
    zip.file(
      'projects/demo/project.json',
      JSON.stringify({
        project: { name: 'Demo' },
        songbooks: [{ name: 'Demo Book', songs: [{ urlToken: 'alpha' }] }],
      }),
    );
    zip.file(
      'projects/demo/songs/alpha.json',
      JSON.stringify({ title: 'Alpha', content: 'la la la' }),
    );
    const buffer = await zip.generateAsync({ type: 'arraybuffer' });

    const reply = await handleImportMessage({
      type: 'PARSE_ZIP',
      payload: { id: 10, buffer },
    });

    expect(reply?.type).toBe('ZIP_PARSED');
    if (reply?.type !== 'ZIP_PARSED') throw new Error('unexpected reply');
    expect(reply.payload.result.totalSongs).toBe(1);
    expect(reply.payload.result.projects[0].name).toBe('Demo Book');
    expect(reply.payload.result.songbook.songs[0].title).toBe('Alpha');
  });

  it('reports invalid ZIP buffers as import errors instead of crashing', async () => {
    const reply = await handleImportMessage({
      type: 'PARSE_ZIP',
      payload: { id: 9, buffer: new Uint8Array([1, 2, 3, 4]).buffer },
    });

    expect(reply?.type).toBe('IMPORT_ERROR');
    if (reply?.type !== 'IMPORT_ERROR') throw new Error('unexpected reply');
    expect(reply.payload.id).toBe(9);
    expect(reply.payload.message.length).toBeGreaterThan(0);
  });
});
