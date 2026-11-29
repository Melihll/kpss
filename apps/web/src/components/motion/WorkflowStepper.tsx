import Stepper, { Step } from "./Stepper";

interface Props {
  labels: string[];
  current: number;
  onSelect?: (step: number) => void;
  canSelect?: (step: number) => boolean;
  completed?: number[];
  orientation?: "horizontal" | "vertical";
  label: string;
}
/** Presentation only: never calls Next, Confirm, Apply or any API. */
export function WorkflowStepper({ labels, current, onSelect, canSelect, completed, orientation = "horizontal", label }: Props) {
  return <Stepper className="workflow-stepper" aria-label={label} step={current} onStepChange={onSelect} canSelectStep={canSelect} completedSteps={completed} disableStepIndicators={!onSelect} orientation={orientation} showFooter={false} theme="light" accentColor="#246BFD" frame={false} width="100%">
    {labels.map(title => <Step key={title} title={title} />)}
  </Stepper>;
}
