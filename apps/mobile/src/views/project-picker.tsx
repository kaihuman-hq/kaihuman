import {
  type NewProjectTarget,
  newProjectFolder,
  newProjectTarget,
  type ProjectChoice,
  projectChoices,
} from '@kaihuman/formats';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { loadRecentProjects } from '../files/recent-projects.js';
import { useTheme } from '../theme/theme.js';
import { Chip, Text, TextField } from '../ui/index.js';

/** `new` while a new project is being named; otherwise the chosen file. */
type Picked = { kind: 'existing'; path: string } | { kind: 'new' };

export interface ProjectPickState {
  choices: ProjectChoice[];
  picked: Picked;
  pick: (path: string) => void;
  startNew: () => void;
  newName: string;
  setNewName: (name: string) => void;
  /** Where the todo goes, or why it cannot be saved yet. */
  target: NewProjectTarget;
  /** Back to the last project used, read again after a save. */
  reset: () => void;
}

/**
 * The project a quick todo goes to: the last one used, so the common case needs no tap. Every
 * `.todos.md` file is a project; a new one is a name, saved beside the last project used.
 */
export function useProjectPick(paths: readonly string[], appFolder: string): ProjectPickState {
  const inboxPath = `${appFolder}/inbox.todos.md`;
  const [recent, setRecent] = useState(loadRecentProjects);
  const choices = useMemo(
    () => projectChoices(paths, inboxPath, recent),
    [paths, inboxPath, recent],
  );
  const first = (): Picked => ({ kind: 'existing', path: choices[0]?.path ?? inboxPath });
  const [chosen, setChosen] = useState<Picked | null>(null);
  const [newName, setNewName] = useState('');
  const picked = chosen ?? first();
  const target: NewProjectTarget =
    picked.kind === 'new'
      ? newProjectTarget(newName, newProjectFolder(recent, inboxPath, appFolder), paths, inboxPath)
      : {
          ok: true,
          path: picked.path,
          name: choices.find((c) => c.path === picked.path)?.name ?? picked.path,
          exists: true,
        };
  return {
    choices,
    picked,
    pick: (path) => setChosen({ kind: 'existing', path }),
    startNew: () => setChosen({ kind: 'new' }),
    newName,
    setNewName,
    target,
    reset: () => {
      setRecent(loadRecentProjects());
      setChosen(null);
      setNewName('');
    },
  };
}

/** One row of project chips (recent first) and a "New project" chip that opens a name field. */
export function ProjectPicker({
  state,
  onSubmit,
}: {
  state: ProjectPickState;
  onSubmit?: () => void;
}) {
  const { spacing } = useTheme();
  const { choices, picked, target } = state;
  const isNew = picked.kind === 'new';
  return (
    <View style={{ gap: spacing.sm }} testID="project-picker">
      <Text variant="subheadline" tone="secondary">
        Project
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: spacing.sm }}
      >
        {choices.map((c) => (
          <Chip
            key={c.path}
            label={c.name}
            selected={!isNew && picked.path === c.path}
            accessibilityLabel={`Project ${c.name}`}
            testID={`project-${c.name}`}
            onPress={() => state.pick(c.path)}
          />
        ))}
        <Chip
          label="New project"
          icon="add"
          selected={isNew}
          testID="project-new"
          onPress={state.startNew}
        />
      </ScrollView>
      {isNew ? (
        <TextField
          label="Project name"
          value={state.newName}
          onChangeText={state.setNewName}
          placeholder="Garden shed"
          autoFocus
          autoCapitalize="sentences"
          returnKeyType="done"
          helper={
            target.ok
              ? target.exists
                ? `Adds to ${target.name}`
                : `Creates ${target.path}`
              : 'A new todo file, shown in Board and Streams.'
          }
          {...(!target.ok && state.newName.trim() && { error: target.error })}
          {...(onSubmit && { onSubmitEditing: onSubmit })}
          testID="project-new-name"
        />
      ) : null}
    </View>
  );
}
