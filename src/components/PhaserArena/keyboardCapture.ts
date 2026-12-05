/**
 * Context for keyboard capture management (chat focus toggle).
 */
export interface KeyboardCaptureContext {
  input: Phaser.Input.InputPlugin;
  keyboardCaptureDisabled: boolean;
  setKeyboardCaptureDisabled: (value: boolean) => void;
  isChatInputFocused: () => boolean;
}

/**
 * Toggle global keyboard capture based on chat input focus.
 * Called early in update() before movement/combat processing.
 */
export function handleKeyboardCapture(context: KeyboardCaptureContext): void {
  const { input, keyboardCaptureDisabled, setKeyboardCaptureDisabled, isChatInputFocused } = context;

  const chatFocused = isChatInputFocused();

  if (chatFocused && !keyboardCaptureDisabled) {
    input.keyboard?.disableGlobalCapture();
    if (input.keyboard) {
      input.keyboard.enabled = false;
    }
    setKeyboardCaptureDisabled(true);
  }

  if (!chatFocused && keyboardCaptureDisabled) {
    input.keyboard?.enableGlobalCapture();
    if (input.keyboard) {
      input.keyboard.enabled = true;
    }
    setKeyboardCaptureDisabled(false);
  }
}