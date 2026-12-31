import type { QuickKind } from '../navigation/routes.js';
import type { IconName } from '../ui/index.js';
import { haptics, ListRow, Screen, Section } from '../ui/index.js';

interface CaptureOption {
  kind: QuickKind;
  title: string;
  subtitle: string;
  icon: IconName;
}

const OPTIONS: readonly CaptureOption[] = [
  {
    kind: 'todo',
    title: 'Todo',
    subtitle: 'Add to your todo list',
    icon: 'todo',
  },
  { kind: 'note', title: 'Note', subtitle: 'Jot something down', icon: 'note' },
  { kind: 'log', title: 'Log', subtitle: 'Timestamped journal entry', icon: 'log' },
  {
    kind: 'idea',
    title: 'Idea',
    subtitle: 'Park an idea for later',
    icon: 'ideas',
  },
  {
    kind: 'knowledge',
    title: 'Knowledge',
    subtitle: 'Save a fact or link',
    icon: 'knowledge',
  },
  {
    kind: 'braindump',
    title: 'Braindump',
    subtitle: 'Dump everything on your mind',
    icon: 'prompt',
  },
];

export function CaptureHubView({ onSelect }: { onSelect: (kind: QuickKind) => void }) {
  return (
    <Screen title="Capture">
      <Section footer="Everything you capture is saved to your repository.">
        {OPTIONS.map((o) => (
          <ListRow
            key={o.kind}
            testID={`capture-${o.kind}`}
            title={o.title}
            subtitle={o.subtitle}
            icon={o.icon}
            accessory="chevron"
            onPress={() => {
              haptics.selection();
              onSelect(o.kind);
            }}
          />
        ))}
      </Section>
    </Screen>
  );
}
