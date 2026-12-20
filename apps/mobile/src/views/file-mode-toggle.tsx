import { HeaderIconButton } from '../ui/index.js';
import type { FileMode } from './file-editor-view.js';

/** Header control that flips a file between its viewer and the raw source. */
export function FileModeToggle({
  mode,
  onChange,
  markdown = false,
}: {
  mode: FileMode;
  onChange: (mode: FileMode) => void;
  /** Notes read as "Edit" / "Preview" rather than source code. */
  markdown?: boolean;
}) {
  const label = markdown
    ? mode === 'view'
      ? 'Edit'
      : 'Preview'
    : mode === 'view'
      ? 'View source'
      : 'View';
  const icon = mode === 'view' ? (markdown ? 'edit' : 'code') : 'document';
  return (
    <HeaderIconButton
      testID="toggle-source"
      icon={icon}
      accessibilityLabel={label}
      onPress={() => onChange(mode === 'view' ? 'source' : 'view')}
    />
  );
}
