import { useOpenSidePanel } from '../sidepanel/open-panel';
import { Button } from './atoms';

/** The toolbar icon opens this popup, so the work side panel needs a way in from here. */
export function OpenWorkPanel() {
  // The popup would otherwise stay open on top of the panel it just opened.
  const open = useOpenSidePanel(() => window.close());
  return (
    <Button onClick={open} class="w-full">
      Open work panel
    </Button>
  );
}
