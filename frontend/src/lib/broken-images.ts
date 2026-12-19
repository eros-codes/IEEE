/**
 * Inline in <head>, before any picture loads: a picture that fails gets data-broken (and loses it if it later loads
 * another address), so globals.css can hide the browser's broken-image icon and let its box show the placeholder.
 * Listens on window in the capture phase, because an image's error event doesn't bubble.
 */
export const BROKEN_IMAGES_SCRIPT =
  "addEventListener('error',function(e){var t=e.target;t&&t.tagName==='IMG'&&t.setAttribute('data-broken','')},true);" +
  "addEventListener('load',function(e){var t=e.target;t&&t.tagName==='IMG'&&t.removeAttribute('data-broken')},true);";
