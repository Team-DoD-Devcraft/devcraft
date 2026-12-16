import React from 'react';
import { CircleAlertIcon, CircleCheckIcon } from 'lucide-react';

export function StatusLabel({ passed }: { passed: boolean }) {
  return passed ? (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-success">
      <CircleCheckIcon className="h-5 w-5 fill-success text-white" />
      Completed
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-warn">
      <CircleAlertIcon className="h-5 w-5 fill-warn text-white" />
      Needs practice
    </span>
  );
}
