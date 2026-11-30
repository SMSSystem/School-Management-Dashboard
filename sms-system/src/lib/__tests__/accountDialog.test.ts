import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AccountDialog, AccountDialogActions } from '../../components/AccountDialog';
import deleteButtonRaw from '../../components/DeleteUserButton.tsx?raw';
import sessionButtonRaw from '../../components/SessionResetButton.tsx?raw';
import statusButtonRaw from '../../components/AccountStatusToggle.tsx?raw';
import accountDialogRaw from '../../components/AccountDialog.tsx?raw';
import { flat } from './sourceText';

// DeleteUserButton, SessionResetButton and AccountStatusToggle share one confirm dialog, AccountDialog. Since the
// dialogs moved to the browser's top layer (docs/miscellaneous-specs/DIALOGS_SPEC.md) it is the shared DialogShell's
// alert: role="alertdialog", no X, Cancel or Escape to back out, and nothing closes it while the change is saved.

const lf = (s: string) => s.split(String.fromCharCode(13, 10)).join(String.fromCharCode(10));

const dialog = (error: string | null, cancelDisabled?: boolean, busy?: boolean) =>
  renderToStaticMarkup(
    createElement(AccountDialog, {
      title: createElement('span', null, 'Heading'),
      onClose: vi.fn(),
      busy,
      children: createElement(
        Fragment,
        null,
        createElement('p', null, 'Body'),
        createElement(AccountDialogActions, { error, onCancel: vi.fn(), cancelDisabled, children: createElement('button', null, 'Go') }),
      ),
    }),
  );

describe('AccountDialog', () => {
  it('is the shared dialog as an alert: titled, with the body, Cancel and the confirm button, and no X', () => {
    const html = dialog(null);
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('<span>Heading</span></h2><p>Body</p>');
    expect(html).toContain('>Cancel</button><button>Go</button>');
    expect(html).not.toContain('aria-label="Close"');
    expect(flat(accountDialogRaw)).toContain(
      flat('<DialogShell title={title} onClose={onClose} busy={busy} alert>'),
    );
  });

  it('shows the error line above the buttons, announced, and only when there is one', () => {
    expect(dialog('It failed')).toContain('role="alert"');
    expect(dialog('It failed').indexOf('It failed')).toBeLessThan(dialog('It failed').indexOf('>Cancel<'));
    expect(dialog(null)).not.toContain('role="alert"');
  });

  it('disables Cancel only when asked', () => {
    expect(dialog(null, true)).toMatch(/<button type="button" class="[^"]*" disabled="">Cancel<\/button>/);
    expect(dialog(null, false)).not.toContain('disabled=""');
  });
});

describe('the three account buttons', () => {
  const sources = { delete: lf(deleteButtonRaw), session: lf(sessionButtonRaw), status: lf(statusButtonRaw) };

  it('use the shared dialog and no longer write the overlay or the Close X themselves', () => {
    for (const src of Object.values(sources)) {
      expect(src).toContain('<AccountDialog title=');
      expect(src).toContain('<AccountDialogActions error={error} onCancel={() => setOpen(false)}');
      expect(src).not.toContain('fixed inset-0');
      expect(src).not.toContain('title="Close"');
    }
  });

  it('keep their own headings and confirm buttons, and none can be closed while it saves', () => {
    expect(sources.delete).toContain('<AccountDialog title={<>Delete {name}?</>} onClose={() => setOpen(false)} busy={busy}>');
    expect(sources.delete).toContain('cancelDisabled={busy}');
    expect(sources.delete).toContain('{busy ? "Deleting…" : "Delete permanently"}');
    expect(sources.session).toContain("<AccountDialog title={<>Clear {name}&apos;s session?</>} onClose={() => setOpen(false)} busy={saving}>");
    expect(sources.session).toContain('cancelDisabled={saving}');
    expect(sources.session).toContain('"Yes, clear session"');
    expect(sources.status).toContain('<AccountDialog title={<>{verb} {name}?</>} onClose={() => setOpen(false)} busy={saving}>');
    expect(sources.status).toContain('cancelDisabled={saving}');
    expect(sources.status).toContain('`Yes, ${verb.toLowerCase()}`');
  });
});
