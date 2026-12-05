'use client';

import { View } from '@react-three/drei';
import { useRef, type ComponentType } from 'react';
import type { DiagramRef, GameDefinition, Scenario } from '@obg/engine';
import {
  AnimationClockProvider,
  QualityProvider,
  TableStage,
  type CameraPreset,
  type GameViewProps,
  type TableLighting,
} from '@obg/renderer';
import { useInView } from './useInView';
import { useScriptLoop } from './useScriptLoop';

const noop = () => undefined;

/** A game's default stage: its camera and width, plus an optional ground, background and light colours. */
export interface DiagramStage {
  camera: CameraPreset;
  fitWidth?: number;
  ground?: boolean;
  background?: string;
  lighting?: TableLighting;
}

/** Everything that lives inside the `<View>`: a scenario loop driving a read-only scene. */
function DiagramScene<G>(p: {
  diagram: DiagramRef;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  def: GameDefinition<G, any>;
  scenario: Scenario<G>;
  Scene: ComponentType<GameViewProps<G>>;
  stage: DiagramStage;
  paused: boolean;
}) {
  const { diagram, stage, Scene, paused } = p;
  const { view, pending, onAnimationsDone } = useScriptLoop({ def: p.def, scenario: p.scenario, paused });
  const look = {
    ...(stage.fitWidth !== undefined ? { fitWidth: stage.fitWidth } : {}),
    ...(stage.ground !== undefined ? { ground: stage.ground } : {}),
    ...(stage.background !== undefined ? { background: stage.background } : {}),
    ...(stage.lighting !== undefined ? { lighting: stage.lighting } : {}),
  };
  return (
    <AnimationClockProvider value={{ paused, timeScale: 1 }}>
      <QualityProvider value="diagram">
        <TableStage controls={false} camera={diagram.camera ?? stage.camera} {...look}>
          <Scene
            view={view}
            pending={pending}
            canAct={false}
            onMove={noop}
            onAnimationsDone={onAnimationsDone}
            {...(diagram.highlight ? { highlight: diagram.highlight } : {})}
          />
        </TableStage>
      </QualityProvider>
    </AnimationClockProvider>
  );
}

/**
 * One looping rulebook diagram. The 16:9 box is a drei `<View>`, drawn by the single canvas of the
 * surrounding `DiagramHost`. Its contents mount when the box first nears the viewport and stop
 * ticking whenever it leaves it, so a page of many diagrams only animates what is on screen.
 */
export function RuleDiagram<G>(p: {
  diagram: DiagramRef;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  def: GameDefinition<G, any>;
  scenario: Scenario<G>;
  Scene: ComponentType<GameViewProps<G>>;
  stage: DiagramStage;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { inView, everInView } = useInView(box);
  return (
    <div
      ref={box}
      role="img"
      aria-label={p.diagram.caption}
      className="relative aspect-video w-full overflow-hidden rounded-lg bg-muted"
    >
      <View className="absolute inset-0" visible={inView}>
        {everInView ? (
          <DiagramScene
            diagram={p.diagram}
            def={p.def}
            scenario={p.scenario}
            Scene={p.Scene}
            stage={p.stage}
            paused={!inView}
          />
        ) : null}
      </View>
    </div>
  );
}
