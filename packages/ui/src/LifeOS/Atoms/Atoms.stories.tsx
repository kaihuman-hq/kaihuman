import type { Meta, StoryObj } from '@storybook/preact-vite';
import { Button, IconButton } from './Button';
import { Card, CardHeader } from './Card';
import { Chip } from './Chip';
import { EmptyState } from './EmptyState';
import { Field } from './Field';
import { Kbd } from './Kbd';
import { PageHeader, SectionHead } from './PageHeader';
import { Row } from './Row';
import { Segmented } from './Segmented';
import { Stat } from './Stat';
import { TileFrame } from './TileFrame';
import { MonoHeader, MonoLabel, MonoText } from './Typography';

const meta = {
  title: 'LifeOS/Atoms',
  parameters: {
    backgrounds: { default: 'dark' },
  },
} satisfies Meta;

export default meta;

export const Tiles: StoryObj = {
  render: () => (
    <div className="grid grid-cols-3 gap-4 h-64 p-4 bg-black">
      <TileFrame>
        <div className="p-4">
          <MonoHeader>Default Tile</MonoHeader>
          <MonoText className="mt-2">Standard border logic.</MonoText>
        </div>
      </TileFrame>
      <TileFrame variant="active">
        <div className="p-4">
          <MonoHeader className="text-[var(--los-accent)]">Active Tile</MonoHeader>
          <MonoText className="mt-2">Highlighted border and glow.</MonoText>
        </div>
      </TileFrame>
      <TileFrame variant="zen">
        <div className="p-4">
          <MonoHeader>Zen Tile</MonoHeader>
          <MonoText className="mt-2">No borders.</MonoText>
        </div>
      </TileFrame>
    </div>
  ),
};

export const Typography: StoryObj = {
  render: () => (
    <div className="space-y-4 p-8 bg-black">
      <div>
        <MonoLabel>Header</MonoLabel>
        <MonoHeader>The Digital Bento Box</MonoHeader>
      </div>
      <div>
        <MonoLabel>Paragraph</MonoLabel>
        <MonoText>
          A keyboard-centric, terminal-aesthetic "Life Operating System" that prioritizes speed,
          density, and focus over standard GUI conventions.
        </MonoText>
      </div>
      <div>
        <MonoLabel>Label</MonoLabel>
        <div className="mt-1">
          <MonoLabel>System Ready</MonoLabel>
        </div>
      </div>
    </div>
  ),
};

export const Controls: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-4 p-6 bg-[var(--k-bg)] max-w-xl">
      <div className="flex gap-2 items-center">
        <Button kind="primary">Primary</Button>
        <Button>Secondary</Button>
        <Button kind="ghost">Ghost</Button>
        <Button kind="danger">Danger</Button>
        <Button size="sm" disabled>
          Disabled
        </Button>
      </div>
      <div className="flex gap-2 items-center">
        <IconButton label="Expand">+</IconButton>
        <IconButton label="More" size={28}>
          …
        </IconButton>
        <Chip>Neutral</Chip>
        <Chip kind="selected">Selected</Chip>
        <Chip kind="warn">Overdue</Chip>
        <Chip kind="label" hue={200}>
          Work
        </Chip>
        <Kbd>K</Kbd>
      </div>
      <Segmented
        label="View"
        options={[
          { value: 'a', label: 'Kanban' },
          { value: 'b', label: 'Streams' },
        ]}
        value="a"
        onChange={() => {}}
      />
      <Field label="Name" placeholder="Type here" />
    </div>
  ),
};

export const Layout: StoryObj = {
  render: () => (
    <div className="p-6 bg-[var(--k-bg)] max-w-2xl">
      <PageHeader
        title="Page title"
        eyebrow="Eyebrow"
        actions={<Button kind="primary">New</Button>}
      />
      <Card class="mb-4">
        <CardHeader
          title="quit-smoking"
          subtitle="Habit · Areas/Habits"
          tooltip="Areas/Habits/quit-smoking.md"
          actions={<IconButton label="Expand" size={28} />}
        />
        <Stat value="42" label="Day streak" hero />
      </Card>
      <SectionHead title="Today" meta="3 items" />
      <Row title="First row" body="Body line" meta="Meta line" right="12:30" onClick={() => {}} />
      <EmptyState
        icon="★"
        title="Nothing yet"
        text="Add your first item."
        action={<Button>Add</Button>}
      />
    </div>
  ),
};
