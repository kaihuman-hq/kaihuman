import { useState } from 'preact/hooks';
import { Button, errorClass, fieldClass, labelClass } from './atoms';

interface ActionLogFormProps {
  onAdd: (description: string, tags: string[]) => void;
  status: 'idle' | 'saving' | 'success' | 'error';
  errorMessage: string | null;
}

export function ActionLogForm({ onAdd, status, errorMessage }: ActionLogFormProps) {
  const [description, setDescription] = useState('');
  const [tagsInput, setTagsInput] = useState('');

  const handleSubmit = (e: any) => {
    e.preventDefault();
    if (!description.trim()) return;

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter((t) => !!t);
    onAdd(description, tags);

    // Reset form on success will be handled by parent or here if we want immediate feedback
    // actually, better to let parent clear it or clear it here and let parent handle status
    if (status !== 'error') {
      setDescription('');
      setTagsInput('');
    }
  };

  return (
    <form onSubmit={handleSubmit} class="w-full flex flex-col gap-3">
      <div>
        <label for="actionlog-description" class={labelClass}>
          Description
        </label>
        <textarea
          id="actionlog-description"
          value={description}
          onInput={(e) => setDescription((e.target as HTMLTextAreaElement).value)}
          class={`${fieldClass} min-h-[80px] resize-none`}
          placeholder="What happened?"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmit(e);
            }
          }}
          disabled={status === 'saving'}
        />
      </div>

      <div>
        <label for="actionlog-tags" class={labelClass}>
          Tags (comma separated)
        </label>
        <input
          id="actionlog-tags"
          type="text"
          value={tagsInput}
          onInput={(e) => setTagsInput((e.target as HTMLInputElement).value)}
          class={fieldClass}
          placeholder="e.g. work, urgent"
          disabled={status === 'saving'}
        />
      </div>

      {status === 'error' && errorMessage && <div class={errorClass}>{errorMessage}</div>}

      <Button
        type="submit"
        disabled={status === 'saving' || !description.trim()}
        kind="primary"
        class="w-full"
      >
        {status === 'saving' ? 'Saving...' : status === 'success' ? 'Added!' : 'Add entry'}
      </Button>
    </form>
  );
}
