import { cn } from '../../utils';
import { Row } from '../Atoms/Row';

// Placeholder browser used by stories: a Row list per column, selection on the neutral hover surface.
const Column = ({ active }: { active?: boolean }) => (
  <div className="flex min-w-[200px] flex-1 flex-col gap-1 border-r border-[var(--k-edge)] p-2">
    {[1, 2, 3, 4, 5].map((i) => (
      <div key={i} className={cn('rounded-[14px]', active && i === 2 && 'bg-[var(--k-paper2)]')}>
        <Row title={active && i === 2 ? 'selected_folder' : `folder_0${i}`} right=">" />
      </div>
    ))}
  </div>
);

export const FileBrowser = () => (
  <div className="flex h-full w-full overflow-x-auto bg-[var(--k-bg)]">
    <Column />
    <Column active />
    <div className="flex flex-1 items-center justify-center p-4 text-k-body text-[var(--k-mut)]">
      Preview pane
    </div>
  </div>
);
