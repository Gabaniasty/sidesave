import { Play, RefreshCw } from 'lucide-react';
import { APP_NAME, Numbered, Step } from '../components/layout';
import { Button, Panel, Spinner } from '../components/ui';

export function Offline({ onBack, onDemo }: { onBack: () => void; onDemo: () => void }) {
  return (
    <Step
      title="Start the save engine"
      lead="The part that talks to your PS5 and to GarlicSaves runs in a small window of its own. It isn't running yet."
      onBack={onBack}
      primary={
        <Button variant="secondary" onClick={onDemo}>
          <Play className="size-4" />
          Try the demo instead
        </Button>
      }
      aside={
        <Panel className="flex items-center gap-3 p-6 text-[15px] text-muted-foreground" aria-live="polite">
          <Spinner />
          Looking for the engine on this computer…
          <RefreshCw className="ml-auto size-4 opacity-0" aria-hidden="true" />
        </Panel>
      }
    >
      <Numbered
        items={[
          <>
            Using the installed {APP_NAME} app? Close it and open it again. It starts the engine by itself.
          </>,
          <>
            Running from the project folder? Double-click <strong className="font-medium">start.bat</strong> and leave its
            window open.
          </>,
          <>This screen moves on by itself as soon as the engine answers.</>,
        ]}
      />
    </Step>
  );
}
