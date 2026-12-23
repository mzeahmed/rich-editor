import {beforeEach, describe, expect, it, vi} from 'vitest';
import {sanitizePastedHtml} from '../src/security.js';
import {mountEditor} from './support.js';

const execCommand = vi.fn();

/** jsdom has no ClipboardEvent data: a plain event carrying the clipboard formats. */
function paste(content: HTMLElement, formats: Record<string, string>): Event {
  const event = new Event('paste', {bubbles: true, cancelable: true});
  Object.assign(event, {clipboardData: {getData: (format: string) => formats[format] ?? ''}});
  content.dispatchEvent(event);

  return event;
}

describe('paste', () => {
  beforeEach(() => {
    execCommand.mockClear();
    Object.assign(document, {execCommand});
  });

  it('drops the colors of the source page', () => {
    const event = paste(mountEditor(), {
      'text/html': '<span style="color: rgb(255, 255, 255); background-color: rgb(33, 33, 33)">Bonjour <b>Léa</b></span>'
    });

    expect(event.defaultPrevented).toBe(true);
    expect(execCommand).toHaveBeenCalledExactlyOnceWith('insertHTML', false, '<span>Bonjour <b>Léa</b></span>');
  });

  it('leaves plain text to the browser', () => {
    const event = paste(mountEditor(), {'text/plain': 'Bonjour'});

    expect(event.defaultPrevented).toBe(false);
    expect(execCommand).not.toHaveBeenCalled();
  });

  it('inserts nothing when only an image is pasted', () => {
    paste(mountEditor(), {'text/html': '<img src="https://exemple.test/a.png">'});

    expect(execCommand).not.toHaveBeenCalled();
  });
});

describe('sanitizePastedHtml', () => {
  it('keeps only the copied fragment, with its paragraphs, lists and links', () => {
    expect(
      sanitizePastedHtml(
        '<html><head><style>p{color:#fff}</style></head><body>\n<!--StartFragment--><p class="x" style="color:#fff">Un</p>' +
          '<ul><li>Deux</li></ul><a href="https://exemple.test/" onclick="a()">Lien</a><!--EndFragment-->\n</body></html>'
      )
    ).toBe('<p>Un</p><ul><li>Deux</li></ul><a href="https://exemple.test/">Lien</a>');
  });

  it('does not turn a Google Docs copy into bold text', () => {
    expect(sanitizePastedHtml('<b style="font-weight:normal"><span style="color:#fff">Un</span> <b>deux</b></b>')).toBe(
      '<span>Un</span> <b>deux</b>'
    );
  });

  it('removes scripts and dangerous links', () => {
    expect(sanitizePastedHtml('<script>a()</script><a href="javascript:a()">Lien</a>')).toBe('<a>Lien</a>');
  });
});
