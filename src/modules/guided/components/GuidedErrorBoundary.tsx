import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { Panel } from '../../../components/ui/Panel';
import { Button } from '../../../components/ui/Button';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class GuidedErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected runtime error in Guided Workspace',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Module Error: Guided Workspace]', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <Panel className="mx-auto my-8 max-w-xl p-8 text-center">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-danger">
            Module Isolated Error · Guided Workspace
          </p>
          <h2 className="mt-2 text-2xl font-bold text-ink">
            Something went wrong in Guided Workspace
          </h2>
          <p className="mt-2 text-sm text-muted">{this.state.errorMessage}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Button onClick={this.handleReset}>Reload workspace</Button>
          </div>
        </Panel>
      );
    }

    return this.props.children;
  }
}
