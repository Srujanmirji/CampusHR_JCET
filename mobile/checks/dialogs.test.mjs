import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const Platform = { OS: 'android' };
const nativeAlert = mock.fn();
mock.module('react-native', {
  exports: { Platform, Alert: { alert: nativeAlert } },
});

const { confirmAction } = await import('../lib/dialogs.ts');

test('native confirmation resolves for confirm, cancel and system dismissal', async () => {
  for (const [action, expected] of [
    ['confirm', true],
    ['cancel', false],
    ['dismiss', false],
  ]) {
    const pending = confirmAction('Cancel application?', 'Test request.', 'Cancel application');
    const [title, message, buttons, options] = nativeAlert.mock.calls.at(-1).arguments;
    assert.equal(title, 'Cancel application?');
    assert.equal(message, 'Test request.');
    assert.equal(options.cancelable, true);
    if (action === 'dismiss') options.onDismiss();
    else buttons[action === 'confirm' ? 1 : 0].onPress();
    assert.equal(await pending, expected);
  }
});

test('web confirmation preserves confirm and dismiss behavior', async () => {
  Platform.OS = 'web';
  const original = globalThis.confirm;
  try {
    for (const accepted of [true, false]) {
      globalThis.confirm = mock.fn(() => accepted);
      assert.equal(await confirmAction('Confirm?', 'Test request.', 'Continue'), accepted);
      assert.deepEqual(globalThis.confirm.mock.calls[0].arguments, ['Confirm?\n\nTest request.']);
    }
  } finally {
    globalThis.confirm = original;
    Platform.OS = 'android';
  }
});
