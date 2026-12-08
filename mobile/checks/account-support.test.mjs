import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const container = ({ children }) => createElement('div', null, children);
mock.module('react-native', {
  exports: {
    AccessibilityInfo: {},
    findNodeHandle: () => null,
    Linking: {},
    Modal: container,
    Platform: { OS: 'ios', select: ({ ios }) => ios },
    Pressable: container,
    ScrollView: container,
    StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
    Text: container,
    View: container,
  },
});
mock.module('react-native-safe-area-context', { exports: { SafeAreaView: container } });
mock.module('react-native-reanimated', { exports: { useReducedMotion: () => true } });
mock.module('../components/ui/Button.tsx', { exports: { Button: container } });
mock.module('../components/ui/Icon.tsx', { exports: { Icon: () => null } });
mock.module('../components/ui/Input.tsx', { exports: { Input: () => createElement('input') } });
mock.module('../components/profile/ProfileListRow.tsx', {
  exports: { ProfileListRow: ({ label, detail }) => createElement('div', null, label, ' ', detail) },
});

const { AccountSupportSheet } = await import('../components/profile/AccountSupportSheet.tsx');

test('support offers the existing campus contact without invented tickets or local submission', () => {
  const html = renderToStaticMarkup(
    createElement(AccountSupportSheet, {
      visible: true,
      onClose: () => {},
      returnFocusRef: { current: null },
    }),
  );
  assert.match(html, /Call the college office/);
  assert.match(html, /Email the college office/);
  assert.doesNotMatch(html, /Create ticket|Track tickets|HD-10|<input/);
});
